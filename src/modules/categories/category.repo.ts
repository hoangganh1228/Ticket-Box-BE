import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { BaseRepository } from 'src/common/base/base.repository';
import { CategoryResponse } from 'src/common/interface/category-event-res.interface';
import { Categories } from 'src/database/entities/Categories';
import { Repository } from 'typeorm';

@Injectable()
export class CategoryRepository extends BaseRepository<Categories> {
  constructor(
    @InjectRepository(Categories)
    private readonly categoryRepo: Repository<Categories>,
  ) {
    super(categoryRepo);
  }

  async getEventsByCategoryIds(
    categoryIds: number[],
  ): Promise<CategoryResponse[]> {
    const categories = await this.categoryRepo
      .createQueryBuilder('category')
      .innerJoinAndSelect('category.events', 'event')
      .innerJoinAndSelect('event.settings', 'setting')
      .innerJoinAndSelect(
        'event.shows',
        'show',
        `show.time_start = (
        SELECT s.time_start
        FROM shows s
        WHERE s.event_id = event.id
          AND s.time_start > NOW()
        ORDER BY s.time_start ASC
        LIMIT 1
    )`,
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
      .where('category.id IN (:...ids)', { ids: categoryIds })
      .getMany();

    return categories.map((category) => ({
      cateId: category.id,
      code: category.name,
      title: {
        en: category.name,
        vi: category.name,
      },
      events: category.events.map((event) => ({
        id: event.id,
        name: event.name,
        imageUrl: event.thumbnail,
        orgLogoUrl: event.org_thumbnail,
        day: event.shows[0]?.time_start?.toISOString() ?? null,
        price: event.shows[0]?.tickets[0]?.price ?? null,
        deeplink: event.settings[0]?.link,
        isFree: (event.shows[0]?.tickets[0]?.price ?? 0) === 0,
      })),
    }));
  }

  async getCategories(): Promise<Categories[]> {
    return this.categoryRepo.find({});
  }
}
