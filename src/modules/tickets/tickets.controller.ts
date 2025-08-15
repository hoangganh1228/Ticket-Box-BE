import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
} from '@nestjs/common';
import { TicketsService } from './tickets.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { UpdateTicketDto } from './dto/update-ticket.dto';

@Controller('tickets')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Post()
  create(@Body() createTicketDto: CreateTicketDto) {
    return this.ticketsService.create(createTicketDto);
  }

  // @Get()
  // findAll() {
  //   return this.ticketsService.findAll();
  // }

  // @Get('free')
  // findFreeTickets() {
  //   return this.ticketsService.findFreeTickets();
  // }

  // @Get('paid')
  // findPaidTickets() {
  //   return this.ticketsService.findPaidTickets();
  // }

  // @Get('show/:showId')
  // findByShowId(@Param('showId') showId: string) {
  //   return this.ticketsService.findByShowId(+showId);
  // }

  // @Get(':id')
  // findOne(@Param('id') id: string) {
  //   return this.ticketsService.findOne(+id);
  // }

  // @Get('slug/:slug')
  // findBySlug(@Param('slug') slug: string) {
  //   return this.ticketsService.findBySlug(slug);
  // }

  // @Patch(':id')
  // update(@Param('id') id: string, @Body() updateTicketDto: UpdateTicketDto) {
  //   return this.ticketsService.update(+id, updateTicketDto);
  // }

  // @Delete(':id')
  // remove(@Param('id') id: string) {
  //   return this.ticketsService.delete(+id);
  // }
}
