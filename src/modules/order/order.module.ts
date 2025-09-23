import { Module } from '@nestjs/common';
import { OrderService } from './order.service';
import { OrderController } from './order.controller';
import { OrderRepository } from './order.repo';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Orders } from 'src/database/entities/Orders';
import { PaymentMethodModule } from '../payment-method/payment-method.module';
import { PaymentTransactionModule } from '../payment-transaction/payment-transaction.module';
import { AuthModule } from '../auth/auth.module';
import { JwtService } from '@nestjs/jwt';

@Module({
  imports : [TypeOrmModule.forFeature([Orders]),
  PaymentMethodModule,
  PaymentTransactionModule,
  AuthModule
  ],
  controllers: [OrderController],
  providers: [OrderService, OrderRepository, JwtService],
  exports : [OrderService, OrderRepository]
})
export class OrderModule {}
