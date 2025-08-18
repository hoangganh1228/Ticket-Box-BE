import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { BaseRepository } from 'src/common/base/base.repository';
import { Events } from 'src/database/entities/Events';
import { ILike, Repository } from 'typeorm';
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
          imageUrl: event.thumbnail,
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
          imageUrl: event.thumbnail,
          deeplink: event.settings[0]?.link || null,
        };
      }),
    };

    return formattedTreddingEvents;
  }

  async getEvents() {
    const specialEvents = await this.getEventSpecial();
    const trenddingEvents = await this.getEventTrendding();
    const categoryEvents = await this.categoryRepo.getEventsByCategoryIds([
      1, 2, 4,
    ]);

    return {
      result: {
        specialEvents,
        trenddingEvents,
        bigCates: categoryEvents,
      },
      message: 'Thành Công',
      status: 1,
      traceId: '',
    };
  }

  async getEventsByWeekOrByMonth(fromDate: Date, toDate: Date): Promise<any> {
    const events = await this.eventRepo
      .createQueryBuilder('event')
      .innerJoinAndSelect('event.category', 'category')
      .innerJoinAndSelect('event.settings', 'setting')
      .innerJoinAndSelect(
        'event.shows',
        'show',
        `show.time_start = (
        SELECT s.time_start
        FROM shows s
        WHERE s.event_id = event.id
          AND s.time_start BETWEEN :from AND :to
        ORDER BY s.time_start ASC
        LIMIT 1
      )`,
        { from: fromDate, to: toDate },
      )
      .innerJoinAndSelect(
        'show.tickets',
        'ticket',
        `ticket.id = (
        SELECT t.id
        FROM tickets t
        WHERE t.show_id = show.id
        ORDER BY t.price ASC
        LIMIT 1
      )`,
      )
      .getMany();

    return events.map((event) => ({
      id: event.id,
      name: event.name,
      slug: event.slug,
      imageUrl: event.thumbnail,
      orgLogoUrl: event.org_thumbnail,
      day: event.shows[0]?.time_start ?? null,
      price: event.shows[0]?.tickets[0]?.price ?? null,
      isFree: event.shows[0]?.tickets[0]?.is_free ?? false,
      originalId: event.id,
      deeplink: event.settings[0]?.link,
      category: event.category?.name ?? null,
    }));
  }

  //
  async getEventsBanner() {
    // const events = await this.eventRepo.find({
    //   where: {
    //     videoUrl: Not(IsNull()), // chỉ lấy event có videoUrl khác null
    //   },
    //   relations: ['shows', 'shows.tickets'],
    //   order: {
    //     created_at: 'DESC',
    //   },
    // });

    // const heroBanner = events.map((event) => {
    //   const firstShow = event.shows?.[0];

    //   const tickets = firstShow?.tickets ?? [];
    //   const minTicket =
    //     tickets.length > 0
    //       ? tickets.reduce(
    //         (prev, curr) =>
    //           Number(curr.price) < Number(prev.price) ? curr : prev,
    //         tickets[0],
    //       )
    //       : null;

    //   return {
    //     imageUrl: event.thumbnail || '',
    //     videoUrl: event.videoUrl || '',
    //     eventId: event.id,
    //     typeEvent: '',
    //     price: minTicket ? Number(minTicket.price) : 0,
    //     showingTime: firstShow?.time_start || null,
    //     startTime: event.start_time || null,
    //     endTime: event.end_time || null,
    //     deeplink: `https://ticketbox.vn/${event.slug}-${event.id}?utm_medium=hero-banner&utm_source=tkb-homepage`,
    //     titleImageUrl: '',
    //     isFree: minTicket?.is_free || false,
    //     originalId: event.id,
    //     isNewBookingFlow: true,
    //   };
    // });

    // return {
    //   status: 1,
    //   message: 'Thành công',
    //   data: {
    //     result: {
    //       heroBanner,
    //     },
    //   },
    //   code: 0,
    //   traceId: '',
    // };

    return true;
  }

  async searchEvents(q, page, limit, skip) {
    const [results, total] = await this.eventRepo.findAndCount({
      where: [{ name: ILike(`%${q}%`) }],
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      skip,
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      take: limit,
    });

    return {
      results,
      pagination: {
        total,
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
        page,
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
