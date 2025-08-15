// src/users/users.service.ts
import { Injectable, BadRequestException } from '@nestjs/common';
import { UsersRepository } from './users.repository';
import * as bcrypt from 'bcrypt';
import { BaseService } from 'src/common/base/base.service';
import { Users } from 'src/database/entities/Users';

@Injectable()
export class UsersService extends BaseService<Users> {
  constructor(private readonly usersRepo: UsersRepository) {
    super(usersRepo);
  }

  // findByEmail(email: string) {
  //   return this.usersRepo.findByEmail(email);
  // }

  // async create(dto: Partial<Users>) {
  //   const exists = await this.findByEmail(dto.email!);
  //   if (exists) throw new BadRequestException('Email already registered');
  //   if (dto.password) dto.password = await bcrypt.hash(dto.password, 10);
  //   return super.create({ ...dto, roles: dto.roles ?? ['user'] });
  // }

  // async update(id: number, dto: Partial<User>) {
  //   if (dto.email) {
  //     const exists = await this.findByEmail(dto.email);
  //     if (exists && exists.id !== id) {
  //       throw new BadRequestException('Email already registered');
  //     }
  //   }
  //   if (dto.password) dto.password = await bcrypt.hash(dto.password, 10);
  //   return super.update(id, dto);
  // }
}
