// src/common/base.controller.ts
import {
  Body,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ObjectLiteral } from 'typeorm';
import { BaseService } from './base.service';

export abstract class BaseController<
  T extends ObjectLiteral,
  ID extends number | string = number
> {
  constructor(protected readonly service: BaseService<T, ID>) {}

  @Get()
  findAll() {
    // Bạn có thể nhận @Query để map sang FindManyOptions<T> nếu muốn
    return this.service.findAll();
  }

  @Get(':id')
  findById(@Param('id') id: string) {
    return this.service.findById(id as unknown as ID);
  }

  @Post()
  create(@Body() dto: Partial<T>) {
    return this.service.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: Partial<T>) {
    return this.service.update(id as unknown as ID, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id as unknown as ID);
  }
}
