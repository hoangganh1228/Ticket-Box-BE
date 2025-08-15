import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { BaseRepository } from 'src/common/base/base.repository';
import { Events } from 'src/database/entities/Events';
import { Repository } from 'typeorm';
import { CategoryRepository } from '../categories/category.repo';

@Injectable()
export class EventRepository extends BaseRepository<Events> {
  constructor(
    @InjectRepository(Events) private readonly eventRepo: Repository<Events>,
    private readonly categoryRepo: CategoryRepository,
  ) {
    super(eventRepo);
  }

  private async getEventSpecial() {
    const specialEvents = await this.eventRepo
      .createQueryBuilder('event')
      .leftJoin('event.settings', 'settings')
      .select(['event.id', 'event.thumbnail', 'settings.link'])
      .where('event.is_special = :special', { special: true })
      .orderBy('event.id', 'DESC')
      .getMany();

    const formattedSpecialEvents = {
      title: {
        en: 'Special events',
        vi: 'Sự kiện đặc biệt',
      },
      events: specialEvents.map((event) => {
        return {
          id: event.id,
          thumbnail: event.thumbnail,
          deeplink: event.settings[0]?.link || null,
        };
      }),
    };

    return formattedSpecialEvents;
  }

  private async getEventTrendding() {
    const trenddingEvents = await this.eventRepo
      .createQueryBuilder('event')
      .leftJoin('event.settings', 'settings')
      .select(['event.id', 'event.thumbnail', 'settings.link'])
      .where('event.is_trending = :trending', { trending: true })
      .orderBy('event.id', 'DESC')
      .getMany();

    const formattedTreddingEvents = {
      title: {
        en: 'Trending events',
        vi: 'Sự kiện xu hướng',
      },
      events: trenddingEvents.map((event) => {
        return {
          id: event.id,
          thumbnail: event.thumbnail,
          deeplink: event.settings[0]?.link || null,
        };
      }),
    };

    return formattedTreddingEvents;
  }

  // async getEventsByCategories() {
  //   const cateIds = [1, 2, 4];
    
  // }

  async getEvents() {
    const specialEvents = await this.getEventSpecial();
    const trenddingEvents = await this.getEventTrendding();

    return {
      result: {
        specialEvents,
        trenddingEvents,
      },
      message: 'Thành Công',
      status: 1,
      traceId: '',
    };
  }
}
