import { Module } from '@nestjs/common';
import { PermissionEventService } from './permission-event.service';
import { PermissionEventController } from './permission-event.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PermissionEvent } from '../../database/entities/PermissionEvent';
import { PermissionEventRepository } from './permission-event.repository';

@Module({
  imports: [TypeOrmModule.forFeature([PermissionEvent])],
  controllers: [PermissionEventController],
  providers: [PermissionEventService, PermissionEventRepository],
  exports: [PermissionEventService, PermissionEventRepository],
})
export class PermissionEventModule {}
