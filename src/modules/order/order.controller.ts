import { Controller, Post, Body, Req, UseGuards, Get, Query, Res, Param } from '@nestjs/common';
import { OrderService } from './order.service';
import { Request, Response } from 'express';
import { AuthGuard } from 'src/common/guard/auth.guard';
import { vnpConfig } from 'src/config/vnpay.config';
import { JwtAccessGuard } from '../auth/guards/jwt-access.guard';


@Controller('orders')
export class OrderController {
  constructor(private readonly orderService: OrderService) {}

  // @UseGuards(JwtAccessGuard)
  @Get()
  async getOrderStatus(
    @Query('status') status : string,
    @Query('timeline') timeline : string,
    @Req() req : Request,
  ) {
    const user = req['user'];
    return this.orderService.getOrderStatus(status,timeline,user);
  }   
  
}
