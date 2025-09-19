import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { ProcessPaymentDto } from './dto/payment.dto';
import { JwtAccessGuard } from '../auth/guards/jwt-access.guard';
import { OrderByUserDto } from './dto/orderByUser.dto';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';

@Controller('orders')
export class OrdersController {

  constructor(private readonly ordersService: OrdersService) { }
  @Get('user-orders')
  @UseGuards(JwtAccessGuard)
  getUserOrdersAndTicket(@Req() req: any,
    @Query() query: OrderByUserDto,
  ) {
    const userId = req.user.sub;
    return this.ordersService.getUserOrdersAndTicket(userId, query);
  }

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
