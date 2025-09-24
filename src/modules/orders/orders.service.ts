import { Injectable, NotFoundException, Logger, BadRequestException, forwardRef, Inject } from '@nestjs/common';
import { OrdersRepository } from './orders.repository';
import { ProcessPaymentDto } from './dto/payment.dto';
import { PaymentsRepository } from './payments.repository';
import { MockBankService, BankPaymentRequest } from './mock-bank.service';
import { PAYMENT_METHOD } from 'src/common/enums/payment.enum';
import { RedisService } from 'src/common/redis/redis.service';
import { RabbitmqService } from 'src/common/rabbitmq/rabbitmq.service';
import { ORDER_STATUS } from 'src/common/enums/order_status.enum';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { OrderByUserDto } from './dto/orderByUser.dto';
import { EventRepository } from '../events/events.repo';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';
import { DataSource } from 'typeorm';
import { Orders } from 'src/database/entities/Orders';
import { Payments } from 'src/database/entities/Payments';
import { Tickets } from 'src/database/entities/Tickets';
import { PaymentsGatewayService } from '../payments-gateway/payments-gateway.service';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly ordersRepository: OrdersRepository,
    private readonly paymentsRepository: PaymentsRepository,
    private readonly mockBankService: MockBankService,
    private readonly redisService: RedisService,
    private readonly rabbitmqService: RabbitmqService,
    private readonly notificationsGateway: NotificationsGateway,
    private readonly eventREpo: EventRepository,
    private readonly dataSource: DataSource,
    @Inject(forwardRef(() => PaymentsGatewayService))
    private readonly paymentsGatewayService: PaymentsGatewayService

  ) { }

  async getOrder(orderNumber: string) {
    const cached = await this.redisService.get<any>(`order:${orderNumber}`);
    const { eventId } = cached || {};
    const event = eventId ? await this.eventREpo.findOne({
      where: { id: eventId },
    }) : null;
    if (event) {
      cached.eventName = event.name;
    }

    if (!cached) throw new NotFoundException('Order not found in cache');
    return cached;
  }

  async createPayment(orderNumber: string, userId: number, paymentDto: ProcessPaymentDto) {
    const { currency, method, provider, EventId, ShowId } = paymentDto;
    
    const cacheKey = `order:${orderNumber}`;
    const order = await this.redisService.get<any>(cacheKey);
    if (!order) throw new NotFoundException('Order not found in cache');

    if (order.status !== 'RESERVED') {
      throw new BadRequestException(`Invalid booking status: ${order.status}`);
    }

    const pendingPayload = {
      ...order,
      status: ORDER_STATUS.PENDING,
      paymentInfo: {
        amount: order.finalAmount,
        currency: currency,
        provider: provider,
        method: method as PAYMENT_METHOD,
        status: 'pending',
      },
    };


    await this.rabbitmqService.publishBookingRequest({
      bookingId: pendingPayload.bookingId,
      userId: pendingPayload.userId,
      eventId: pendingPayload.eventId,
      dto: pendingPayload,
      retryCount: 0,
    });

    await this.redisService.set(cacheKey, {
      ...pendingPayload,
      expiresAt: new Date(Date.now() + 1800 * 1000).toISOString(),
    }, 1800);


    if ((paymentDto.provider || '').toLowerCase() === 'momo') {
      const createRes = await this.paymentsGatewayService.createMomo({
        orderNumber: order.order_number || orderNumber,
        amount: order.final_amount || order.finalAmount,
        description: `Thanh toán đơn ${orderNumber}`,
        userId,
        EventId,
        ShowId,
      });

      if (!createRes.payUrl) {
        this.logger.warn(`MoMo createPayment failed for ${orderNumber}`, createRes?.raw);
        throw new BadRequestException('Không tạo được giao dịch MoMo');
      }

      return {
        provider: 'momo',
        redirectUrl: createRes.payUrl,
        deeplink: createRes.deeplink,
        orderNumber,
      };

      // if (bankResponse.success) {
      //   this.notificationsGateway.notifyOrderPaid(finalizePayload.userId, {
      //     orderNumber: finalizePayload.orderNumber,
      //     bookingId: finalizePayload.bookingId
      //   });


      //   if (finalizePayload.email) {
      //     await this.rabbitmqService.publishEmailNotification({
      //       to: finalizePayload.email,
      //       subject: `Thanh toán thành công đơn ${finalizePayload.orderNumber}`,
      //       template: 'order-paid',
      //       data: {
      //         orderNumber: finalizePayload.orderNumber,
      //         bookingId: finalizePayload.bookingId,
      //         amount: finalizePayload.amount,
      //         currency: finalizePayload.currency,
      //         method: finalizePayload.method,
      //         status: finalizePayload.status,
      //         paidAt: finalizePayload.paidAt,
      //       },
      //     });
      //   }

      //   this.logger.log(`📤 Published ORDER_CONFIRMED for ${orderNumber}`);
      // } else {
      //   this.logger.warn(`💳 Payment failed for ${orderNumber}: ${bankResponse.failureReason || 'unknown reason'}`);
      // }

      // return {
      //   payment: {
      //     orderNumber: order.order_number,
      //     amount: bankRequest.amount,
      //     currency: bankRequest.currency,
      //     provider: bankRequest.provider,
      //     method: bankRequest.method,
      //     status: bankResponse.status,
      //     transactionId: bankResponse.transactionId,
      //     failureReason: bankResponse.failureReason,
      //   },
      //   bankResponse: {
      //     success: bankResponse.success,
      //     transactionId: bankResponse.transactionId,
      //     status: bankResponse.status,
      //     failureReason: bankResponse.failureReason,
      //     bankReference: bankResponse.bankReference,
      //     processingTime: bankResponse.processingTime,
      //   },
      // };

    }
  }
  private async waitForOrderCreated(orderNumber: string, timeoutMs: number): Promise<void> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeoutMs) {
      const order = await this.ordersRepository.findByOrderNumber(orderNumber);
      if (order) {
        this.logger.log(`✅ Order ${orderNumber} created successfully`);
        return;
      }

      await new Promise(resolve => setTimeout(resolve, 50));
    }

    throw new Error(`Order ${orderNumber} not created within ${timeoutMs}ms`);
  }


  async processPaymentDirectly(payload: any, items: any[]) {
    const queryRunner = this.dataSource.createQueryRunner();
    try {
      await queryRunner.connect();
      await queryRunner.startTransaction();

      const order = await queryRunner.manager.findOne(Orders, {
        where: { order_number: payload.orderNumber }
      });
      if (!order) {
        throw new Error(`Order ${payload.orderNumber} not found in database`);
      }

      await queryRunner.manager.update(Orders,
        { id: order.id },
        {
          status: payload.status,
          updated_at: new Date()
        }
      );

      const payment = await queryRunner.manager.findOne(Payments, {
        where: { order_id: order.id }
      });

      if (payment) {
        await queryRunner.manager.update(Payments,
          { id: payment.id },
          {
            status: payload.paymentInfo.status,
            transaction_id: payload.paymentInfo.transactionId,
            failure_msg: payload.paymentInfo.failureReason,
            // bank_reference: payload.paymentInfo.bankReference,
            // processing_time: payload.paymentInfo.processingTime,
            updated_at: new Date(),
          }
        );
      }
      // 4. Xử lý theo kết quả thanh toán
      if (payload.status === ORDER_STATUS.PAID) {
        await this.handleSuccessfulPayment(queryRunner, order.id, payload.userId, items);
        await this.redisService.del(`order:${payload.orderNumber}`);
      } else {
        await this.handleFailedPayment(payload.userId, items);
      }

      await queryRunner.commitTransaction();
      this.logger.log(`✅ Payment result processed for order ${payload.orderNumber}`);

    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error(`❌ Error processing payment result:`, error);
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private async handleSuccessfulPayment(queryRunner: any, orderId: number, userId: number, items: any[]): Promise<void> {
    console.log('items', items);
    for (const item of items) {
      const res = await queryRunner.manager
        .createQueryBuilder()
        .update(Tickets)
        .set({ total_ticket: () => `total_ticket - ${item.quantity}` })
        .where('id = :id AND total_ticket >= :qty', {
          id: item.ticket_id,
          qty: item.quantity
        })
        .execute();

      if (res.affected === 0) {
        throw new Error(`Not enough ticket quantity for ticket ${item.ticket_id}`);
      }
      await this.redisService.confirmReservation(
        item.ticket_id,
        userId, // hoặc lấy từ payload
        item.quantity
      );
    }

    this.logger.log(`✅ Tickets confirmed and inventory updated for order ${orderId}`);
  }

  private async handleFailedPayment(userId: number, items: any[]): Promise<void> {
    // Release reserved tickets về Redis
    for (const item of items) {
      try {
        await this.redisService.releaseReservedTickets(
          item.ticket_id,
          userId,
          item.quantity
        );
        this.logger.log(`�� Released ${item.quantity} tickets for user ${userId}, ticket ${item.ticket_id}`);
      } catch (error) {
        this.logger.error(`❌ Error releasing tickets:`, error);
      }
    }

    this.logger.log(`🔄 All reserved tickets released for failed payment`);
  }

  async cancelOrder(orderNumber: string) {
    const cacheKey = `order:${orderNumber}`;
    const cached = await this.redisService.get<any>(cacheKey);
    await this.redisService.del(cacheKey);

    if (cached?.items?.length && cached?.userId) {
      const userId = cached.userId as number;

      for (const item of cached.items) {
        await this.redisService.releaseReservedTickets(
          item.ticket_id,
          userId,
          item.quantity
        );
        await this.redisService.cleanupReservationHolds(item.ticket_id, userId);
      }
    }
  }

  async getPaymentStatus(orderNumber: string) {
    const order = await this.ordersRepository.findByOrderNumber(orderNumber);
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    // Get latest payment for this order
    const payments = await this.paymentsRepository.findByOrderId(order.id);

    return {
      orderNumber: order.order_number,
      orderStatus: order.status,
      payments: payments.map(payment => ({
        id: payment.id,
        amount: payment.amount,
        currency: payment.currency,
        provider: payment.provider,
        method: payment.method,
        status: payment.status,
        transactionId: payment.transaction_id,
        failureMsg: payment.failure_msg,
        createdAt: payment.created_at,
        updatedAt: payment.updated_at
      }))
    };
  }
  async getUserOrdersAndTicket(userId: number, query: OrderByUserDto) {
    const { status, time } = query;

    const statusMapping: Record<string, string[]> = {
      success: ['paid', 'confirmed'],
      processing: ['pending'],
      cancelled: ['cancelled', 'expired', 'refunded', 'failed'],
    };

    const statusOrder: string | string[] = status === 'all' ? '' : statusMapping[status] || [];


    const date = new Date().toISOString();
    const compareTime = time === 'upcoming' ? '>' : time ? '<' : '';



    return this.ordersRepository.getMyTickets(userId, statusOrder, compareTime, date);
  }
   async getOrderStatus (status : string, timeline : string, user : any) {
    return this.ordersRepository.getOrderStatus(status, timeline, user);
  }
}
