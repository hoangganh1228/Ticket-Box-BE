import { Module } from '@nestjs/common';
import { EventRolePermissionService } from './event-role-permission.service';
import { EventRolePermissionController } from './event-role-permission.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventRolePermissions } from '../../database/entities/EventRolePermissions';
import { EventRolePermissionRepository } from './event-role-permission.repository';
import { PermissionEventModule } from '../permission-event/permission-event.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([EventRolePermissions]),
    PermissionEventModule,
  ],
  controllers: [EventRolePermissionController],
  providers: [EventRolePermissionService, EventRolePermissionRepository],
})
export class EventRolePermissionModule {}
