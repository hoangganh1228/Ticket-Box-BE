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

  constructor(
    @InjectRepository(Orders)
    private readonly ordersRepo: Repository<Orders>,
    @InjectRepository(OrderItems)
    private readonly orderItemsRepo: Repository<OrderItems>,
    @InjectRepository(Tickets)
    private readonly ticketsRepo: Repository<Tickets>,
    @InjectRepository(Shows)
    private readonly showsRepo: Repository<Shows>,
    private readonly redisService: RedisService,
    private readonly rabbitmqService: RabbitmqService,
    private readonly dataSource: DataSource,
  ) {}

  async getTicketInventory(ticketId: number) {
    return this.redisService.getTicketInventory(ticketId);
  }

  async createBooking(userId: number, dto: CreateBookingDto) {
    this.logger.log(`🎫 Starting booking process for user ${userId}, event ${dto.eventId}`);

    // 1. Validate business rules
    await this.validateBookingRequest(dto);

    // 2. Get tickets info
    const tickets = await this.getTicketsInfo(dto.items);

    // 3. Reserve inventory atomically (Redis)
    const reservedItems = await this.reserveInventory(userId, dto.items);

    // 4. Create order and items (Database transaction)
    const order = await this.createOrderTransaction(userId, dto, tickets, reservedItems);

    // 5. Publish to payment queue
    await this.publishToPaymentQueue(order, dto.items, tickets);

    this.logger.log(`✅ Booking created successfully: Order ${order.id}`);

    return {
      orderId: order.id,
      orderNumber: order.order_number,
      status: order.status,
      amount: order.final_amount,
      expiresAt: order.expires_at,
      message: 'Tickets reserved successfully. Please complete payment within 5 minutes.',
    };
  }

  private async validateBookingRequest(dto: CreateBookingDto) {
    if (!dto.items?.length) {
      throw new BadRequestException('No items specified');
    }

    if (dto.items.length > 10) {
      throw new BadRequestException('Maximum 10 different ticket types per order');
    }

    // Check if event exists and is active
    // ... validation logic
  }

  private async getTicketsInfo(items: BookingItemDto[]) {
    const ticketIds = items.map(item => item.ticketId);
    const tickets = await this.ticketsRepo.find({
      where: ticketIds.map(id => ({ id })),
      relations: ['show'],
    });

    if (tickets.length !== ticketIds.length) {
      throw new NotFoundException('Some tickets not found');
    }

    return tickets;
  }

  private async reserveInventory(
    userId: number, 
    items: BookingItemDto[]
  ): Promise<Array<{ ticketId: number; quantity: number; success: boolean }>> {
    const results: Array<{ ticketId: number; quantity: number; success: boolean }> = [];
    const reservedItems: Array<{ ticketId: number; quantity: number }> = [];

    try {
      for (const item of items) {
        const result = await this.redisService.atomicReserveInventory(
          item.ticketId,
          userId,
          item.quantity,
          300 // 5 minutes
        );

        results.push({
          ticketId: item.ticketId,
          quantity: item.quantity,
          success: result.success,
        });

        if (result.success) {
          reservedItems.push({ ticketId: item.ticketId, quantity: item.quantity });
        } else {
          // Release all previously reserved items
          for (const reserved of reservedItems) {
            await this.redisService.atomicReleaseInventory(reserved.ticketId, userId);
          }
          throw new BadRequestException(`Insufficient stock for ticket ${item.ticketId}`);
        }
      }

      return results;
    } catch (error) {
      // Cleanup on any failure
      for (const reserved of reservedItems) {
        await this.redisService.atomicReleaseInventory(reserved.ticketId, userId);
      }
      throw error;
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
      // Calculate total amount
      const totalAmount = dto.items.reduce((sum, item) => {
        const ticket = tickets.find(t => t.id === item.ticketId)!;
        return sum + Number(ticket.price) * item.quantity;
      }, 0);

      // Generate order number
      const orderNumber = this.generateOrderNumber();

      // Create order
      const order = await queryRunner.manager.save(Orders, {
        order_number: orderNumber,
        user_id: userId,
        event_id: dto.eventId,
        status: ORDER_STATUS.PENDING,
        total_amount: totalAmount,
        discount_amount: 0,
        final_amount: totalAmount,
        expires_at: new Date(Date.now() + 5 * 60 * 1000), // 5 minutes
        phone: dto.phone,
        email: dto.email,
        address: dto.address,
        note: dto.note,
      });

      // Create order items
      for (const item of dto.items) {
        const ticket = tickets.find(t => t.id === item.ticketId)!;
        await queryRunner.manager.save(OrderItems, {
          order_id: order.id,
          ticket_id: item.ticketId,
          show_id: ticket.show_id,
          quantity: item.quantity,
          unit_price: ticket.price,
          total_price: Number(ticket.price) * item.quantity,
          discount_amount: 0,
          final_price: Number(ticket.price) * item.quantity,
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
      items: items.map(item => {
        const ticket = tickets.find(t => t.id === item.ticketId)!;
        return {
          ticketId: item.ticketId,
          showId: ticket.show_id,
          quantity: item.quantity,
          unitPrice: Number(ticket.price),
        };
      }),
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

    // Release inventory
    for (const item of order.orderItems) {
      await this.redisService.atomicReleaseInventory(item.ticket_id, userId);
    }

    // Update order status
    await this.ordersRepo.update(orderId, { status: ORDER_STATUS.CANCELLED });

    this.logger.log(`❌ Order ${orderId} cancelled by user ${userId}`);

    return { orderId, cancelled: true };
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