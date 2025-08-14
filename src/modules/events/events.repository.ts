import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseRepository } from 'src/common/base/base.repository';
import { Events } from 'src/database/entities/Events';

@Injectable()
export class EventsRepository extends BaseRepository<Events> {
  constructor(@InjectRepository(Events) repo: Repository<Events>) {
    super(repo);
  }

  findBySlug(slug: string) {
    return this.repository.findOne({ where: { slug } });
  }
}

