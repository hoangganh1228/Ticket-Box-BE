import {
  Injectable,
} from '@nestjs/common';
import { OrderRepository } from './order.repo';

@Injectable()
export class OrderService {
  constructor(
    private readonly orderRepo: OrderRepository,
  ) {}

  async getOrderStatus (status : string, timeline : string, user : any) {
    return this.orderRepo.getOrderStatus(status, timeline, user);
  }
}
