import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseRepository } from 'src/common/base/base.repository';
import { Orders } from 'src/database/entities/Orders';
import { Injectable } from '@nestjs/common';

@Injectable()
export class OrdersRepository extends BaseRepository<Orders> {
  constructor(@InjectRepository(Orders) repo: Repository<Orders>) {
    super(repo);
  }

  async findById(id: number) {
    return this.repository.findOne({ where: { id } });
  }

  async findByOrderNumber(orderNumber: string) {
    return this.repository.findOne({ where: { order_number: orderNumber } });
  }
}