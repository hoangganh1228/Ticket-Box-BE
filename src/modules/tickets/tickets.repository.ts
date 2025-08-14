import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { BaseRepository } from 'src/common/base/base.repository';
import { Tickets } from 'src/database/entities/Tickets';
import { DataSource, Repository } from 'typeorm';

@Injectable()
export class TicketsRepository extends BaseRepository<Tickets> {
  constructor(@InjectRepository(Tickets) repo: Repository<Tickets>) {
    super(repo);
  }

  async findBySlug(slug: string): Promise<Tickets | null> {
    return this.findOne({ where: { slug } });
  }

  async findByShowId(showId: number): Promise<Tickets[]> {
    return this.findAll({ where: { show_id: showId } });
  }

  async findByName(name: string): Promise<Tickets | null> {
    return this.findOne({ where: { name } });
  }

  async findFreeTickets(): Promise<Tickets[]> {
    return this.findAll({ where: { is_free: true } });
  }

  async findPaidTickets(): Promise<Tickets[]> {
    return this.findAll({ where: { is_free: false } });
  }
}
