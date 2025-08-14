
export class TicketResponseDto {
  id: number;

  name: string;

  price: number;

  total_ticket: number;

  min_ticket: number;

  max_ticket: number;

  show_id: number;

  description?: string;

  thumbnail?: string;

  slug?: string;

  is_free?: boolean;

  created_at: Date;

  updated_at: Date;
}
