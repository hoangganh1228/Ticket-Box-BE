import {
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderRepository } from './order.repo';
import { DataSource, EntityManager } from 'typeorm';
import { Users } from 'src/database/entities/Users';
import { PaymentMethodService } from '../payment-method/payment-method.service';
import { PaymentTransactionRepo } from '../payment-transaction/payment-transaction.repo';
import { Orders } from 'src/database/entities/Orders';

@Injectable()
export class OrderService {
  constructor(
    private readonly orderRepo: OrderRepository,
    private readonly dataSource: DataSource,
    private readonly paymentService: PaymentMethodService,
    private readonly paymentTransactionRepo: PaymentTransactionRepo,
  ) {}

  // ✅ Xử lý IPN hoặc Return

  // hàm tách createOrder

  async getOrderStatus (status : string, timeline : string, user : any) {
    return this.orderRepo.getOrderStatus(status, timeline, user);
  }
}
