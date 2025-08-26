import { Controller, Get, Param, Query } from '@nestjs/common';
import { EventsService } from './events.service';

@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  //danh sách event theo danh mục
  @Get('discovery/categories')
  getEvents() {
    const fakeIp = '113.22.17.0';
    return this.eventsService.getEvents(fakeIp);
  }

  //event theo tháng , tuần
  @Get('recommended-events')
  getEventsByWeekOrByMonth(
    @Query('at') at: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    return this.eventsService.getEventsByWeekOrByMonth(at, from, to);
  }

  //banner
  @Get('discovery/banners')
  getEventsBanner() {
    return this.eventsService.getEventsBanner();
  }

  @Get('search')
  searchEvents(
    @Query('q') q: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.eventsService.searchEvents(q, Number(page), Number(limit));
  }

  @Get(':id')
  getEventDetail(@Param('id') id: string) {
    return this.eventsService.getEventDetail(+id);
  }

  @Get('event-suggestions/:id')
  getEventSuggestions(@Param('id') id: string) {
    return this.eventsService.getEventSuggestions(+id);
  }
}
