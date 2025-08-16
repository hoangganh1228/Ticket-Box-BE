import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Shows } from 'src/database/entities/Shows';
import { UpdateShowDto } from './dto/update-show.dto';
import { TicketsService } from '../tickets/tickets.service';
import { ShowsRepository } from './shows.repository';
import { Tickets } from 'src/database/entities/Tickets';
import { CreateShowWithTicketsDto } from './dto/create-show.dto';
import { validateShowTimes, validateTicketTimes } from 'src/common/utils/time.util';

@Injectable()
export class ShowsService {
  constructor(
    private readonly showsRepository: ShowsRepository,
    private readonly ticketsService: TicketsService, // Sửa tên biến
    private readonly dataSource: DataSource
  ) {}

  async create(eventId: number, showsDto: CreateShowWithTicketsDto[]): Promise<Shows[] | null> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const createdShows: Shows[] = [];
      for (const showDto of showsDto) {
        validateShowTimes(showDto.start_time, showDto.end_time);

        const show = {
          event_id: eventId,
          time_start: showDto.start_time,
          time_end: showDto.end_time,
        };
        
        const savedShow = await queryRunner.manager.save(Shows, show);

        for (const ticketDto of showDto.ticketTypes) {
          validateTicketTimes(showDto.start_time, showDto.end_time, ticketDto.start_time, ticketDto.end_time);
          const timestamp = Date.now();
          const slug = `${ticketDto.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${timestamp}`;

          const createTicketDto = {
            name: ticketDto.name,
            price: ticketDto.price,
            total_ticket: ticketDto.total_ticket,
            min_ticket: ticketDto.min_ticket || 1,
            max_ticket: ticketDto.max_ticket || 10,
            description: ticketDto.description,
            thumbnail: ticketDto.thumbnail,
            is_free: ticketDto.is_free || false,
            show_id: savedShow.id,
            slug,
          };

          await queryRunner.manager.save(Tickets, createTicketDto);
        }

        createdShows.push(savedShow);
      }

      // 3. Commit transaction
      await queryRunner.commitTransaction();

      // 4. Return all created shows with their tickets
      const showsWithTickets = await Promise.all(
        createdShows.map(async (show) => {
          const showWithTickets = await this.findOneWithTickets(show.id);
          if (!showWithTickets) {
            throw new Error(`Failed to fetch show with ID ${show.id} after creation`);
          }
          return showWithTickets;
        })
      );
  
      return showsWithTickets;
  
    } catch (error) {
      // Rollback if any error occurs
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

  async update(eventId: number, updateShowDto: UpdateShowDto[]): Promise<Shows[] | null> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
  
    try {
      const updatedShows: Shows[] = [];
  
      for (const showDto of updateShowDto) {
        if (!showDto.id) {
          throw new Error('Show ID is required for update');
        }
        const showUpdateData = {
          time_start: showDto.start_time,
          time_end: showDto.end_time,
        };
        
        await queryRunner.manager.update(Shows, showDto.id, showUpdateData);
  
        // 2. Update tickets
        if (showDto.ticketTypes) {
          for (const ticketDto of showDto.ticketTypes) {
            if (ticketDto.id) {
              const { id: ticketId, ...ticketUpdateData } = ticketDto;
              await queryRunner.manager.update(Tickets, ticketId, ticketUpdateData);
            }
          }
        }
  
        // Lấy show đã update để trả về
        const updatedShow = await this.findOneWithTickets(showDto.id);
        if (updatedShow) {
          updatedShows.push(updatedShow);
        }
      }
  
      await queryRunner.commitTransaction();
  
      return updatedShows;
  
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async delete(eventId: number, showId: number): Promise<void> {
    const show = await this.findOne(showId);
    if (!show) {
      throw new NotFoundException(`Show with ID ${showId} not found for event ${eventId}`);
    }
    await this.showsRepository.delete(showId);
  }
}

