import { Injectable, BadRequestException, NotFoundException, Logger, ConflictException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Orders } from 'src/database/entities/Orders';
import { OrderItems } from 'src/database/entities/OrderItems';
import { Tickets } from 'src/database/entities/Tickets';
import { RedisService } from 'src/common/redis/redis.service';
import { ORDER_STATUS } from 'src/common/enums/order_status.enum';
import { BookingItemDto, CreateBookingDto } from './dto/create-booking.dto';
import * as crypto from 'crypto';
import { ShowsRepository } from '../shows/shows.repository';
import { PAYMENT_METHOD, PAYMENT_STATUS } from 'src/common/enums/payment.enum';
import { Payments } from 'src/database/entities/Payments';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { ReservationStatus } from 'src/common/enums/reservation_status';
import { generateOrderNumber } from 'src/common/helpers/generate';
import { handleReservationError } from 'src/common/utils/reservation.util';

@Injectable()
export class BookingService {
  private readonly logger = new Logger(BookingService.name);

  constructor(
    @InjectRepository(Orders)
    private readonly ordersRepo: Repository<Orders>,
    @InjectRepository(OrderItems)
    private readonly orderItemsRepo: Repository<OrderItems>,
    @InjectRepository(Tickets)
    private readonly ticketsRepo: Repository<Tickets>,
    private readonly showsRepo: ShowsRepository,
    private readonly redisService: RedisService,
    private readonly dataSource: DataSource,
    private readonly notificationsGateway: NotificationsGateway
  ) {}

  async getInfoShow(showId: number) {
    const cachedShow = await this.redisService.getShow(showId);
    if (cachedShow) {
      return cachedShow;
    }
    const show = await this.showsRepo.findOneById(showId);
    if(show) {
      await this.redisService.setShow(showId, show, 3600);
    }
    return show;
  }

async createBooking(userId: number, dto: CreateBookingDto, userEmail: string) {
    this.logger.log(`🎫 Processing booking for user ${userId}, event ${dto.event_id}`);

    try {
      // Step 1: Validate and check ticket availability using Lua script
      const reservationResult = await this.reserveTicketsForBooking(userId, dto.items);
      if (reservationResult.status !== 'SUCCESS') {
        handleReservationError(reservationResult);
      }

      // Step 2: Generate booking ID and create booking record
      const bookingId = crypto.randomUUID();
      const orderNumber = generateOrderNumber();

      // Step 3: Create booking data for queue
      const bookingData = {
        bookingId,
        orderNumber,
        userId,
        items: dto.items,
        totalAmount: this.calculateTotalAmount(dto.items),
        discountAmount: dto.discount_amount,
        finalAmount: this.calculateTotalAmount(dto.items) - dto.discount_amount,
        eventId: dto.event_id,
        status: 'RESERVED',
        email: userEmail,
        reservedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(), // 5 minutes
      };

      // Step 4: Store booking status in Redis
      await this.redisService.set(`order:${orderNumber}`, bookingData, 300);


      return {
        status: 'RESERVED',
        bookingId,
        orderNumber,
        message: 'Tickets reserved successfully. Processing your booking...',
        expiresAt: bookingData.expiresAt
      };

    } catch (error) {
      this.logger.error(`❌ Error creating booking:`, error);
      throw error;
    }
  }

  private async reserveTicketsForBooking(userId: number, items: BookingItemDto[]){
    const reservations = [] as Array<{
      ticketId: number;
      quantity: number;
      status: string;
    }>;
    for (const item of items) {
      const inventoryExists = await this.redisService.exists(`ticket:${item.ticket_id}:available`);
      if (!inventoryExists) {
        const ticket = await this.ticketsRepo.findOne({ 
          where: { id: item.ticket_id },
          relations: ['show']
        });
        if (!ticket) {
          throw new NotFoundException(`Ticket with ID ${item.ticket_id} not found`);
        }
        await this.redisService.initializeTicketInventory(item.ticket_id, ticket.total_ticket);
      }

      // Reserve tickets using Lua script
      const reservationResult = await this.redisService.reserveTickets(
        item.ticket_id,
        userId,
        item.quantity,
        300 // 5 minutes lock
      );

      reservations.push({
        ticketId: item.ticket_id,
        quantity: item.quantity,
        status: reservationResult.status
      });

      if (reservationResult.status !== 'SUCCESS') {
        return {
          status: reservationResult.status as ReservationStatus,
          message: `Failed to reserve ticket ${item.ticket_id}: ${reservationResult.message}`,
          reservations
        };
      }
    }

    return {
      status: ReservationStatus.SUCCESS,
      message: 'All tickets reserved successfully',
      reservations
    };
  }

  private async releaseReservedTickets(userId: number, items: BookingItemDto[]): Promise<void> {
    for (const item of items) {
      try {
        await this.redisService.releaseReservedTickets(
          item.ticket_id,
          userId,
          item.quantity
        );
        this.logger.log(`🔄 Released ${item.quantity} tickets for user ${userId}, ticket ${item.ticket_id}`);
      } catch (error) {
        this.logger.error(`❌ Error releasing tickets:`, error);
      }
    }
  }

  private calculateTotalAmount(items: BookingItemDto[]): number {
    return items.reduce((total, item) => {
      return total + (item.unit_price * item.quantity);
    }, 0);
  }

  async processBookingFromQueue(bookingData: any): Promise<void> {
    const queryRunner = this.dataSource.createQueryRunner();
    try {
      await queryRunner.connect();
      await queryRunner.startTransaction();
  
      this.logger.log(`🎫 Processing booking ${bookingData.bookingId} from queue`);
  
      // Try find existing order by order_number
      const existingOrder = await queryRunner.manager.findOne(Orders, {
        where: { order_number: bookingData.orderNumber },
      });
      
      const isPendingPhase =
        bookingData.status === ORDER_STATUS.PENDING &&
        (!bookingData.paymentInfo || bookingData.paymentInfo.status === 'pending');
  
      const hasPaymentInfo = !!bookingData.paymentInfo;
      const paymentSucceeded = hasPaymentInfo && (bookingData.paymentInfo.status === PAYMENT_STATUS.SUCCEEDED || bookingData.paymentInfo.status === PAYMENT_STATUS.COMPLETED);
      const paymentFailed = hasPaymentInfo && bookingData.paymentInfo.status === PAYMENT_STATUS.FAILED;
  
      if (isPendingPhase) {
        // Phase 1: create order PENDING (if not exists) + payment PENDING
        const order = existingOrder
          ? existingOrder
          : await queryRunner.manager.save(Orders, {
              order_number: bookingData.orderNumber,
              user_id: bookingData.userId,
              total_amount: bookingData.totalAmount,
              discount_amount: bookingData.discountAmount,
              final_amount: bookingData.finalAmount,
              status: ORDER_STATUS.PENDING,
              event_id: bookingData.eventId,
              email: bookingData.email,
              created_at: new Date(),
              updated_at: new Date(),
              expires_at: bookingData.expiresAt,
            });
  
        // Insert payment PENDING
        await queryRunner.manager.save(Payments, {
          user_id: bookingData.userId,
          order_id: order.id,
          amount: bookingData.finalAmount,
          currency: bookingData.paymentInfo?.currency ?? 'VND',
          provider: bookingData.paymentInfo?.provider ?? 'UNKNOWN',
          method: (bookingData.paymentInfo?.method as PAYMENT_METHOD) ?? PAYMENT_METHOD.CARD,
          status: PAYMENT_STATUS.PENDING,
          transaction_id: bookingData.paymentInfo?.transactionId ?? '',
          failure_msg: '',
          created_at: new Date(),
          updated_at: new Date(),
        });
  
        await queryRunner.commitTransaction();
        this.logger.log(`🕒 Order ${order.id} created PENDING, waiting for payment result`);
        return;
      }
  
      // Phase 2: have paymentInfo -> finalize
      if (!existingOrder) {
        throw new NotFoundException(`Order not found for finalize: ${bookingData.orderNumber}`);
      }
  
      if (paymentSucceeded) {
        // Update order to PAID
        await queryRunner.manager.update(Orders, { id: existingOrder.id }, {
          status: ORDER_STATUS.PAID,
          updated_at: new Date(),
        });
  
        // Create order items and decrement tickets
        for (const item of bookingData.items) {
          const total_price = item.unit_price * item.quantity;
          await queryRunner.manager.save(OrderItems, {
            order_id: existingOrder.id,
            ticket_id: item.ticket_id,
            show_id: item.show_id,
            quantity: item.quantity,
            unit_price: item.unit_price,
            total_price: total_price,
            discount_amount: item.discount_amount,
            special_requests: item.special_requests,
            created_at: new Date(),
            updated_at: new Date(),
          });
  
          const res = await queryRunner.manager
            .createQueryBuilder()
            .update(Tickets)
            .set({ total_ticket: () => `total_ticket - ${item.quantity}` })
            .where('id = :id AND total_ticket >= :qty', { id: item.ticket_id, qty: item.quantity })
            .execute();
  
          if (res.affected === 0) {
            throw new Error(`Not enough ticket quantity in DB for ticket ${item.ticket_id}`);
          }
        }
        
        // Insert payment SUCCEEDED
        const p = bookingData.paymentInfo;
        await queryRunner.manager.save(Payments, {
          user_id: bookingData.userId,
          order_id: existingOrder.id,
          amount: p.amount ?? bookingData.totalAmount,
          currency: p.currency ?? 'VND',
          provider: p.provider ?? 'UNKNOWN',
          method: p.method as PAYMENT_METHOD,
          status: PAYMENT_STATUS.SUCCEEDED,
          transaction_id: p.transactionId ?? '',
          failure_msg: '',
          created_at: new Date(),
          updated_at: new Date(),
        });

  
        await queryRunner.commitTransaction();
        this.logger.log(`✅ Booking ${bookingData.bookingId} finalized successfully, Order ID: ${existingOrder.id}`);
        this.notificationsGateway.notifyBookingConfirmed(bookingData.userId, {
          bookingId: bookingData.bookingId,
          orderId: existingOrder.id
        });
  
        // Confirm Redis: delete reserved/lock (no refund)
        for (const item of bookingData.items) {
          await this.redisService.confirmReservation(item.ticket_id, bookingData.userId, item.quantity);
        }
        return;
      }
  
      if (paymentFailed) {
        // Update order to FAILED
        await queryRunner.manager.update(Orders, { id: existingOrder.id }, {
          status: ORDER_STATUS.FAILED,
          updated_at: new Date(),
        });
  
        // Insert payment FAILED
        const p = bookingData.paymentInfo;
        await queryRunner.manager.save(Payments, {
          user_id: bookingData.userId,
          order_id: existingOrder.id,
          amount: p.amount ?? bookingData.totalAmount,
          currency: p.currency ?? 'VND',
          provider: p.provider ?? 'UNKNOWN',
          method: p.method as PAYMENT_METHOD,
          status: PAYMENT_STATUS.FAILED,
          transaction_id: p.transactionId ?? '',
          failure_msg: p.failureReason ?? 'Payment failed',
          created_at: new Date(),
          updated_at: new Date(),
        });
  
        await queryRunner.commitTransaction();
        this.logger.warn(`❌ Booking ${bookingData.bookingId} payment failed, Order ID: ${existingOrder.id}`);
  
        // Release reserved tickets on failure
        await this.releaseReservedTickets(bookingData.userId, bookingData.items);
        return;
      }
  
      // Unknown state -> no-op
      await queryRunner.commitTransaction();
      this.logger.warn(`⚠️ Booking ${bookingData.bookingId} message ignored (no state transition)`);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error(`❌ Error processing booking ${bookingData.bookingId}:`, error);
  
      // Release reserved tickets on error
      await this.releaseReservedTickets(bookingData.userId, bookingData.items);
  
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async getBookingStatus(bookingId: string): Promise<any> {
    const booking = await this.redisService.get(`booking:${bookingId}`);
    
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    return booking;
  }

  async cancelBooking(bookingId: string, userId: number): Promise<{
    status: 'SUCCESS' | 'NOT_FOUND' | 'ALREADY_CONFIRMED' | 'ERROR';
    message: string;
  }> {
    try {
      const booking = await this.redisService.get(`booking:${bookingId}`) as any;
      
      if (!booking) {
        return {
          status: 'NOT_FOUND',
          message: 'Booking not found'
        };
      }

      if (booking.userId !== userId) {
        return {
          status: 'ERROR',
          message: 'Unauthorized to cancel this booking'
        };
      }

      if (booking.status === 'CONFIRMED') {
        return {
          status: 'ALREADY_CONFIRMED',
          message: 'Cannot cancel confirmed booking'
        };
      }

      // Release reserved tickets
      await this.releaseReservedTickets(userId, booking.items);

      // Update booking status
      await this.redisService.set(`booking:${bookingId}`, {
        ...booking,
        status: 'CANCELLED',
        cancelledAt: new Date().toISOString()
      }, 300);

      return {
        status: 'SUCCESS',
        message: 'Booking cancelled successfully'
      };

    } catch (error) {
      this.logger.error(`❌ Error cancelling booking:`, error);
      return {
        status: 'ERROR',
        message: 'An error occurred while cancelling the booking'
      };
    }
  }

  async getBookingTTL(orderNumber: string): Promise<{
    orderNumber: string;
    status: string;
    expiresAt: string;
    remainingSeconds: number;
    remainingMinutes: number;
    isExpired: boolean;
  }> {
    try {
      // Lấy thông tin booking từ Redis
      const bookingData = await this.redisService.get(`order:${orderNumber}`) as any;
      
      if (!bookingData) {
        throw new NotFoundException('Booking not found or has expired');
      }

      // Lấy TTL từ Redis key
      const ttl = await this.redisService.getTTL(`order:${orderNumber}`);
      
      if (ttl <= 0) {
        throw new BadRequestException('Booking has expired');
      }

      return {
        orderNumber,
        status: bookingData.status,
        expiresAt: bookingData.expiresAt,
        remainingSeconds: ttl,
        remainingMinutes: Math.ceil(ttl / 60),
        isExpired: false
      };
    } catch (error) {
      this.logger.error(`Error getting booking TTL for order ${orderNumber}:`, error);
      throw error;
    }
  }

  async checkBookingStatus(orderNumber: string) {
    try {
      const bookingData = await this.redisService.get(`order:${orderNumber}`) as any;
      
      if (!bookingData) {
        return {
          orderNumber,
          status: 'EXPIRED',
          isExpired: true,
          remainingSeconds: 0,
          remainingMinutes: 0
        };
      }

      const ttl = await this.redisService.getTTL(`order:${orderNumber}`);
      
      return {
        orderNumber,
        status: bookingData.status,
        expiresAt: bookingData.expiresAt,
        remainingSeconds: Math.max(0, ttl),
        remainingMinutes: Math.max(0, Math.ceil(ttl / 60)),
        isExpired: ttl <= 0
      };
    } catch (error) {
      this.logger.error(`Error checking booking status for order ${orderNumber}:`, error);
      return {
        orderNumber,
        status: 'ERROR',
        isExpired: true,
        remainingSeconds: 0,
        remainingMinutes: 0
      };
    }
  }
  

}