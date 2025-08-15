import { Injectable } from '@nestjs/common';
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
}
