import { IsNotEmpty, IsOptional } from 'class-validator';

export class CreateEventMembershipDto {
  @IsNotEmpty()
  user_id: number;
  @IsNotEmpty()
  event_role_id: number;
  @IsOptional()
  joined_at: Date;
}
