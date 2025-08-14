import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { BaseService } from 'src/common/base/base.service';
import { Events } from 'src/database/entities/Events';
import { EventsRepository } from './events.repository';
import slugify from 'slugify';

@Injectable()
export class EventsService extends BaseService<Events> {
  constructor(private readonly eventsRepo: EventsRepository) {
    super(eventsRepo);
  }

  async createWithOwner(userId: number, dto: CreateEventDto) {
    // Generate slug if not provided
    let slug = dto.slug || slugify(dto.name, { lower: true, strict: true });
    
    let counter = 1;
    let originalSlug = slug;
    while (await this.eventsRepo.findBySlug(slug)) {
      slug = `${originalSlug}-${counter}`;
      counter++;
    }
    
    return this.create({
      ...dto,
      slug,
      created_by: userId,
    });
  }

  findAll() {
    return super.findAll();
  }

  findOne(slug: string) {
    return this.findBySlug(slug);
  }

  findBySlug(slug: string) {
    return this.eventsRepo.findBySlug(slug);
  }

  async updateBySlug(slug: string, updateEventDto: UpdateEventDto) {
    const event = await this.findBySlug(slug);
    if(!event) throw new NotFoundException(`Event with slug "${slug}" not found`);
    Object.assign(event, updateEventDto);
    return this.eventsRepo.update(event.id, updateEventDto as Partial<Events>); 
  }

  async removeBySlug(slug: string) {
    const event = await this.findBySlug(slug);
    if(!event) throw new NotFoundException(`Event with slug "${slug}" not found`);
    return this.eventsRepo.delete(event.id);
  }

  // Override base methods to use slugs
  async update(id: number, dto: Partial<Events>) {
    return super.update(id, dto);
  }

  async remove(id: number) {
    return super.delete(id);
  }
}
