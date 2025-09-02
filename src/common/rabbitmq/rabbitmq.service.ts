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

@Injectable()
export class RabbitmqService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitmqService.name);
  private connection: ChannelModel | null = null;
  private channel: Channel | null = null;

  private readonly url: string;
  private readonly exchange: string;
  private readonly queue: string;
  private readonly deadLetterExchange: string;
  private readonly deadLetterQueue: string;
  private readonly routingKey: string;
  private readonly prefetch: number;
  private readonly consumerCount: number;

  constructor(private readonly configService: ConfigService) {
    this.url = this.configService.get<string>('rabbitmq.url')!;
    this.exchange = this.configService.get<string>('rabbitmq.exchange')!;
    this.queue = this.configService.get<string>('rabbitmq.queue')!;
    this.deadLetterExchange = this.configService.get<string>('rabbitmq.deadLetterExchange')!;
    this.deadLetterQueue = this.configService.get<string>('rabbitmq.deadLetterQueue')!;
    this.routingKey = this.configService.get<string>('rabbitmq.routingKey')!;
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

    await this.channel.assertExchange(this.deadLetterExchange, 'direct', { durable: true });
    await this.channel.assertQueue(this.deadLetterQueue, { durable: true });
    await this.channel.bindQueue(this.deadLetterQueue, this.deadLetterExchange, 'dead_letter');

    await this.channel.assertExchange(this.exchange, 'direct', { durable: true });
    await this.channel.assertQueue(this.queue, {
      durable: true,
      deadLetterExchange: this.deadLetterExchange,
      deadLetterRoutingKey: 'dead_letter',
      arguments: {
        'x-message-ttl': 300000,  // 5 minutes
      },
    });
    await this.channel.bindQueue(this.queue, this.exchange, this.routingKey);
    await this.channel.prefetch(this.prefetch);

    this.logger.log(`🔧 RabbitMQ setup completed - Prefetch: ${this.prefetch}`);
  }

  async publishBooking(message: BookingMessage, routingKey: string = this.routingKey): Promise<void> {
    if (!this.channel) throw new Error('Channel not initialized');

    const payload = Buffer.from(JSON.stringify(message));
    const ok = this.channel.publish(
      this.exchange, 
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
        this.queue,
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


  async publishToDeadLetter(message: BookingMessage, reason: string): Promise<void> {
    if (!this.channel) throw new Error('Channel not initialized');

    const deadLetterMessage = {
      ...message,
      reason,
      timestamp: new Date().toISOString(),
    };

    await this.channel.publish(
      this.deadLetterExchange,
      'dead_letter',
      Buffer.from(JSON.stringify(deadLetterMessage)),
      {
        persistent: true,
      }
    );
    this.logger.log(`💀 Sent order ${message.orderId} to dead letter queue: ${reason}`);
  }

  async getQueueStats(): Promise<{
    messageCount: number;
    consumerCount: number;
    queueName: string;
  }> {
    if (!this.channel) throw new Error('Channel not initialized');

    const queueInfo = await this.channel.checkQueue(this.queue);
    return {
      messageCount: queueInfo.messageCount,
      consumerCount: queueInfo.consumerCount,
      queueName: this.queue,
    }
  }
}