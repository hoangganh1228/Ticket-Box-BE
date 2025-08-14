import { Injectable } from '@nestjs/common';
import { Tickets } from 'src/database/entities/Tickets';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { UpdateTicketDto } from './dto/update-ticket.dto';
import { generateUniqueSlug } from 'src/common/utils';
import { TicketsRepository } from './tickets.repository';
import { Not } from 'typeorm';

@Injectable()
export class TicketsService {
  constructor(private readonly ticketsRepo: TicketsRepository) {}

  async create(dto: CreateTicketDto): Promise<Tickets> {
    const slug = await generateUniqueSlug(
      dto.name,
      async (slug) => {
        // Check if slug exists in tickets table
        const ticket = await this.ticketsRepo.findBySlug(slug);
        return !!ticket;
      },
      { lower: true, strict: true }
    );

    return this.ticketsRepo.create({
      ...dto,
      slug,
    });
  }

  async update(id: number, dto: UpdateTicketDto): Promise<Tickets> {
    return this.ticketsRepo.update(id, dto);
  }

  async findAll(): Promise<Tickets[]> {
    return this.ticketsRepo.findAll();
  }

  async findOne(id: number): Promise<Tickets | null> {
    return this.ticketsRepo.findOne({ where: { id } });
  }

  async findBySlug(slug: string): Promise<Tickets | null> {
    return this.ticketsRepo.findBySlug(slug);
  }

  async findByShowId(showId: number): Promise<Tickets[]> {
    return this.ticketsRepo.findByShowId(showId);
  }

  async findByName(name: string): Promise<Tickets | null> {
    return this.ticketsRepo.findByName(name);
  }

  async findFreeTickets(): Promise<Tickets[]> {
    return this.ticketsRepo.findFreeTickets();
  }

  async findPaidTickets(): Promise<Tickets[]> {
    return this.ticketsRepo.findPaidTickets();
  }

  async delete(id: number): Promise<void> {
    await this.ticketsRepo.delete(id);
  }
}
