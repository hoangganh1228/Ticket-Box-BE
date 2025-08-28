import { Body, Controller, Param, ParseIntPipe, Post } from '@nestjs/common';
import { RolesService } from './roles.service';

@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Post(':id/permissions')
  addPermissions(
    @Param('id', ParseIntPipe) id: number,
    @Body('permissions') permissions: number[],
  ) {
    return this.rolesService.addPermissions(id, permissions);
  }
}
