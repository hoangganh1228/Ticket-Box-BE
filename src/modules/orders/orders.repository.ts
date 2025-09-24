import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseRepository } from 'src/common/base/base.repository';
import { Orders } from 'src/database/entities/Orders';
import { Injectable } from '@nestjs/common';

@Injectable()
export class OrdersRepository extends BaseRepository<Orders> {
  constructor(@InjectRepository(Orders) private readonly orderRepo: Repository<Orders>,) {
    super(orderRepo);
  }

  async findById(id: number) {
    return this.repository.findOne({ where: { id } });
  }

  async findByOrderNumber(orderNumber: string) {
    return this.repository.findOne({ where: { order_number: orderNumber } });
  }

  async findByOrderNumberWithEvent(orderNumber: string) {
    return this.repository.findOne({ where: { order_number: orderNumber }, relations: ['event'] });
  }

  // get my-ticket
  async getMyTickets(
    userId: number,
    status: any,
    compareTime: string,
    date: string,
  ): Promise<any> {

    const qb = this.orderRepo
      .createQueryBuilder('orders')
      .innerJoin('events', 'event', 'event.id = orders.event_id')
      .innerJoin('shows', 'shows', 'shows.event_id = event.id')
      .where('orders.user_id = :userId', { userId });

    if (status && status !== 'all') {
      if (Array.isArray(status)) {
        qb.andWhere('orders.status IN (:...status)', { status });
      } else {
        qb.andWhere('orders.status = :status', { status });
      }
    }

    if (compareTime) {
      qb.andWhere(`shows.time_end ${compareTime} :date`, { date });
    }

    const data = await qb
      .select([
        'event', 'shows', 'orders'
      ])
      .orderBy('orders.created_at', 'DESC')
      .getRawMany();

   return data;
  }
}