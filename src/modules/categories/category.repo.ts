import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { BaseRepository } from 'src/common/base/base.repository';
import { Categories } from 'src/database/entities/Categories';
import { Shows } from 'src/database/entities/Shows';
import { Tickets } from 'src/database/entities/Tickets';
import { In, Repository } from 'typeorm';

@Injectable()
export class CategoryRepository extends BaseRepository<Categories> {
  constructor(
    @InjectRepository(Categories)
    private readonly categoryRepo: Repository<Categories>,
  ) {
    super(categoryRepo);
  }

  async getEventsByCategoryIds(categoryIds: number[]) {
    const categories = await this.categoryRepo.find({
      where: { id: In(categoryIds) },
      relations: ['events', 'events.shows', 'events.shows.tickets'],
    });

    return categories.map((category) => ({
      cateId: category.id,
      code: category.slug,
      title: {
        en: category.name,
        vi: category.name,
      },
      events: category.events.map((event) => {
        // Lấy tất cả tickets của event kèm show tương ứng
        const ticketsWithShow = event.shows.flatMap((show) =>
          show.tickets.map((ticket) => ({ ticket, show })),
        );

        // Tìm ticket có giá nhỏ nhất
        const minTicketWithShow = ticketsWithShow.reduce<{
          ticket: Tickets;
          show: Shows;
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
          imageUrl: event.thumbnail,
          orgLogoUrl: event.org_thumbnail,
          day: minTicketWithShow?.show.time_start || null,
          price: minTicketWithShow
            ? Number(minTicketWithShow.ticket.price)
            : null,
          deeplink: `https://ticketbox.vn/${event.slug}-${event.id}?utm_medium=cate-${category.slug}&utm_source=tkb-homepage`,
          isFree: minTicketWithShow?.ticket.is_free || false,
          originalId: event.id,
        };
      }),
    }));
  }

  async getCategories(): Promise<Categories[]> {
    return this.categoryRepo.find({});
  }
}
