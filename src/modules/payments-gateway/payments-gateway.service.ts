import { forwardRef, Inject, Injectable } from '@nestjs/common';
import { OrdersService } from '../orders/orders.service';
import { ORDER_STATUS } from 'src/common/enums/order_status.enum';
import { MomoProvider } from './providers/momo.provider';
import { CreatePaymentInput } from './providers/payment-provider.interface';

@Injectable()
export class PaymentsGatewayService {
  constructor(
    private readonly momo: MomoProvider,
    @Inject(forwardRef(() => OrdersService))
    private readonly ordersService: OrdersService,
  ) {}

  async createMomo(input: CreatePaymentInput) {
    return this.momo.createPayment(input);
  }

  async momoReturn(query: any) {
    return this.momo.verifyReturn(query);
  }

  async momoWebhook(body: any) {
    const v = await this.momo.verifyWebhook(body);
    if (!v.isValid || !v.orderNumber) return { success: false };

    const payload = {
      orderNumber: v.orderNumber,
      userId: 0,
      status: v.status === 'SUCCESS' ? ORDER_STATUS.PAID : ORDER_STATUS.FAILED,
      paymentInfo: {
        amount: v.amount,
        currency: 'VND',
        provider: 'momo',
        method: 'WALLET',
        status: v.status === 'SUCCESS' ? 'success' : 'failed',
        transactionId: v.providerTransactionId || '',
      },
      items: [], // nếu cần, có thể lấy từ cache/DB
    };

    await this.ordersService.processPaymentDirectly(payload, payload.items);
    return { success: true };
  }
}