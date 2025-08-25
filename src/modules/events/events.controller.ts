import { EventFileUploadService } from './../../common/services/uploads/event-file-upload.service';
import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Req, ParseIntPipe, Put, UseInterceptors, UploadedFiles } from '@nestjs/common';
import { EventsService } from './events.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { JwtAccessGuard } from '../auth/guards/jwt-access.guard';
import { CreateSettingDto } from './dto/create-setting.dto';
import { CreatePaymentEventDto } from './dto/create-payment.dto';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { CloudinaryService } from 'src/common/cloudinary/cloudinary.service';

@Controller('events')
export class EventsController {
  constructor(
    private readonly eventsService: EventsService,
    private readonly cloudinaryService: CloudinaryService,
    private readonly eventFileUploadService: EventFileUploadService,
  ) {}

  // @UseGuards(JwtAccessGuard)
  @Post()
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'thumbnail', maxCount: 1 },
      { name: 'banner', maxCount: 1 },
      { name: 'org_thumbnail', maxCount: 1 },
    ]),
  )
  async create(
    @Req() req: any, 
    @Body() createEventDto: CreateEventDto,
    @UploadedFiles() files: { 
      thumbnail: Express.Multer.File[], 
      banner: Express.Multer.File[],
      org_thumbnail: Express.Multer.File[] 
    },
  ) {
    // return this.eventsService.createWithOwner(req.user.sub, createEventDto);
    const uploadedUrls = await this.eventFileUploadService.uploadEventFiles(files);
    Object.assign(createEventDto, uploadedUrls);
    return this.eventsService.createWithOwner(1, createEventDto);
  }
  

  @Patch(':eventId/publish')
  publish(@Param('eventId', ParseIntPipe) eventId: number) {
    return this.eventsService.publish(eventId);
  }

  @Get()
  findAll() {
    return this.eventsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.eventsService.findOne(id);
  }

  @Patch(':eventId')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'thumbnail', maxCount: 1 },
      { name: 'banner', maxCount: 1 },
      { name: 'org_thumbnail', maxCount: 1 },
    ]),
  )
  async update(
    @Param('eventId', ParseIntPipe) eventId: number,
    @Body() updateEventDto: UpdateEventDto,
    @UploadedFiles() files: { 
      thumbnail: Express.Multer.File[], 
      banner: Express.Multer.File[],
      org_thumbnail: Express.Multer.File[] 
    },
  ) {
    const uploadedUrls = await this.eventFileUploadService.uploadEventFiles(files);
    
    Object.assign(updateEventDto, uploadedUrls);
    return this.eventsService.update(eventId, updateEventDto);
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
    return this.eventsService.createSetting(eventId, createSettingDto)
  }

  @Put(':eventId/payment-info') 
  createPaymentInfo(
    @Param('eventId', ParseIntPipe) eventId: number,
    @Body() createPaymentDto: CreatePaymentEventDto
  ) {
    return this.eventsService.createPaymentInfo(eventId, createPaymentDto)
  }
}
