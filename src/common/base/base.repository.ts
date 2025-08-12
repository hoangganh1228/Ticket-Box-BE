import { Injectable } from '@nestjs/common';
import {
  DeepPartial,
  FindManyOptions,
  FindOneOptions,
  ObjectLiteral,
  Repository,
} from 'typeorm';

@Injectable()
export class BaseRepository<T extends ObjectLiteral> {              // ObjectLiteral present for key-value
  constructor(protected readonly repository: Repository<T>) { }

  findAll(options?: FindManyOptions<T>): Promise<T[]> {
    return this.repository.find(options);
  }

  findOne(options: FindOneOptions<T>): Promise<T | null> {
    return this.repository.findOne(options);
  }

  create(data: DeepPartial<T>): Promise<T> {
    const entity = this.repository.create(data);
    return this.repository.save(entity);
  }

  update(id: number, data: DeepPartial<T>): Promise<T> {
    return this.repository.save({ ...data, id } as any);
  }

  delete(id: number): Promise<void> {
    return this.repository.delete(id).then(() => undefined);
  }
}
