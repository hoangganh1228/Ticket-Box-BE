import { Injectable } from '@nestjs/common';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { BaseService } from '../../common/base/base.service';
import { Roles } from '../../database/entities/Roles';
import { RoleRepo } from './role.repo';

@Injectable()
export class RolesService extends BaseService<Roles> {
  constructor(private readonly roleRepo: RoleRepo) {
    super(roleRepo);
  }
  async addPermissions(id: number, permissions: number[]) {
    const role = await this.roleRepo.findOne({ where: { id } });
    if (!role) {
      throw new Error('Role not found');
    }
  }
}
