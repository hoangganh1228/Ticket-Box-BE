import { Body, Controller, Get, Param, ParseIntPipe, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAccessGuard } from '../auth/guards/jwt-access.guard';
import { BookingService } from './booking.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { ProcessPaymentDto } from '../orders/dto/payment.dto';

@Controller('events/:eventId')
// @UseGuards(JwtAccessGuard)
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}
  
  @Get('booking/:showId')
  async getBooking(@Param('showId', ParseIntPipe) showId: number) {
    return this.bookingService.getInfoShow(showId);
  }

  @Post('booking')
  async createBooking(@Req() req: any, @Body() dto: CreateBookingDto) {
    const userId = req.user?.sub ?? dto.userId ?? 1; // Fallback for testing
    console.log('userId', userId);
    const userEmail = req.user?.email ?? dto.email ?? "test@example.com";
    return this.bookingService.createBooking(userId, dto, userEmail);
  }

  @Get('booking/:orderNumber/ttl')
  async getBookingTTL(@Param('orderNumber') orderNumber: string) {
    return this.bookingService.getBookingTTL(orderNumber);
  }

  @Get('booking/:orderNumber/status')
  async checkBookingStatus(@Param('orderNumber') orderNumber: string) {
    return this.bookingService.checkBookingStatus(orderNumber);
  }


  // @Post('orders/:orderId/cancel')
  // async cancelBooking(
  //   @Req() req: any,
  //   @Param('orderId', ParseIntPipe) orderId: number
  // ) {
  //   const userId = req.user?.sub ?? 1;
  //   return this.bookingService.cancelBooking(orderId, userId);
  // }

  // @Get('orders/:orderId')
  // async getOrderStatus(
  //   @Req() req: any,
  //   @Param('orderId', ParseIntPipe) orderId: number
  // ) {
  //   const userId = req.user?.sub ?? 1;
  //   return this.bookingService.getOrderStatus(orderId, userId);
  // }

  // @Get('orders/:orderId')
  // async getPayment(@Param('orderNumber', ParseIntPipe) orderNumber: number) {
  //   return this.bookingService.getPayment(orderNumber);
  // }

  // @Post('orders/:orderNumber/payment')
  // async processPayment(@Req() req: any, @Param('orderNumber', ParseIntPipe) orderNumber: number, @Body() dto: ProcessPaymentDto) {
  //   const userId = req.user?.sub ?? 1;
  //   return this.bookingService.processPayment(orderNumber, userId, dto.paymentMethod);
  // }

}