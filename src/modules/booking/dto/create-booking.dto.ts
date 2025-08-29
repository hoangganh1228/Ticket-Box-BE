import { Type } from "class-transformer";
import { IsArray, IsEmail, IsNumber, IsOptional, IsString, ValidateNested } from "class-validator";

export class BookingItemDto {
  @IsNumber()
  ticketId: number;

  @IsNumber()
  showId: number;

  @IsNumber()
  quantity: number;
}

export class CreateBookingDto {
  @IsNumber()
  eventId: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BookingItemDto)
  items: BookingItemDto[];

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  note?: string;
}