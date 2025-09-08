import { IsString, IsIn, IsEnum, IsNumber } from 'class-validator';
import { PAYMENT_METHOD } from 'src/common/enums/payment.enum';

export class ProcessPaymentDto {
  @IsString()
  @IsIn(['vietcombank', 'bidv', 'viettinbank', 'agribank', 'techcombank'])
  provider: string;

  @IsString()
  @IsEnum(PAYMENT_METHOD)
  method: string;

  @IsString()
  currency: string;
}
