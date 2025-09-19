import { Injectable, NotFoundException, Logger, BadRequestException } from '@nestjs/common';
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
    private readonly eventREpo: EventRepository

  ) { }

  async getOrder(orderNumber: string) {
    const cached = await this.redisService.get<any>(`order:${orderNumber}`);
    if (!cached) throw new NotFoundException('Order not found in cache');
    return cached;
  }

  async createPayment(orderNumber: string, userId: number, paymentDto: ProcessPaymentDto) {
    const cacheKey = `order:${orderNumber}`;
    const order = await this.redisService.get<any>(cacheKey);
    if (!order) throw new NotFoundException('Order not found in cache');

    if (order.status !== 'RESERVED') {
      throw new BadRequestException(`Invalid booking status: ${order.status}`);
    }

    // Process payment with mock bank
    const bankRequest: BankPaymentRequest = {
      orderNumber: order.order_number,
      amount: order.final_amount,
      currency: paymentDto.currency,
      provider: paymentDto.provider,
      method: paymentDto.method as PAYMENT_METHOD,
      userId
    };

    const bankResponse = await this.mockBankService.processPayment(bankRequest);

    // Update payment with bank response
    if (bankResponse.success) {
      const updated = {
        ...order,
        status: ORDER_STATUS.PAID,
        paidAt: new Date().toISOString(),
        paymentInfo: {
          amount: bankRequest.amount,
          currency: bankRequest.currency,
          provider: bankRequest.provider,
          method: bankRequest.method,
          status: bankResponse.status,
          transactionId: bankResponse.transactionId || '',
          failureReason: bankResponse.failureReason || '',
          bankReference: bankResponse.bankReference,
          processingTime: bankResponse.processingTime,
        },
      };
      await this.redisService.set(cacheKey, updated, 300);

      // Publish để worker ghi DB
      await this.rabbitmqService.publishBookingRequest({
        bookingId: updated.bookingId,
        userId: updated.userId,
        eventId: updated.eventId,
        dto: updated,
        retryCount: 0,
      });

      this.notificationsGateway.notifyOrderPaid(updated.userId, {
        orderNumber: updated.orderNumber,
        bookingId: updated.bookingId
      });

      if (updated.email) {
        await this.rabbitmqService.publishEmailNotification({
          to: updated.email,
          subject: `Thanh toán thành công đơn ${updated.orderNumber}`,
          template: 'order-paid',
          data: {
            orderNumber: updated.orderNumber,
            bookingId: updated.bookingId,
            amount: updated.amount,
            currency: updated.currency,
            method: updated.method,
            status: updated.status,
            paidAt: updated.paidAt,
          },
        });
      }

      this.logger.log(`📤 Published ORDER_CONFIRMED for ${orderNumber}`);
    }

    return {
      payment: {
        orderNumber: order.order_number,
        amount: bankRequest.amount,
        currency: bankRequest.currency,
        provider: bankRequest.provider,
        method: bankRequest.method,
        status: bankResponse.status,
        transactionId: bankResponse.transactionId,
        failureReason: bankResponse.failureReason,
      },
      bankResponse: {
        success: bankResponse.success,
        transactionId: bankResponse.transactionId,
        status: bankResponse.status,
        failureReason: bankResponse.failureReason,
        bankReference: bankResponse.bankReference,
        processingTime: bankResponse.processingTime,
      },
    };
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



    return this.ordersRepository.getMyTickets(1, statusOrder, compareTime, date);
  }
}
