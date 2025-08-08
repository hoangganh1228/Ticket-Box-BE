import { IsInt, IsOptional, IsString, Min } from 'class-validator';
export class PaginationQueryDto {
  @IsOptional()
  @IsInt() 
  @Min(1) 
  page?: number = 1;
  
  @IsOptional() 
  @IsInt() 
  @Min(1) 
  limit?: number = 10;
  
  @IsOptional() 
  @IsString() 
  sort?: string;      // ví dụ: "createdAt:DESC"
  
  @IsOptional() 
  @IsString() 
  search?: string;    // tuỳ logic
}