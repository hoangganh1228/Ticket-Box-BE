import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { connect, ChannelModel, Channel } from 'amqplib';

export interface BookingMessage {
  orderId: number;
  userId: number;
  items: Array<{ ticketId: number; showId: number; quantity: number; unitPrice: number }>;
  amount: number;
  createdAt: string;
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

  constructor(private readonly configService: ConfigService) {
    this.url = this.configService.get<string>('rabbitmq.url')!;
    this.exchange = this.configService.get<string>('rabbitmq.exchange')!;
    this.queue = this.configService.get<string>('rabbitmq.queue')!;
    this.deadLetterExchange = this.configService.get<string>('rabbitmq.deadLetterExchange')!;
    this.deadLetterQueue = this.configService.get<string>('rabbitmq.deadLetterQueue')!;
    this.routingKey = this.configService.get<string>('rabbitmq.routingKey')!;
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
    });
    await this.channel.bindQueue(this.queue, this.exchange, this.routingKey);
    await this.channel.prefetch(10);
  }

  async publish(message: unknown, routingKey: string = this.routingKey): Promise<void> {
    if (!this.channel) throw new Error('Channel not initialized');
    const ok = this.channel.publish(this.exchange, routingKey, Buffer.from(JSON.stringify(message)), { persistent: true });
    if (!ok) this.logger.warn('Channel publish returned false (backpressure).');
  }

  async publishBooking(msg: BookingMessage): Promise<void> {
    return this.publish(msg, this.routingKey);
  }

  async consume(handler: (msg: BookingMessage) => Promise<void>): Promise<void> {
    if (!this.channel) throw new Error('Channel not initialized');
    await this.channel.consume(this.queue, async (raw) => {
      if (!raw) return;
      try {
        const content = JSON.parse(raw.content.toString()) as BookingMessage;
        await handler(content);
        this.channel!.ack(raw);
      } catch (err) {
        this.channel!.nack(raw, false, false); // send to DLQ
      }
    }, { noAck: false });
  }
}