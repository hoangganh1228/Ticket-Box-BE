import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { BaseService } from 'src/common/base/base.service';
import { Events } from 'src/database/entities/Events';
import { EventRepository } from './events.repo';
import axios from 'axios';

@Injectable()
export class EventsService extends BaseService<Events> {
  constructor(private readonly eventRepository: EventRepository) {
    super(eventRepository);
  }

  private async getLocationFromIp(
    ip: string,
  ): Promise<{ city?: string; regionName?: string; country?: string } | null> {
    try {
      const res = await axios.get(
        `http://ip-api.com/json/${ip}?fields=city,regionName,country`,
      );
      return res.data; // { city: 'Hanoi', regionName: 'Hà Nội', country: 'Vietnam' }
    } catch (err: any) {
      console.error('Error fetching location from IP:', err?.message);
      return null;
    }
  }

  async getEvents(fakeIp: string): Promise<any> {
    const location = await this.getLocationFromIp(fakeIp);
    const regionName = location?.regionName ?? '';
    return this.eventRepository.getEvents(regionName);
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

  async getEventDetail(id: number): Promise<any> {
    return this.eventRepository.getEventDetail(id);
  }

  async getEventSuggestions(id: number): Promise<any> {
    return await this.eventRepository.getEventSuggestions(id);
  }
}
