// src/users/entities/user.entity.ts
import { BaseEntity } from 'src/common/base/base.entity';
import { BeforeInsert, Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('users')
export class User extends BaseEntity {


  @Column({ unique: true }) 
  email: string;

  @Column() 
  password: string;

  @Column('text', { array: true, default: () => 'ARRAY[]::text[]' }) 
  roles: string[];
  
}
