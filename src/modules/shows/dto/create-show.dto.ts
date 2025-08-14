import { IsNumber, IsDateString, IsOptional } from 'class-validator';

export class CreateShowDto {
  @IsNumber()
  event_id: number;

  @IsDateString()
  time_start: string;

  @IsOptional()
  @IsDateString()
  time_end?: string;
}
