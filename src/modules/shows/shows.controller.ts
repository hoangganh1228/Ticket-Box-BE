import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  ParseIntPipe,
} from '@nestjs/common';
import { ShowsService } from './shows.service';
import { UpdateShowDto } from './dto/update-show.dto';
import { CreateShowWithTicketsDto } from './dto/create-show.dto';

@Controller('events')
export class ShowsController {
  constructor(private readonly showsService: ShowsService) {}

  @Post(':eventId/showings')
  create(
    @Param('eventId', ParseIntPipe) eventId: number,
    @Body() createShowDto: CreateShowWithTicketsDto[],
  ) {
    return this.showsService.create(eventId, createShowDto);
  }

  @Get(':eventId/showings')
  findAll(@Param('eventId', ParseIntPipe) eventId: number) {
    return this.showsService.findAllByEvent(eventId);
  }

  // @Get(':eventId/showings/:id')
  // findOne(
  //   @Param('eventId', ParseIntPipe) eventId: number,
  //   @Param('id', ParseIntPipe) id: number,
  // ) {
  //   return this.showsService.findOne(id);
  // }

  @Patch(':eventId/showings')
  update(
    @Param('eventId', ParseIntPipe) eventId: number,
    @Body() updateShowDto: UpdateShowDto[],
  ) {
    return this.showsService.update(eventId, updateShowDto);
  }

  // @Delete(':eventId/showings/:id')
  // remove(
  //   @Param('eventId', ParseIntPipe) eventId: number,
  //   @Param('id', ParseIntPipe) id: number,
  // ) {
  //   return this.showsService.removeByEvent(eventId, id);
  // }
}
