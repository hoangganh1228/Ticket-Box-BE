import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Req, ParseIntPipe, Put } from '@nestjs/common';
import { EventsService } from './events.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { JwtAccessGuard } from '../auth/guards/jwt-access.guard';
import { CreateSettingDto } from './dto/create-setting.dto';
import { CreatePaymentEventDto } from './dto/create-payment.dto';

@Controller('events')
export class EventsController {
  constructor(
    private readonly eventsService: EventsService,
  ) {}

  @UseGuards(JwtAccessGuard)
  @Post()
  create(@Req() req: any, @Body() createEventDto: CreateEventDto) {
    return this.eventsService.createWithOwner(req.user.sub, createEventDto);
  }

  @Get()
  findAll() {
    return this.eventsService.findAll();
  }

  @Get(':slug')
  findOne(@Param('slug') slug: string) {
    return this.eventsService.findOne(slug);
  }

  @Patch(':slug')
  update(
    @Param('slug') slug: string,
    @Body() updateEventDto: UpdateEventDto
  ) {
    return this.eventsService.updateBySlug(slug, updateEventDto);
  }

  @Delete(':slug')
  remove(@Param('slug') slug: string) {
    return this.eventsService.deleteBySlug(slug);
  }

  @Put('/:eventId/settings')
  createSetting(
    @Param('eventId', ParseIntPipe) eventId: number,
    @Body() createSettingDto: CreateSettingDto
  ) {
    this.eventsService.createSetting(eventId, createSettingDto)
  }

  @Put(':eventId/payment-info') 
  createPaymentInfo(
    @Param('eventId', ParseIntPipe) eventId: number,
    @Body() createPaymentDto: CreatePaymentEventDto
  ) {
    this.eventsService.createPaymentInfo(eventId, createPaymentDto)
  }
}
