import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { CreateBookingDto } from "./dto/create-booking.dto";
import { RabbitmqService } from "src/common/rabbitmq/rabbitmq.service";
import { DataSource } from "typeorm";
import { RedisService } from "src/common/redis/redis.service";
import { Tickets } from "src/database/entities/Tickets";
import { Orders } from "src/database/entities/Orders";
import { OrderItems } from "src/database/entities/OrderItems";
import { ORDER_STATUS } from "src/common/enums/order_status.enum";

export interface BookingRequestMessage {
  bookingId: string;
  userId: number;
  eventId?: number;
  dto: CreateBookingDto;
  retryCount?: number;
}

class BusinessError extends Error {}
class TransientError extends Error {}

@Injectable()
export class BookingProcessor implements OnModuleInit {
  private readonly logger = new Logger(BookingProcessor.name);
  private readonly MAX_RETRIES = 3;

  constructor(
    private readonly rabbitmqService: RabbitmqService,
    private readonly redisService: RedisService,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit() {
    await this.rabbitmqService.consumeBookingRequests((m) => this.handle(m));
    this.logger.log('🎫 Booking Request Processor initialized');
  }

  async handle(message: BookingRequestMessage) {
    const idemKey = `booking:idem:${message.bookingId}`
    const lockKey = `booking:lock:${message.bookingId}`;

    const idem = await this.redisService.get<any>(idemKey);
    if(idem?.status === 'DONE' || idem?.status === 'FAILED') {
      this.logger.log(`Idempotent skip ${message.bookingId} (${idem.status})`);
      return;
    }

    const gotLock = await this.redisService.getClient().set(lockKey, message.userId, 'EX', 30, 'NX');
    if (!gotLock) throw new TransientError('Lock not acquired');

    try {
      if(!idem) await this.redisService.set(idemKey, { status: 'PENDING' }, 300);

      await this.processBooking(message);

      await this.redisService.set(idemKey, { status: 'DONE' }, 300);
      this.logger.log(`✅ Booking processed: ${message.bookingId}`);
    } catch (err) {
      if (err instanceof BusinessError) {
        await this.redisService.set(idemKey, { status: 'FAILED', reason: err.message }, 300);
        this.logger.warn(`Business error (no retry): ${err.message}`);
        return;
      }

      const retryCount = (idem?.retryCount ?? 0) + 1;
      if (retryCount > this.MAX_RETRIES) {
        await this.redisService.set(idemKey, { status: 'FAILED', reason: err.message }, 300);
        this.logger.error(`Exceeded retries for ${message.bookingId}: ${err.message}`);
        throw err; // DLQ
      }

      const backoff = Math.min(30000, 2000 * Math.pow(2, retryCount - 1)); // 2s,4s,8s
      this.logger.warn(`Retry ${retryCount}/${this.MAX_RETRIES} in ${backoff}ms: ${err.message}`);
      await this.rabbitmqService.requeueWithDelay({ ...message, retryCount }, backoff);
    } finally {
      await this.redisService.getClient().del(lockKey);
    }
  }

  async processBooking(message: BookingRequestMessage) {
    const { userId, dto } = message;
    if (!dto?.items?.length) throw new BusinessError('No items');

    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();

    try {
      for (const item of dto.items) {
        const ticket = await qr.manager.findOne(Tickets, {
          where: { id: item.ticket_id },
          lock: { mode: 'pessimistic_write' },
        });

        if (!ticket) throw new BusinessError(`Ticket ${item.ticket_id} not found`);
        if (ticket.total_ticket < item.quantity) throw new BusinessError(`Insufficient stock for ticket ${item.ticket_id}. Available: ${ticket.total_ticket}, Requested: ${item.quantity}`);
        
        await qr.manager.update(Tickets, item.ticket_id, { total_ticket: ticket.total_ticket - item.quantity });
      }

      let order: Orders | null = null;
      let idempotencyKey = message.bookingId;
      
      try {
        order = await qr.manager.save(Orders, {
          order_number: this.orderNo(),
          user_id: userId,
          event_id: dto.event_id,
          status: ORDER_STATUS.PENDING,
          total_amount: dto.total_amount,
          discount_amount: dto.discount_amount,
          final_amount: dto.final_amount,
          expires_at: new Date(Date.now() + 5 * 60 * 1000),
          phone: dto.phone,
          email: dto.email,
          address: dto.address,
          note: dto.note,
          idempotency_key: idempotencyKey, // cần cột + unique index
        });
      } catch (error) {
        if (String(error?.code) === 'ER_DUP_ENTRY') { // ✅ MySQL duplicate key error
          this.logger.log(`Idempotent hit for ${message.bookingId}, skip create order`);
        } else {
          throw error;
        }
      }

      if (order) {
        for (const it of dto.items) {
          await qr.manager.save(OrderItems, {
            order_id: order.id,
            ticket_id: it.ticket_id,
            show_id: it.show_id,
            quantity: it.quantity,
            unit_price: it.unit_price,
            total_price: it.total_price,
            discount_amount: it.discount_amount,
            final_price: it.final_price,
            special_requests: it.special_requests,
          });
        }
      }

      await qr.commitTransaction();
      for (const it of dto.items) {
        await this.redisService.setReservedTicket(it.ticket_id, userId, it.quantity, 300);
      }
    } catch (error) {
      await qr.rollbackTransaction();
      
      // ✅ Phân loại lỗi
      if (this.isTransient(error)) {
        throw new TransientError(error.message);
      }
      
      // ✅ Business error → không cần gửi vào DLQ ở đây
      // Vì đã có logic xử lý ở handle() method
      throw new BusinessError(error.message);
    } finally {
      await qr.release();
    }
  }

  private isTransient(e: any) {
    const m = String(e?.message || e);
    return [
      'ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 
      'Deadlock', 'deadlock', 'Lock wait timeout', 
      'Connection lost', 'read ECONNRESET',
      'TransientError' // ✅ Thêm TransientError
    ].some(s => m.includes(s));
  }

  private orderNo() {
    const ts = Date.now(), r = Math.floor(Math.random()*1000);
    return `ORD${ts}${String(r).padStart(3,'0')}`;
  }
}