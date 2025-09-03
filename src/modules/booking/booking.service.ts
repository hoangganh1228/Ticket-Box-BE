import { Injectable, BadRequestException, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Orders } from 'src/database/entities/Orders';
import { OrderItems } from 'src/database/entities/OrderItems';
import { Tickets } from 'src/database/entities/Tickets';
import { Shows } from 'src/database/entities/Shows';
import { RedisService } from 'src/common/redis/redis.service';
import { RabbitmqService, BookingMessage } from 'src/common/rabbitmq/rabbitmq.service';
import { ORDER_STATUS } from 'src/common/enums/order_status.enum';
import { BookingItemDto, CreateBookingDto } from './dto/create-booking.dto';

@Injectable()
export class BookingService {
  private readonly logger = new Logger(BookingService.name);

   // ✅ Traffic monitoring
  private requestCount = 0;
  private lastResetTime = Date.now();
  private readonly HIGH_TRAFFIC_THRESHOLD = 50; // requests per minute
  private readonly RESET_INTERVAL = 60000;

  constructor(
    @InjectRepository(Orders)
    private readonly ordersRepo: Repository<Orders>,
    @InjectRepository(OrderItems)
    private readonly orderItemsRepo: Repository<OrderItems>,
    @InjectRepository(Tickets)
    private readonly ticketsRepo: Repository<Tickets>,
    private readonly redisService: RedisService,
    private readonly rabbitmqService: RabbitmqService,
    private readonly dataSource: DataSource,
  ) {}


  async createBooking(userId: number, dto: CreateBookingDto) {
    this.logger.log(`🎫 Starting booking process for user ${userId}, event ${dto.event_id}`);

    await this.validateBookingRequest(dto);

    const tickets = await this.getTicketsInfo(dto.items);

    const reservedItems = await this.reserveInventory(userId, dto.items);

    const order = await this.createOrderTransaction(userId, dto, tickets, reservedItems);

    // await this.publishToPaymentQueue(order, dto.items, tickets);

    this.logger.log(`✅ Booking created successfully: Order ${order.id}`);

    return {
      orderId: order.id,
      orderNumber: order.order_number,
      status: order.status,
      amount: order.final_amount,
      expiresAt: order.expires_at,
      message: 'Tickets reserved successfully. Please complete payment within 5 minutes.',
      paymentUrl: `/payment/${order.id}`
    };
  }

  async processPayment(orderId: number, userId: number, paymentMethod: string) {
    this.logger.log(`🎫 Processing payment for order ${orderId} for user ${userId} with method ${paymentMethod}`);

    const order = await this.ordersRepo.findOne({
      where: { id: orderId, user_id: userId },
      relations: ['orderItems', 'orderItems.ticket'],
    });
    
    if(!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.status !== ORDER_STATUS.PENDING) {
      throw new BadRequestException('Order is not in pending status');
    }

    if (new Date() > order.expires_at) {
      // Tự động cancel order hết hạn
      await this.cancelExpiredOrder(orderId, userId);
      throw new BadRequestException('Order has expired');
    }

    await this.publishToPaymentQueue(order, order.orderItems, []);

    this.logger.log(`💳 Payment initiated for order ${orderId}`);

    return {
      orderId: order.id,
      status: 'PAYMENT_PROCESSING',
      message: 'Payment is being processed. Please wait...',
    };

  }

  private async cancelExpiredOrder(orderId: number, userId: number) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const order = await queryRunner.manager.findOne(Orders, {
        where: { id: orderId, user_id: userId },
        relations: ['orderItems'],
      });

      if (order && order.status === ORDER_STATUS.PENDING) {
        // Restore inventory
        for (const item of order.orderItems) {
          const ticket = await queryRunner.manager.findOne(Tickets, {
            where: { id: item.ticket_id }
          });
          
          if (ticket) {
            await queryRunner.manager.update(Tickets, item.ticket_id, {
              total_ticket: ticket.total_ticket + item.quantity
            });
          }
        }
  
        // Update order status
        await queryRunner.manager.update(Orders, orderId, { 
          status: ORDER_STATUS.CANCELLED 
        });
  
        // Release Redis reservations
        for (const item of order.orderItems) {
          await this.redisService.releaseReservedTicket(item.ticket_id, userId);
        }
  
        await queryRunner.commitTransaction();
        this.logger.log(`⏰ Order ${orderId} expired and cancelled`);
      }
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async getOrderForPayment(orderId: number, userId: number) {
    const order = await this.ordersRepo.findOne({
      where: { id: orderId, user_id: userId },
      relations: ['orderItems', 'orderItems.ticket', 'orderItems.show'],
    });
  
    if (!order) {
      throw new NotFoundException('Order not found');
    }
  
    if (order.status !== ORDER_STATUS.PENDING) {
      throw new BadRequestException('Order is not in pending status');
    }
  
    // Kiểm tra hết hạn
    const isExpired = new Date() > order.expires_at;
    if (isExpired) {
      await this.cancelExpiredOrder(orderId, userId);
      throw new BadRequestException('Order has expired');
    }
  
    return {
      orderId: order.id,
      orderNumber: order.order_number,
      amount: order.final_amount,
      expiresAt: order.expires_at,
      timeRemaining: Math.max(0, Math.floor((order.expires_at.getTime() - Date.now()) / 1000)),
      items: order.orderItems.map(item => ({
        ticketName: item.ticket.name,
        quantity: item.quantity,
        unitPrice: item.unit_price,
        totalPrice: item.total_price,
        specialRequests: item.special_requests,
      })),
      customerInfo: {
        phone: order.phone,
        email: order.email,
        address: order.address,
      }
    };
  }
  

  private async validateBookingRequest(dto: CreateBookingDto) {
    if (!dto.items?.length) {
      throw new BadRequestException('No items specified');
    }

    if (dto.items.length > 10) {
      throw new BadRequestException('Maximum 10 different ticket types per order');
    }

  }

  private async getTicketsInfo(items: BookingItemDto[]) {
    const ticketIds = items.map(item => item.ticket_id);
    const tickets = await this.ticketsRepo.find({
      where: ticketIds.map(id => ({ id })),
      relations: ['show'],
    });

    if (tickets.length !== ticketIds.length) {
      throw new NotFoundException('Some tickets not found');
    }

    // ✅ Validate giá từ FE vs BE (Security check)
    for (const item of items) {
      const ticket = tickets.find(t => t.id === item.ticket_id);
      if (ticket) {
        // Kiểm tra giá có hợp lý không
        if (Math.abs(item.unit_price - Number(ticket.price)) > 10000) {
          throw new BadRequestException(
            `Price mismatch for ticket ${item.ticket_id}. Expected: ${ticket.price}, Got: ${item.unit_price}`
          );
        }
      }
    }

    return tickets;
  }

  private async reserveInventory(
    userId: number, 
    items: BookingItemDto[]
  ): Promise<Array<{ ticketId: number; quantity: number; success: boolean }>> {
    
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const results: Array<{ ticketId: number; quantity: number; success: boolean }> = [];

      for(const item of items) {
        const ticket = await queryRunner.manager.findOne(Tickets, {
          where: { id: item.ticket_id },
          lock: { mode: 'pessimistic_write' },
        });

        if (!ticket) {
          throw new NotFoundException(`Ticket ${item.ticket_id} not found`);
        }

        if (ticket.total_ticket < item.quantity) {
          throw new BadRequestException(
            `Insufficient stock for ticket ${item.ticket_id}. Available: ${ticket.total_ticket}, Requested: ${item.quantity}`
          );
        }

        await queryRunner.manager.update(Tickets, item.ticket_id, {
          total_ticket: ticket.total_ticket - item.quantity
        });

        await this.redisService.setReservedTicket(
          item.ticket_id, 
          userId, 
          item.quantity, 
          300 // 5 phút TTL
        );
        
        results.push({
          ticketId: item.ticket_id,
          quantity: item.quantity,
          success: true,
        });
        
        // ✅ Sửa lỗi syntax
        this.logger.log(`🎫 Reserved ${item.quantity} tickets ${item.ticket_id} for user ${userId}`);
      }
      
      await queryRunner.commitTransaction();
      return results;
    } catch (error) {
      await queryRunner.rollbackTransaction();

      for(const item of items) {
        await this.redisService.releaseReservedTicket(item.ticket_id, userId);
      }
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async getTicketInventory(ticketId: number) {
    const ticket = await this.ticketsRepo.findOne({ 
      where: { id: ticketId },
      select: ['id', 'total_ticket', 'name']
    });

    if (!ticket) {
      throw new NotFoundException(`Ticket ${ticketId} not found`);
    }

    // ✅ Sửa tên method
    const tracking = await this.redisService.getTicketTracking(ticketId);

    return {
      ticketId: ticket.id,
      ticketName: ticket.name,
      totalTicket: ticket.total_ticket,
      available: ticket.total_ticket,
      reserved: tracking.reserved,
      confirmed: tracking.confirmed,
      actualAvailable: Math.max(0, ticket.total_ticket - tracking.reserved)
    }
  }

  async cancelBooking(orderId: number, userId: number) {
    const order = await this.ordersRepo.findOne({
      where: { id: orderId, user_id: userId },
      relations: ['orderItems'],
    });
    
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.status !== ORDER_STATUS.PENDING) {
      throw new BadRequestException('Cannot cancel non-pending order');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // ✅ Sửa logic restore inventory
      for(const item of order.orderItems) {
        const ticket = await queryRunner.manager.findOne(Tickets, {
          where: { id: item.ticket_id }
        });
        
        if (ticket) {
          await queryRunner.manager.update(Tickets, item.ticket_id, {
            total_ticket: ticket.total_ticket + item.quantity
          });
        }
      }

      await queryRunner.manager.update(Orders, orderId, { 
        status: ORDER_STATUS.CANCELLED 
      });

      for(const item of order.orderItems) {
        await this.redisService.releaseReservedTicket(item.ticket_id, userId);
      }

      await queryRunner.commitTransaction();
      this.logger.log(`❌ Order ${orderId} cancelled by user ${userId}`);
      return { orderId, cancelled: true };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private async createOrderTransaction(
    userId: number,
    dto: CreateBookingDto,
    tickets: Tickets[],
    reservedItems: Array<{ ticketId: number; quantity: number; success: boolean }>
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const order = await queryRunner.manager.save(Orders, {
        order_number: this.generateOrderNumber(),
        user_id: userId,
        event_id: dto.event_id,
        status: ORDER_STATUS.PENDING,
        total_amount: dto.total_amount,        
        discount_amount: dto.discount_amount,  
        final_amount: dto.final_amount,      
        expires_at: new Date(Date.now() + 5 * 60 * 1000), // 5 minutes
        phone: dto.phone,
        email: dto.email,
        address: dto.address,
        note: dto.note,
      });

      for (const item of dto.items) {
        await queryRunner.manager.save(OrderItems, {
          order_id: order.id,
          ticket_id: item.ticket_id,
          show_id: item.show_id,              
          quantity: item.quantity,
          unit_price: item.unit_price,        
          total_price: item.total_price,      
          discount_amount: item.discount_amount, 
          final_price: item.final_price,      
          special_requests: item.special_requests, 
        });
      }

      await queryRunner.commitTransaction();
      return order;

    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private async publishToPaymentQueue(
    order: Orders,
    items: BookingItemDto[],
    tickets: Tickets[]
  ) {
    const message: BookingMessage = {
      orderId: order.id,
      userId: order.user_id,
      items: items.map(item => ({
        ticketId: item.ticket_id,
        showId: item.show_id,           
        quantity: item.quantity,
        unitPrice: item.unit_price,     
        totalPrice: item.total_price,   
        discountAmount: item.discount_amount, 
        finalPrice: item.final_price,   
        specialRequests: item.special_requests, 
      })),
      amount: Number(order.final_amount),
      createdAt: new Date().toISOString(),
      expiresAt: order.expires_at.toISOString(),
    };

    await this.rabbitmqService.publishBooking(message);
  }

  private generateOrderNumber(): string {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000);
    return `ORD${timestamp}${random.toString().padStart(3, '0')}`;
  }

  async getOrderStatus(orderId: number, userId: number) {
    const order = await this.ordersRepo.findOne({
      where: { id: orderId, user_id: userId },
      relations: ['orderItems', 'orderItems.ticket', 'orderItems.show'],
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return {
      orderId: order.id,
      orderNumber: order.order_number,
      status: order.status,
      amount: order.final_amount,
      expiresAt: order.expires_at,
      items: order.orderItems.map(item => ({
        ticketName: item.ticket.name,
        quantity: item.quantity,
        unitPrice: item.unit_price,
        totalPrice: item.total_price,
      })),
    };
  }
}