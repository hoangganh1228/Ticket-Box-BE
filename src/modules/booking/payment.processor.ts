import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Orders } from 'src/database/entities/Orders';
import { Payments } from 'src/database/entities/Payments';
import { RabbitmqService, BookingMessage, PaymentResult } from 'src/common/rabbitmq/rabbitmq.service';
import { RedisService } from 'src/common/redis/redis.service';
import { PAYMENT_METHOD, PAYMENT_STATUS } from 'src/common/enums/payment.enum';
import { ORDER_STATUS } from 'src/common/enums/order_status.enum';

@Injectable()
export class PaymentProcessor implements OnModuleInit {
  private readonly logger = new Logger(PaymentProcessor.name);

  constructor(
    private readonly rabbitmqService: RabbitmqService,
    @InjectRepository(Orders)
    private readonly ordersRepo: Repository<Orders>,
    @InjectRepository(Payments)
    private readonly paymentsRepo: Repository<Payments>,
    private readonly redisService: RedisService,
  ) {}

  async onModuleInit() {
    // Start consuming payment messages
    await this.rabbitmqService.consume(async (message: BookingMessage) => {
      return this.processPayment(message);
    });

    this.logger.log('🚀 Payment processor started');
  }

  private async processPayment(message: BookingMessage): Promise<PaymentResult> {
    this.logger.log(`�� Processing payment for order ${message.orderId}`);

    try {
      // Check if order still exists and is pending
      const order = await this.ordersRepo.findOne({
        where: { id: message.orderId, status: ORDER_STATUS.PENDING },
      });

      if (!order) {
        this.logger.warn(`⚠️ Order ${message.orderId} not found or not pending`);
        return {
          orderId: message.orderId,
          success: false,
          failureReason: 'Order not found or not pending',
          processedAt: new Date().toISOString(),
        };
      }

      // Check if order has expired
      if (new Date(message.expiresAt) < new Date()) {
        this.logger.warn(`⏰ Order ${message.orderId} has expired`);
        
        // Release inventory
        for (const item of message.items) {
          await this.redisService.atomicReleaseInventory(item.ticketId, message.userId);
        }

        // Update order status
        await this.ordersRepo.update(message.orderId, { status: ORDER_STATUS.EXPIRED });

        return {
          orderId: message.orderId,
          success: false,
          failureReason: 'Order expired',
          processedAt: new Date().toISOString(),
        };
      }

      // Mock payment processing (90% success rate)
      const paymentSuccess = await this.mockPaymentProcessing(message);

      if (paymentSuccess) {
        // Payment successful
        await this.handlePaymentSuccess(message, order);
        
        return {
          orderId: message.orderId,
          success: true,
          transactionId: `TXN${Date.now()}`,
          processedAt: new Date().toISOString(),
        };
      } else {
        // Payment failed
        await this.handlePaymentFailure(message, order);
        
        return {
          orderId: message.orderId,
          success: false,
          failureReason: 'Payment failed',
          processedAt: new Date().toISOString(),
        };
      }

    } catch (error) {
      this.logger.error(`❌ Error processing payment for order ${message.orderId}:`, error);
      
      // Send to dead letter queue for manual review
      await this.rabbitmqService.publishToDeadLetter(message, `Processing error: ${error.message}`);
      
      return {
        orderId: message.orderId,
        success: false,
        failureReason: `Processing error: ${error.message}`,
        processedAt: new Date().toISOString(),
      };
    }
  }

  private async mockPaymentProcessing(message: BookingMessage): Promise<boolean> {
    // Simulate payment gateway delay
    await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 2000));
    
    // 90% success rate
    return Math.random() > 0.1;
  }

  private async handlePaymentSuccess(message: BookingMessage, order: Orders) {
    // Confirm inventory
    for (const item of message.items) {
      await this.redisService.atomicConfirmInventory(item.ticketId, message.userId);
    }

    // Create payment record
    await this.paymentsRepo.save({
      user_id: message.userId,
      order_id: message.orderId,
      amount: message.amount,
      currency: 'VND',
      provider: 'mock_payment',
      method: PAYMENT_METHOD.QR,
      status: PAYMENT_STATUS.SUCCEEDED,
      transaction_id: `TXN${Date.now()}`,
    });

    // Update order status
    await this.ordersRepo.update(message.orderId, { status: ORDER_STATUS.CONFIRMED });

    this.logger.log(`✅ Payment successful for order ${message.orderId}`);
  }

  private async handlePaymentFailure(message: BookingMessage, order: Orders) {
    // Release inventory
    for (const item of message.items) {
      await this.redisService.atomicReleaseInventory(item.ticketId, message.userId);
    }

    // Create payment record
    await this.paymentsRepo.save({
      user_id: message.userId,
      order_id: message.orderId,
      amount: message.amount,
      currency: 'VND',
      provider: 'mock_payment',
      method: PAYMENT_METHOD.QR,
      status: PAYMENT_STATUS.FAILED,
      failure_msg: 'Mock payment failed',
    });

    // Update order status
    await this.ordersRepo.update(message.orderId, { status: ORDER_STATUS.FAILED });

    this.logger.log(`❌ Payment failed for order ${message.orderId}`);
  }
}