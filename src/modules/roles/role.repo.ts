import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { BaseRepository } from 'src/common/base/base.repository';
import { Repository } from 'typeorm';
import { Roles } from '../../database/entities/Roles';

@Injectable()
export class RoleRepo extends BaseRepository<Roles> {
  constructor(
    @InjectRepository(Roles)
    private readonly rolesRepository: Repository<Roles>,
  ) {
    super(rolesRepository);
  }
  async addPermissions(id, permissions: number[]) {
    this.repository.save({})
  }
}
