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
import { DataSource } from 'typeorm';
import { Orders } from 'src/database/entities/Orders';
import { Payments } from 'src/database/entities/Payments';
import { OrderItems } from 'src/database/entities/OrderItems';
import { Tickets } from 'src/database/entities/Tickets';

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
    private readonly dataSource: DataSource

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
        amount: order.finalAmount,
        currency: paymentDto.currency,
        provider: paymentDto.provider,
        method: paymentDto.method as PAYMENT_METHOD,
        status: 'pending',
      },
    };

    // await this.redisService.set(cacheKey, pendingPayload, 300);

    await this.rabbitmqService.publishBookingRequest({
      bookingId: pendingPayload.bookingId,
      userId: pendingPayload.userId,
      eventId: pendingPayload.eventId,
      dto: pendingPayload,
      retryCount: 0,
    });

    await this.waitForOrderCreated(orderNumber, 10000);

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
    // await this.redisService.set(cacheKey, finalizePayload, 300);

    await this.processPaymentDirectly(finalizePayload, finalizePayload.items);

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


  private async processPaymentDirectly(payload: any, items: any[]) {
    const queryRunner = this.dataSource.createQueryRunner();
    
    try {
        await queryRunner.connect();
        await queryRunner.startTransaction();

        // 1. Tìm order trong DB
        const order = await queryRunner.manager.findOne(Orders, {
            where: { order_number: payload.orderNumber }
        });

        if (!order) {
            throw new Error(`Order ${payload.orderNumber} not found in database`);
        }

        // 2. Cập nhật order status
        await queryRunner.manager.update(Orders, 
            { id: order.id },
            {
              status: payload.status,
              // paid_at: payload.paidAt,
              updated_at: new Date()
            }
        );

        const payment = queryRunner.manager.create(Payments, {
            user_id: payload.userId,
            order_id: order.id,
            amount: payload.paymentInfo.amount,
            currency: payload.paymentInfo.currency,
            provider: payload.paymentInfo.provider,
            method: payload.paymentInfo.method,
            status: payload.paymentInfo.status,
            transaction_id: payload.paymentInfo.transactionId,
            failure_msg: payload.paymentInfo.failureReason,
            bank_reference: payload.paymentInfo.bankReference,
            processing_time: payload.paymentInfo.processingTime,
            created_at: new Date(),
            updated_at: new Date(),
        });
        
        await queryRunner.manager.save(payment);

        // 4. Xử lý theo kết quả thanh toán
        if (payload.status === ORDER_STATUS.PAID) {
            // ✅ THÀNH CÔNG: Tạo order_items và cập nhật ticket inventory
            await this.handleSuccessfulPayment(queryRunner, order.id, items);
        } else {
            // ❌ THẤT BẠI: Release tickets về Redis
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

  private async handleSuccessfulPayment(queryRunner: any, orderId: number, items: any[]): Promise<void> {
    for (const item of items) {
        const total_price = item.unit_price * item.quantity;
        await queryRunner.manager.save(OrderItems, {
            order_id: orderId,
            ticket_id: item.ticket_id,
            show_id: item.show_id,
            quantity: item.quantity,
            unit_price: item.unit_price,
            total_price: total_price,
            discount_amount: item.discount_amount || 0,
            special_requests: item.special_requests || '',
            created_at: new Date(),
            updated_at: new Date(),
        });

        // 2. Cập nhật ticket inventory (giảm số lượng vé)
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

        // 3. Confirm reservation trong Redis (xóa reserved tickets)
        await this.redisService.confirmReservation(
            item.ticket_id, 
            items[0].user_id, // hoặc lấy từ payload
            item.quantity
        );
    }

    this.logger.log(`✅ Order items created and tickets confirmed for order ${orderId}`);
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
