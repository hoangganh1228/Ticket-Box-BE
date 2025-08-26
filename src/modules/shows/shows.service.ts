import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Shows } from 'src/database/entities/Shows';
import { ShowsRepository } from './shows.repository';
import { Tickets } from 'src/database/entities/Tickets';
import { CreateShowWithTicketsDto } from './dto/create-show.dto';
import { validateShowTimes, validateTicketTimes } from 'src/common/utils/validateTime.util';

@Injectable()
export class ShowsService {
  constructor(
    private readonly showsRepository: ShowsRepository,
    private readonly dataSource: DataSource
  ) {}
  async create(eventId: number, showDtos: CreateShowWithTicketsDto[]) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const createdShows = await this.processShowsAndTickets(queryRunner, eventId, showDtos);
      await queryRunner.commitTransaction();
      
      const showsWithTickets = await this.getShowsWithTickets(createdShows);
      return showsWithTickets.filter(Boolean);
      
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async findAllByEvent(eventId: number): Promise<Shows[]> {
    return this.showsRepository.findAllByEvent(eventId);
  }

  async findOne(showId: number): Promise<Shows | null> {
    return this.showsRepository.findById(showId)
  }

  async findOneWithTickets(id: number): Promise<Shows | null> {
    return this.showsRepository.findOne({
      where: { id },
      relations: ['tickets'],
    });
  }

  async delete(eventId: number, showId: number): Promise<void> {
    const show = await this.findOne(showId);
    if (!show) {
      throw new NotFoundException(`Show with ID ${showId} not found for event ${eventId}`);
    }
    await this.showsRepository.delete(showId);
  }

  private async processShowsAndTickets(
    queryRunner: any, 
    eventId: number, 
    showDtos: CreateShowWithTicketsDto[]
  ): Promise<Shows[]> {
    const createdShows: Shows[] = [];

    for (const showDto of showDtos) {
      validateShowTimes(showDto.start_time!, showDto.end_time!);
      
      const savedShow = await this.saveOrUpdateShow(queryRunner, eventId, showDto);
      await this.processTicketsForShow(queryRunner, savedShow, showDto);
      
      createdShows.push(savedShow);
    }

    return createdShows;
  }

  private async saveOrUpdateShow(
    queryRunner: any, 
    eventId: number, 
    showDto: CreateShowWithTicketsDto
  ): Promise<Shows> {
    if (showDto.id) {
      await queryRunner.manager.update(Shows, showDto.id, {
        time_start: showDto.start_time,
        time_end: showDto.end_time,
      });
      return await queryRunner.manager.findOneOrFail(Shows, { where: { id: showDto.id } });
    } else {
      return await queryRunner.manager.save(Shows, {
        event_id: eventId,
        time_start: showDto.start_time,
        time_end: showDto.end_time,
      });
    }
  }

  private async processTicketsForShow(
    queryRunner: any, 
    savedShow: Shows, 
    showDto: CreateShowWithTicketsDto
  ): Promise<void> {
    if (!showDto.ticketTypes?.length) return;

    for (const ticketDto of showDto.ticketTypes) {
      validateTicketTimes(
        showDto.start_time!, 
        showDto.end_time!, 
        ticketDto.start_time!, 
        ticketDto.end_time!
      );

      await this.saveOrUpdateTicket(queryRunner, savedShow.id, ticketDto);
    }
  }

  private async saveOrUpdateTicket(
    queryRunner: any, 
    showId: number, 
    ticketDto: any
  ): Promise<void> {
    if (ticketDto.id) {
      const { id: ticketId, ...ticketUpdateData } = ticketDto;
      await queryRunner.manager.update(Tickets, ticketId, ticketUpdateData);
    } else {
      const slug = this.generateTicketSlug(ticketDto.name);
      await queryRunner.manager.save(Tickets, {
        ...ticketDto,
        slug,
        show_id: showId,
      });
    }
  }

  private generateTicketSlug(name: string): string {
    const timestamp = Date.now();
    return `${name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${timestamp}`;
  }

  private async getShowsWithTickets(shows: Shows[]): Promise<any[]> {
    return await Promise.all(
      shows.map(show => this.findOneWithTickets(show.id))
    );
  }
}

