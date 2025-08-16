// src/common/utils/time.util.ts
import { BadRequestException } from '@nestjs/common';

export function validateShowTimes(startTime: string, endTime?: string) {
  if (endTime && new Date(startTime) >= new Date(endTime)) {
    throw new BadRequestException(`Show start_time must be earlier than end_time`);
  }
}

export function validateTicketTimes(
  showStart: string,
  showEnd: string | null,
  ticketStart?: string,
  ticketEnd?: string
) {
  if (ticketStart && new Date(ticketStart) < new Date(showStart)) {
    throw new BadRequestException(`Ticket start_time cannot be before Show start_time`);
  }

  if (ticketEnd && showEnd && new Date(ticketEnd) > new Date(showEnd)) {
    throw new BadRequestException(`Ticket end_time cannot be after Show end_time`);
  }

  if (ticketStart && ticketEnd && new Date(ticketStart) >= new Date(ticketEnd)) {
    throw new BadRequestException(`Ticket start_time must be earlier than ticket end_time`);
  }
}
