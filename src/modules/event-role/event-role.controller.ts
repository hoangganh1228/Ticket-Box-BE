import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  Put,
  UseGuards,
} from '@nestjs/common';
import { EventRoleService } from './event-role.service';
import { CreateEventRoleDto } from './dto/create-event-role.dto';
import { UpdateEventRoleDto } from './dto/update-event-role.dto';
import { JwtAccessGuard } from '../auth/guards/jwt-access.guard';
import { PermissionsGuard } from 'src/common/guards/permisson.guard';
import { PermissionRoute } from 'src/common/decorators/permission.decorator';
import { PERMISSION_CODE, PERMISSION_PATH } from 'src/common/constants/permission.constant';

@Controller('/event-role/roles')
export class EventRoleController {
  constructor(private readonly eventRoleService: EventRoleService) { }

  @Post()
  @UseGuards(JwtAccessGuard, PermissionsGuard)
  @PermissionRoute(
    PERMISSION_CODE.VIEW_ALL_PERMISSION,
    PERMISSION_PATH.EVENT_ROLE,
    'POST',
    'Create event role',
  )
  create(@Body() createEventRoleDto: CreateEventRoleDto) {
    return this.eventRoleService.create(createEventRoleDto);
  }
  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() updateEventRoleDto: UpdateEventRoleDto,
  ) {
    return this.eventRoleService.update(+id, updateEventRoleDto);
  }
  @Get()
  findAll() {
    return this.eventRoleService.findAllEventRole();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.eventRoleService.detail(+id);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.eventRoleService.remove(+id);
  }
}
