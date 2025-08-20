import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { BaseRepository } from 'src/common/base/base.repository';
import { PermissionEvent } from '../../database/entities/PermissionEvent';

@Injectable()
export class PermissionEventRepository extends BaseRepository<PermissionEvent> {
  constructor(
    @InjectRepository(PermissionEvent) repo: Repository<PermissionEvent>,
  ) {
    super(repo);
  }
  async findByIds(ids: number[]): Promise<PermissionEvent[]> {
    return await this.repository.find({
      where: {
        id: In(ids),
      },
    });
  }

}
