import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventsService } from './events.service';
import { EventsController } from './events.controller';
import { Events } from 'src/database/entities/Events';
import { EventsRepository } from './repositories/events.repository';
import { SettingsRepository } from './repositories/settings.repository';
import { Settings } from 'src/database/entities/Settings';
import { PaymentEvent } from 'src/database/entities/PaymentEvent';
import { PaymentEventRepository } from './repositories/payment-event.repository';
import { CloudinaryModule } from 'src/common/cloudinary/cloudinary.module';
import { EventFileUploadModule } from 'src/common/services/uploads/event-file-upload.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Events, Settings, PaymentEvent]),
    CloudinaryModule,
    EventFileUploadModule,
  ],
  controllers: [EventsController],
  providers: [EventsRepository, SettingsRepository,  PaymentEventRepository, EventsService],
  exports: [EventsService, EventsRepository]
})
export class EventsModule {}
