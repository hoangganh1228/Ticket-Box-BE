import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { BaseService } from 'src/common/base/base.service';
import { Events } from 'src/database/entities/Events';
import { EventRepository } from './events.repo';

@Injectable()
export class EventsService extends BaseService<Events> {
  constructor(private readonly eventRepository: EventRepository) {
    super(eventRepository);
  }

  async getEvents() {
    return this.eventRepository.getEvents();
  }

  async getEventsByWeekOrByMonth(
    at: string,
    from: string,
    to: string,
  ): Promise<any> {
    if (!at || !from || !to) {
      throw new HttpException(
        'Missing required query parameters',
        HttpStatus.BAD_REQUEST,
      );
    }

    const fromDate = new Date(from);
    const toDate = new Date(to);

    return this.eventRepository.getEventsByWeekOrByMonth(fromDate, toDate);
  }

  async getEventsBanner(): Promise<any> {
    return this.eventRepository.getEventsBanner();
  }

  async searchEvents(q: string, page: number, limit: number): Promise<any> {
    if (!q || q.trim() === '') {
      throw new HttpException(
        'Search keyword is required',
        HttpStatus.BAD_REQUEST,
      );
    }

    const skip = (page - 1) * limit;

    return this.eventRepository.searchEvents(q, page, limit, skip);
  }
}
