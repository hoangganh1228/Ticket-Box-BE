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

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly ordersRepository: OrdersRepository,
    private readonly paymentsRepository: PaymentsRepository,
    private readonly mockBankService: MockBankService,
    private readonly redisService: RedisService,
    private readonly rabbitmqService: RabbitmqService,
    private readonly notificationsGateway: NotificationsGateway

  ) {}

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
    
    const pendingPayload = {
      ...order,
      status: ORDER_STATUS.PENDING,
      paymentInfo: {
        amount: order.final_amount,
        currency: paymentDto.currency,
        provider: paymentDto.provider,
        method: paymentDto.method as PAYMENT_METHOD,
        status: 'pending',
      },
    };

    await this.redisService.set(cacheKey, pendingPayload, 300);

    await this.rabbitmqService.publishBookingRequest({
      bookingId: pendingPayload.bookingId,
      userId: pendingPayload.userId,
      eventId: pendingPayload.eventId,
      dto: pendingPayload,
      retryCount: 0,
    });

    const bankRequest: BankPaymentRequest = {
      orderNumber: order.order_number,
      amount: order.final_amount,
      currency: paymentDto.currency,
      provider: paymentDto.provider,
      method: paymentDto.method as PAYMENT_METHOD,
      userId
    };

    const bankResponse = await this.mockBankService.processPayment(bankRequest);

    const finalizePayload = {
      ...pendingPayload,
      status: bankResponse.success ? ORDER_STATUS.PAID : ORDER_STATUS.FAILED,
      paidAt: bankResponse.success ? new Date().toISOString() : undefined,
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
    await this.redisService.set(cacheKey, finalizePayload, 300);

    await this.rabbitmqService.publishBookingRequest({
      bookingId: finalizePayload.bookingId,
      userId: finalizePayload.userId,
      eventId: finalizePayload.eventId,
      dto: finalizePayload,
      retryCount: 0,
    });

    if (bankResponse.success) {
      this.notificationsGateway.notifyOrderPaid(finalizePayload.userId, {
        orderNumber: finalizePayload.orderNumber,
        bookingId: finalizePayload.bookingId
      });

      if (finalizePayload.email) {
        await this.rabbitmqService.publishEmailNotification({
          to: finalizePayload.email,
          subject: `Thanh toán thành công đơn ${finalizePayload.orderNumber}`,
          template: 'order-paid',
          data: {
            orderNumber: finalizePayload.orderNumber,
            bookingId: finalizePayload.bookingId,
            amount: finalizePayload.amount,
            currency: finalizePayload.currency,
            method: finalizePayload.method,
            status: finalizePayload.status,
            paidAt: finalizePayload.paidAt,
          },
        });
      }

      this.logger.log(`📤 Published ORDER_CONFIRMED for ${orderNumber}`);
    } else {
      this.logger.warn(`💳 Payment failed for ${orderNumber}: ${bankResponse.failureReason || 'unknown reason'}`);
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
}
