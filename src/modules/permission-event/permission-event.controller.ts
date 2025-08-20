import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  Put,
} from '@nestjs/common';
import { PermissionEventService } from './permission-event.service';
import { CreatePermissionEventDto } from './dto/create-permission-event.dto';
import { UpdatePermissionEventDto } from './dto/update-permission-event.dto';

@Controller('/events/permissions')
export class PermissionEventController {
  constructor(
    private readonly permissionEventService: PermissionEventService,
  ) {}

  @Post()
  create(@Body() createEventRoleDto: CreatePermissionEventDto) {
    return this.permissionEventService.create(createEventRoleDto);
  }
  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() updateEventRoleDto: UpdatePermissionEventDto,
  ) {
    return this.permissionEventService.update(+id, updateEventRoleDto);
  }
  @Get()
  findAll() {
    return this.permissionEventService.findAllEventRole();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.permissionEventService.detail(+id);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.permissionEventService.remove(+id);
  }
}
