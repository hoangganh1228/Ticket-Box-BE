import { IsString, IsIn } from 'class-validator';

export class ProcessPaymentDto {
  @IsString()
  @IsIn(['vietcombank', 'bidv', 'viettinbank', 'agribank', 'techcombank'])
  paymentMethod: string;
}
