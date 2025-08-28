import { Module } from '@nestjs/common';
import { RolesService } from './roles.service';
import { RolesController } from './roles.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Roles } from '../../database/entities/Roles';
import { RoleRepo } from './role.repo';

@Module({
  imports: [TypeOrmModule.forFeature([Roles])],
  controllers: [RolesController],
  providers: [RolesService, RoleRepo],
  exports: [RolesService, RoleRepo],
})
export class RolesModule {}
