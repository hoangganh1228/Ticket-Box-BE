import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { connect, ChannelModel, Channel } from 'amqplib';
import { PAYMENT_METHOD, PAYMENT_STATUS } from '../enums/payment.enum';
export interface BookingMessage {
  orderId: number;
  userId: number;
  items: Array<{
    ticketId: number;
    showId: number;
    quantity: number;
    unitPrice: number;
  }>;
  amount: number;
  createdAt: string;
  expiresAt: string;
}

export interface PaymentResult {
  orderId: number;
  userId: number;
  success: boolean;
  transactionId?: string;
  amount: number;
  method: PAYMENT_METHOD;
  status: PAYMENT_STATUS;
  message: string;
  timestamp: string;
}

export interface BookingRequestMessage {
  bookingId: string;
  userId: number;
  eventId?: number;
  dto: any;
  retryCount?: number;
}

@Injectable()
export class RabbitmqService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitmqService.name);
  private connection: ChannelModel | null = null;
  private channel: Channel | null = null;

  private readonly url: string;
  private readonly exchangePayment: string = 'payment.exchange';
  private readonly queuePayment: string = 'payment.queue';
  private readonly deadLetterExchangePayment: string = 'payment.dead_letter_exchange';
  private readonly deadLetterQueuePayment: string = 'payment.dead_letter_queue';
  private readonly routingKeyPayment: string = 'payment.process';
  private readonly prefetch: number;
  private readonly consumerCount: number;
  
  // Booking queue
  private readonly bookingQueue = 'booking.queue';
  private readonly bookingRetryQueue = 'booking.queue.retry';
  private readonly bookingDeadLetterQueue = 'booking.queue.dlq';


  constructor(private readonly configService: ConfigService) {
    this.url = this.configService.get<string>('rabbitmq.url')!;
    this.prefetch = this.configService.get<number>('rabbitmq.prefetch')!;
    this.consumerCount = this.configService.get<number>('rabbitmq.consumerCount')!;
  }

  async onModuleInit() {
    await this.connect();
    await this.setup();
  }

  async onModuleDestroy() {
    try {
      if (this.channel) {
        await this.channel.close();
      }
      if (this.connection) {
        await this.connection.close(); // close() nằm trên ChannelModel
      }
    } catch (error) {
      this.logger.error('Error closing RabbitMQ connection', error as Error);
    } finally {
      this.channel = null;
      this.connection = null;
    }
  }

  private async connect() {
    this.connection = await connect(this.url); // ChannelModel
    this.channel = await this.connection.createChannel(); // Channel
    this.logger.log('RabbitMQ connected');
  }

  private async setup() {
    if (!this.channel) throw new Error('Channel not initialized');

    // Payment 
    await this.channel.assertExchange(this.deadLetterExchangePayment, 'direct', { durable: true });
    await this.channel.assertQueue(this.deadLetterQueuePayment, { durable: true });
    await this.channel.bindQueue(this.deadLetterQueuePayment, this.deadLetterExchangePayment, 'dead_letter');

    await this.channel.assertExchange(this.exchangePayment, 'direct', { durable: true });
    await this.channel.assertQueue(this.queuePayment, {
      durable: true,
      deadLetterExchange: this.deadLetterExchangePayment,
      deadLetterRoutingKey: 'dead_letter',
      arguments: { 'x-message-ttl': 300000 },
    });
    await this.channel.bindQueue(this.queuePayment, this.exchangePayment, this.routingKeyPayment);

    // Booking main queue: nack -> vào booking DLQ (default exchange)
    await this.channel.assertQueue(this.bookingQueue, {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': '',
        'x-dead-letter-routing-key': this.bookingDeadLetterQueue,
      },
    });

    // Booking retry queue: hết TTL -> quay lại booking main (default exchange)
    await this.channel.assertQueue(this.bookingRetryQueue, {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': '',
        'x-dead-letter-routing-key': this.bookingQueue,
      },
    });

    // Booking DLQ
    await this.channel.assertQueue(this.bookingDeadLetterQueue, { durable: true });

    await this.channel.prefetch(this.prefetch);
    this.logger.log(`🔧 RabbitMQ setup completed - Prefetch: ${this.prefetch}`);
  }

  async publishPayment(message: BookingMessage, routingKey: string = this.routingKeyPayment): Promise<void> {
    if (!this.channel) throw new Error('Channel not initialized');

    const payload = Buffer.from(JSON.stringify(message));
    const ok = this.channel.publish(
      this.exchangePayment, 
      routingKey, 
      payload, 
      { 
        persistent: true,
        expiration: 300000,
      }
    );

    if (!ok) {
      this.logger.warn('⚠️ Channel publish returned false (backpressure)');
      throw new Error('Queue is full, please try again later');
    }

    this.logger.log(`📤 Published booking message for order ${message.orderId}`);
  }

  async consume(handler: (msg: BookingMessage) => Promise<void>): Promise<void> {
    if (!this.channel) throw new Error('Channel not initialized');

    // Start multiple consumers for better throughput
    for (let i = 0; i < this.consumerCount; i++) {
      await this.channel.consume(
        this.queuePayment,
        async (raw) => {
          if (!raw) return;

          try {
            const content = JSON.parse(raw.content.toString()) as BookingMessage;
            this.logger.log(`📥 Processing order ${content.orderId} (consumer ${i + 1})`);
            
            // ✅ Chỉ gọi handler, không expect return value
            await handler(content);
            
            // Acknowledge message
            this.channel!.ack(raw);
            
            // ✅ Sửa log message
            this.logger.log(`✅ Order ${content.orderId} processed successfully`);
            
          } catch (error) {
            this.logger.error(`❌ Error processing message:`, error);
            
            // Send to dead letter queue
            this.channel!.nack(raw, false, false);
          }
        },
        { noAck: false }
      );
    }

    this.logger.log(` Started ${this.consumerCount} consumers`);
  }


  async publishToDeadLetter(message: BookingMessage | BookingRequestMessage, reason: string, type: 'payment' | 'booking' = 'payment'): Promise<void> {
    if (!this.channel) throw new Error('Channel not initialized');
  
    const deadLetterMessage = {
      ...message,
      reason,
      type,
      timestamp: new Date().toISOString(),
    };
  
    // ✅ Chọn exchange và routing key dựa trên type
    const exchange = type === 'payment' ? this.deadLetterExchangePayment : '';
    const routingKey = type === 'payment' ? 'dead_letter' : this.bookingDeadLetterQueue;
  
    await this.channel.publish(
      exchange,
      routingKey,
      Buffer.from(JSON.stringify(deadLetterMessage)),
      {
        persistent: true,
      }
    );
    
    const messageId = 'orderId' in message ? message.orderId : message.bookingId;
    this.logger.log(`💀 Sent ${type} ${messageId} to dead letter queue: ${reason}`);
  }
  
  // ✅ Thêm method riêng cho booking DLQ
  async publishBookingToDeadLetter(message: BookingRequestMessage, reason: string): Promise<void> {
    return this.publishToDeadLetter(message, reason, 'booking');
  }

  async getQueueStats(): Promise<{
    messageCount: number;
    consumerCount: number;
    queueName: string;
  }> {
    if (!this.channel) throw new Error('Channel not initialized');

    const queueInfo = await this.channel.checkQueue(this.queuePayment);
    return {
      messageCount: queueInfo.messageCount,
      consumerCount: queueInfo.consumerCount,
      queueName: this.queuePayment,
    }
  }

  async publishBookingRequest(msg: BookingRequestMessage): Promise<void> {
    if (!this.channel) throw new Error('Channel not initialized');
    const ok = this.channel.publish('', this.bookingQueue, Buffer.from(JSON.stringify(msg)), { persistent: true });
    if (!ok) throw new Error('Booking queue backpressure');
  }

  async requeueWithDelay(msg: BookingRequestMessage, delayMs: number) {
    if (!this.channel) throw new Error('Channel not initialized');
    const ok = this.channel.publish('', this.bookingRetryQueue, Buffer.from(JSON.stringify(msg)), {
      persistent: true,
      expiration: String(delayMs), // backoff động
    });
    if (!ok) throw new Error('Retry queue backpressure');
  }

  async consumeBookingRequests(handler: (msg: BookingRequestMessage) => Promise<void>) {
    if (!this.channel) throw new Error('Channel not initialized');
    for (let i = 0; i < this.consumerCount; i++) {
      await this.channel.consume(
        this.bookingQueue,
        async (raw) => {
          if (!raw) return;
          try {
            const content = JSON.parse(raw.content.toString()) as BookingRequestMessage;
            await handler(content);
            this.channel!.ack(raw);
          } catch {
            this.channel!.nack(raw, false, false); // -> booking DLQ
          }
        },
        { noAck: false }
      );
    }
    this.logger.log(`📥 Started ${this.consumerCount} booking consumers`);
  }

  async getBookingQueueStats() {
    if (!this.channel) throw new Error('Channel not initialized');
    const info = await this.channel.checkQueue(this.bookingQueue);
    return { queueName: this.bookingQueue, messageCount: info.messageCount, consumerCount: info.consumerCount };
  }
}