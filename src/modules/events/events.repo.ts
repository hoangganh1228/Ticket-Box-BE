import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { BaseRepository } from 'src/common/base/base.repository';
import { Events } from 'src/database/entities/Events';
import { Between, ILike, IsNull, Not, Repository } from 'typeorm';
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

  async getEventsByWeekOrByMonth(fromDate, toDate) {
    const events = await this.eventRepo.find({
      where: [
        { start_time: Between(fromDate, toDate) },
        { end_time: Between(fromDate, toDate) },
      ],
      relations: ['shows', 'shows.tickets', 'category'],
    });

    return events.map((event) => {
      const ticketsWithShow = event.shows.flatMap((show) =>
        show.tickets.map((ticket) => ({ ticket, show })),
      );

      const minTicketWithShow = ticketsWithShow.reduce<{
        ticket: any;
        show: any;
      } | null>(
        (min, cur) =>
          !min || Number(cur.ticket.price) < Number(min.ticket.price)
            ? cur
            : min,
        null,
      );

      return {
        id: event.id,
        name: event.name,
        slug: event.slug,
        imageUrl: event.thumbnail,
        orgLogoUrl: event.org_thumbnail,
        day: minTicketWithShow?.show.time_start || null,
        price: minTicketWithShow
          ? Number(minTicketWithShow.ticket.price)
          : null,
        isFree: minTicketWithShow?.ticket.is_free || false,
        originalId: event.id,
        deeplink: `https://ticketbox.vn/${event.slug}-${event.id}?utm_medium=cate-${event.category?.slug}&utm_source=tkb-homepage`,
        category: event.category?.name,
      };
    });
  }

  //
  async getEventsBanner() {
    const events = await this.eventRepo.find({
      where: {
        videoUrl: Not(IsNull()), // chỉ lấy event có videoUrl khác null
      },
      relations: ['shows', 'shows.tickets'],
      order: {
        created_at: 'DESC',
      },
    });

    const heroBanner = events.map((event) => {
      const firstShow = event.shows?.[0];

      const tickets = firstShow?.tickets ?? [];
      const minTicket =
        tickets.length > 0
          ? tickets.reduce(
              (prev, curr) =>
                Number(curr.price) < Number(prev.price) ? curr : prev,
              tickets[0],
            )
          : null;

      return {
        imageUrl: event.thumbnail || '',
        videoUrl: event.videoUrl || '',
        eventId: event.id,
        typeEvent: '',
        price: minTicket ? Number(minTicket.price) : 0,
        showingTime: firstShow?.time_start || null,
        startTime: event.start_time || null,
        endTime: event.end_time || null,
        deeplink: `https://ticketbox.vn/${event.slug}-${event.id}?utm_medium=hero-banner&utm_source=tkb-homepage`,
        titleImageUrl: '',
        isFree: minTicket?.is_free || false,
        originalId: event.id,
        isNewBookingFlow: true,
      };
    });

    return {
      status: 1,
      message: 'Thành công',
      data: {
        result: {
          heroBanner,
        },
      },
      code: 0,
      traceId: '',
    };
  }

  async searchEvents(q, page, limit, skip) {
    const [results, total] = await this.eventRepo.findAndCount({
      where: [{ name: ILike(`%${q}%`) }],
      skip,
      take: limit,
    });

    return {
      results,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
