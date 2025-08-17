import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { BaseService } from 'src/common/base/base.service';
import { Events } from 'src/database/entities/Events';
import { EventsRepository } from './repositories/events.repository';
import { generateUniqueSlug } from 'src/common/utils/slug.util';
import { SettingsRepository } from './repositories/settings.repository';
import { CreateSettingDto } from './dto/create-setting.dto';
import { CreatePaymentEventDto } from './dto/create-payment.dto';
import { PaymentEventRepository } from './repositories/payment-event.repository';

@Injectable()
export class EventsService extends BaseService<Events> {
  constructor(
    private readonly eventsRepo: EventsRepository,
    private readonly settingRepo: SettingsRepository,
    private readonly paymentRepo: PaymentEventRepository
  ) {
    super(eventsRepo);
  }

  async createWithOwner(userId: number, dto: CreateEventDto) {
    // Generate unique slug using utility function
    const slug = await generateUniqueSlug(
      dto.name,
      async (slug) => {
        const event = await this.eventsRepo.findBySlug(slug);
        return !!event; // Convert to boolean
      },
      { lower: true, strict: true }
    );
    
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

  async deleteBySlug(slug: string) {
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

  async createSetting(eventId: number, dto: CreateSettingDto) {
    await this.eventsRepo.findById(eventId);
  
    const existingSetting = await this.settingRepo.findOne({ 
      where: { event_id: eventId } 
    });
  
    if (existingSetting) {
      await this.settingRepo.update(existingSetting.id, {
        ...dto,
        event_id: eventId,
        updated_at: new Date()
      });
      
      return this.settingRepo.findOne({ 
        where: { id: existingSetting.id } 
      });
    } else {
      return this.settingRepo.create({ 
        ...dto, 
        event_id: eventId 
      });
    }
  }

  async createPaymentInfo(eventId: number, dto: CreatePaymentEventDto) {
    await this.eventsRepo.findById(eventId);
  
    const existingPayment = await this.paymentRepo.findOne({ 
      where: { event_id: eventId } 
    });
  
    if (existingPayment) {
      await this.paymentRepo.update(existingPayment.id, {
        ...dto,
        event_id: eventId,
        updated_at: new Date()
      });
      
      return this.paymentRepo.findOne({ 
        where: { id: existingPayment.id } 
      });
    } else {
      return this.paymentRepo.create({ 
        ...dto, 
        event_id: eventId 
      });
    }
  }
}
