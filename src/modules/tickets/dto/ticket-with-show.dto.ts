import { TicketResponseDto } from './ticket-response.dto';

export class ShowInfoDto {
  id: number;
  time_start: Date;
  time_end?: Date;
}

export class TicketWithShowDto extends TicketResponseDto {
  show: ShowInfoDto;
}
