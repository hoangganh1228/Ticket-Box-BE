// src/users/dtos/update-user.dto.ts
import { IsArray, IsEmail, IsOptional, MinLength } from 'class-validator';
export class UpdateUserDto {
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @MinLength(6) password?: string;
  @IsOptional() @IsArray() roles?: string[];
}
