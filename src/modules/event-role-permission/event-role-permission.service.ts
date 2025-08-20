import { Injectable } from '@nestjs/common';
import { CreateEventRolePermissionDto } from './dto/create-event-role-permission.dto';
import { BaseService } from '../../common/base/base.service';
import { EventRolePermissionRepository } from './event-role-permission.repository';
import { EventRolePermissions } from '../../database/entities/EventRolePermissions';
import { PermissionEventService } from '../permission-event/permission-event.service';
import { In } from 'typeorm';
import { UpdateEventRolePermissionDto } from './dto/update-event-role-permission.dto';
import { PermissionEvent } from 'src/database/entities/PermissionEvent';

@Injectable()
export class EventRolePermissionService extends BaseService<EventRolePermissions> {
  constructor(
    private readonly eventRolePermissionRepo: EventRolePermissionRepository,
    private readonly permissionEventService: PermissionEventService,
  ) {
    super(eventRolePermissionRepo);
  }
  async createEventRolePermissions(
    eventRoleId: string,
    createEventRolePermissionDto: CreateEventRolePermissionDto,
  ): Promise<void> {
    const { permissionIds } = createEventRolePermissionDto;
    if (!permissionIds || permissionIds.length === 0) {
      throw new Error('No permission IDs provided');
    }
    const checkedPermissionIds =
      await this.permissionEventService.findByIds(permissionIds);
    if (checkedPermissionIds.length !== permissionIds.length) {
      throw new Error('Some permission IDs do not exist');
    }
    const entities = permissionIds.map((permissionId) => ({
      event_role_id: +eventRoleId,
      permission_id: permissionId,
    }));
    // Check for duplicates before inserting
    const existingPermissions = await super.findAll({
      where: {
        event_role_id: +eventRoleId,
        permission_id: In(permissionIds),
      },
    });
    if (existingPermissions.length > 0) {
      throw new Error('Some permissions already exist for this event role');
    }
    // Insert only new permissions
    await this.eventRolePermissionRepo.insertMany(entities);
  }
  async updateEventRolePermissions(
    eventRoleId: string,
    updateEventRolePermissionDto: UpdateEventRolePermissionDto,
  ): Promise<void> {
    await this.eventRolePermissionRepo.deleteByEventRoleId(+eventRoleId);
    console.log(eventRoleId);
    await this.createEventRolePermissions(
      eventRoleId,
      updateEventRolePermissionDto,
    );
  }
  async getUserEventPermissions(userId: number, eventId: number): Promise<string[]> {
    return this.eventRolePermissionRepo.getUserEventPermissions(userId, eventId);
  }
  async getEventRolePermissionsByEventRoleId(eventRoleId: string): Promise<PermissionEvent[]> {
    const permissions = await this.eventRolePermissionRepo.findAll({
      where: { event_role_id: +eventRoleId },
      relations: ['permission'],
    });
    return await permissions.map((permission) => permission.permission);
  }
}
