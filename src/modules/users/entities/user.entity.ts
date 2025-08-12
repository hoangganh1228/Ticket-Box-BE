// src/users/entities/user.entity.ts
// src/modules/users/entities/user.entity.ts
import { Exclude } from 'class-transformer';
import { BaseEntity } from '../../../common/base/base.entity';

import { Column, Entity } from 'typeorm';

@Entity('users')
export class User extends BaseEntity {


  @Column({ unique: true })
  email: string;

  @Column()
  @Exclude()
  password: string;

  @Column('simple-array', { nullable: true })
  roles: string[];

}
