import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventRoleService } from './event-role.service';
import { EventRoleController } from './event-role.controller';
import { EventRoles } from '../../database/entities/EventRoles';
import { EventRoleRepository } from './event-role.repository';

@Module({
  imports: [TypeOrmModule.forFeature([EventRoles])],
  controllers: [EventRoleController],
  providers: [EventRoleService, EventRoleRepository],
  exports: [EventRoleService],
})
export class EventRoleModule {}
