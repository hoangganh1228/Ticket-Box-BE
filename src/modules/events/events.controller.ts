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
import { FileUploadService } from 'src/common/services/file-upload.service';

@Controller('events')
export class EventsController {
  constructor(
    private readonly eventsService: EventsService,
    private readonly fileUploadService: FileUploadService,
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
    const uploadedFiles = await this.fileUploadService.uploadEventFiles(files);
    
    Object.assign(createEventDto, uploadedFiles);
    return this.eventsService.createWithOwner(1, createEventDto);
  }
  

  @Patch(':id')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'thumbnail', maxCount: 1 },
      { name: 'banner', maxCount: 1 },
      { name: 'org_thumbnail', maxCount: 1 },
    ]),
  )
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateEventDto: UpdateEventDto,
    @UploadedFiles() files?: {
      thumbnail?: Express.Multer.File[];
      banner?: Express.Multer.File[];
      org_thumbnail?: Express.Multer.File[];
    },
  ) {
    const uploadedFiles = files
    ? await this.fileUploadService.uploadEventFiles(files)
    : {};
    Object.assign(updateEventDto, uploadedFiles);
    return this.eventsService.update(id, updateEventDto);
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


  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.eventsService.delete(id);
  }

  @Put('/:eventId/settings')
  createSetting(
    @Param('eventId', ParseIntPipe) eventId: number,
    @Body() createSettingDto: CreateSettingDto
  ) {
    return this.eventsService.createSetting(eventId, createSettingDto)
  }

  @Get(':eventId/settings')
  getSettings(@Param('eventId', ParseIntPipe) eventId: number) {
    return this.eventsService.getSettings(eventId);
  }

  @Put(':eventId/payment-info') 
  createPaymentInfo(
    @Param('eventId', ParseIntPipe) eventId: number,
    @Body() createPaymentDto: CreatePaymentEventDto
  ) {
    return this.eventsService.createPaymentInfo(eventId, createPaymentDto)
  }

  @Get(':eventId/payment-info')
  getPaymentInfo(@Param('eventId', ParseIntPipe) eventId: number) {
    return this.eventsService.getPaymentInfo(eventId);
  }
}
