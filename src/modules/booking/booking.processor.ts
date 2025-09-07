import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { RabbitmqService } from 'src/common/rabbitmq/rabbitmq.service';
import { BookingService } from './booking.service';

@Injectable()
export class BookingProcessor implements OnModuleInit {
  private readonly logger = new Logger(BookingProcessor.name);

  constructor(
    private readonly rabbitmqService: RabbitmqService,
    private readonly bookingService: BookingService,
  ) {}

  async onModuleInit() {
    await this.subscribeToBookingQueue();
    this.logger.log('🎫 Booking Processor initialized');
  }

  private async subscribeToBookingQueue() {
    try {
      await this.rabbitmqService.consumeBooking(async (message) => {
        await this.processBookingRequest(message);
      });
      this.logger.log('📥 Subscribed to booking queue');
    } catch (error) {
      this.logger.error('Failed to subscribe to booking queue:', error);
    }
  }

  private async processBookingRequest(message: any) {
    const { bookingId, userId, dto, retryCount = 0 } = message;
    
    try {
      this.logger.log(`�� Processing booking request ${bookingId} (attempt ${retryCount + 1})`);
      
      // Process the booking
      await this.bookingService.processBookingFromQueue(dto);
      
      this.logger.log(`✅ Booking ${bookingId} processed successfully`);
      
    } catch (error) {
      this.logger.error(`❌ Error processing booking ${bookingId}:`, error);
      
      // Handle retry logic
      if (retryCount < 3) {
        const delayMs = Math.pow(2, retryCount) * 1000; // Exponential backoff
        this.logger.log(`🔄 Retrying booking ${bookingId} in ${delayMs}ms`);
        
        await this.rabbitmqService.requeueWithDelay({
          ...message,
          retryCount: retryCount + 1
        }, delayMs);
      } else {
        this.logger.error(`💀 Booking ${bookingId} failed after ${retryCount + 1} attempts, sending to DLQ`);
        
        await this.rabbitmqService.publishBookingToDeadLetter({
          ...message,
          retryCount: retryCount + 1
        }, `Failed after ${retryCount + 1} attempts: ${error.message}`);
      }
    }
  }
}