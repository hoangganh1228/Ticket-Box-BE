// import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
// import { InjectRepository } from '@nestjs/typeorm';
// import { DataSource, Repository } from 'typeorm';
// import { Orders } from 'src/database/entities/Orders';
// import { OrderItems } from 'src/database/entities/OrderItems';
// import { Tickets } from 'src/database/entities/Tickets';
// import { Payments } from 'src/database/entities/Payments';
// import { RabbitmqService, BookingMessage } from 'src/common/rabbitmq/rabbitmq.service';
// import { RedisService } from 'src/common/redis/redis.service';
// import { PAYMENT_METHOD, PAYMENT_STATUS } from 'src/common/enums/payment.enum';
// import { ORDER_STATUS } from 'src/common/enums/order_status.enum';

// @Injectable()
// export class PaymentProcessor implements OnModuleInit {
//   private readonly logger = new Logger(PaymentProcessor.name);

//   constructor(
//     @InjectRepository(Orders)
//     private readonly ordersRepo: Repository<Orders>,
//     @InjectRepository(Payments)
//     private readonly paymentsRepo: Repository<Payments>,
//     private readonly dataSource: DataSource,
//     private readonly rabbitmqService: RabbitmqService,
//     private readonly redisService: RedisService,
//   ) {}

//   async onModuleInit() {
//     await this.subscribeToBookingQueue();
//     this.logger.log('💳 Payment Processor initialized');
//   }

//   private async subscribeToBookingQueue() {
//     try {
//       await this.rabbitmqService.consume(async (message: BookingMessage) => {
//         await this.processPayment(message);
//       });
//       this.logger.log('💳 Subscribed to booking queue for payment processing');
//     } catch (error) {
//       this.logger.error('Failed to subscribe to booking queue:', error);
//     }
//   }

//   private async processPayment(bookingMessage: BookingMessage) {
//     const queryRunner = this.dataSource.createQueryRunner();
//     await queryRunner.connect();
//     await queryRunner.startTransaction();

//     try {
//       this.logger.log(`�� Processing payment for order ${bookingMessage.orderId}`);

//       // Lấy thông tin order
//       const order = await queryRunner.manager.findOne(Orders, {
//         where: { id: bookingMessage.orderId },
//         relations: ['orderItems', 'orderItems.ticket'],
//       });

//       if (!order) {
//         throw new Error(`Order ${bookingMessage.orderId} not found`);
//       }

//       // Mock payment processing
//       const paymentResult = await this.mockPaymentProcessing(order);

//       // Tạo payment record
//       const payment = await queryRunner.manager.save(Payments, {
//         user_id: order.user_id,
//         order_id: order.id,  // ✅ THÊM order_id
//         amount: order.final_amount,
//         currency: 'VND',
//         provider: 'Mock Gateway',
//         method: PAYMENT_METHOD.BANK_TRANSFER,
//         status: paymentResult.success ? PAYMENT_STATUS.COMPLETED : PAYMENT_STATUS.FAILED,
//         transaction_id: paymentResult.transactionId,
//         failure_msg: paymentResult.failureReason,
//         created_at: new Date(),
//         updated_at: new Date(),
//       });

//       // Cập nhật order status
//       if (paymentResult.success) {
//         await queryRunner.manager.update(Orders, order.id, {
//           status: ORDER_STATUS.CONFIRMED,
//           updated_at: new Date(),
//         });
//         this.logger.log(`✅ Payment successful for order ${order.id}`);
//       } else {
//         await queryRunner.manager.update(Orders, order.id, {
//           status: ORDER_STATUS.CANCELLED,
//           updated_at: new Date(),
//         });
//         this.logger.log(`❌ Payment failed for order ${order.id}: ${paymentResult.failureReason}`);
//       }

//       await queryRunner.commitTransaction();

//     } catch (error) {
//       await queryRunner.rollbackTransaction();
//       this.logger.error(`�� Payment processing failed for order ${bookingMessage.orderId}:`, error);
//     } finally {
//       await queryRunner.release();
//     }
//   }

//   // Mock payment processing
//   private async mockPaymentProcessing(order: Orders): Promise<{
//     success: boolean;
//     transactionId?: string;
//     failureReason?: string;
//   }> {
//     await new Promise(resolve => setTimeout(resolve, 2000));
//     const isSuccess = Math.random() > 0.2;

//     if (isSuccess) {
//       return {
//         success: true,
//         transactionId: `TXN_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
//       };
//     } else {
//       return {
//         success: false,
//         failureReason: 'Mock payment gateway timeout',
//       };
//     }
//   }
// }
