import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { ProcessPaymentDto } from './dto/payment.dto';

@Controller('orders')
export class OrdersController {

  constructor(private readonly ordersService: OrdersService) {}

  @Get(':orderNumber')
  getOrder(@Param('orderNumber') orderNumber: string) {
    return this.ordersService.getOrder(orderNumber);
  }

  @Post(':orderNumber/payment')
  createPayment(@Param('orderNumber') orderNumber: string, @Req() req: any, @Body() paymentDto: ProcessPaymentDto) {
    return this.ordersService.createPayment(orderNumber, 1, paymentDto);
  }

  @Patch(':orderNumber/cancel')
  cancelOrder(@Param('orderNumber') orderNumber: string) {
    return this.ordersService.cancelOrder(orderNumber);
  }
}
