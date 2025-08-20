import { Injectable } from '@nestjs/common';
import { BaseService } from '../../common/base/base.service';
import { PermissionEventRepository } from './permission-event.repository';
import { generateCode } from '../../common/helpers/generate';
import { CreatePermissionEventDto } from './dto/create-permission-event.dto';
import { UpdatePermissionEventDto } from './dto/update-permission-event.dto';
import { PermissionEvent } from '../../database/entities/PermissionEvent';

@Injectable()
export class PermissionEventService extends BaseService<PermissionEvent> {
  constructor(private readonly permissionEventRepo: PermissionEventRepository) {
    super(permissionEventRepo);
  }

  async create(createEventRoleDto: CreatePermissionEventDto) {
    const { display_name } = createEventRoleDto;
    const code = generateCode(display_name);
    const checkDisplayNameExists = await this.permissionEventRepo.findOne({
      where: { display_name },
    });
    if (checkDisplayNameExists) {
      throw new Error(
        `Event role with display name ${display_name} already exists.`,
      );
    }
    const checkCodeExists = await this.permissionEventRepo.findOne({
      where: { code },
    });
    if (checkCodeExists) {
      throw new Error(`Event role with code ${code} already exists.`);
    }
    createEventRoleDto.code = code;
    return this.permissionEventRepo.create(createEventRoleDto);
  }
  async update(id: number, updateEventRoleDto: UpdatePermissionEventDto) {
    const { display_name } = updateEventRoleDto;
    const code = generateCode(display_name);
    const checkDisplayNameExists = await this.permissionEventRepo.findOne({
      where: { display_name },
    });
    if (checkDisplayNameExists && checkDisplayNameExists.id !== id) {
      throw new Error(
        `Event role with display name ${display_name} already exists.`,
      );
    }
    const checkCodeExists = await this.permissionEventRepo.findOne({
      where: { code },
    });
    if (checkCodeExists && checkCodeExists.id !== id) {
      throw new Error(`Event role with code ${code} already exists.`);
    }
    updateEventRoleDto.code = code;
    return this.permissionEventRepo.update(id, updateEventRoleDto);
  }

  async findAllEventRole() {
    return await this.permissionEventRepo.findAll();
  }

  async detail(id: number) {
    const eventRole = await this.permissionEventRepo.findOne({ where: { id } });
    if (!eventRole) {
      throw new Error(`Event role with id ${id} does not exist.`);
    }
    return eventRole;
  }

  async remove(id: number) {
    const eventRole = await this.permissionEventRepo.findOne({ where: { id } });
    if (!eventRole) {
      throw new Error(`Event role with id ${id} does not exist.`);
    }
    return this.permissionEventRepo.delete(id);
  }
  async findByIds(ids: number[]) {
    if (!ids || ids.length === 0) {
      throw new Error('No IDs provided');
    }
    const eventRoles = await this.permissionEventRepo.findByIds(ids);
    const missingIds = ids.filter(
      (id) => !eventRoles.some((role) => role.id === id),
    );
    if (missingIds.length > 0) {
      throw new Error(`Some IDs do not exist: ${missingIds.join(', ')}`);
    }
    return eventRoles;
  }
}
