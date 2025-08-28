import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
  ManyToMany,
} from 'typeorm';
import { Roles } from './Roles';
import { UserRolePermissions } from './user_role_permissions';

@Entity('permissions')
export class Permissions {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 255, nullable: true, unique: true })
  route_code: string;

  @Column({ length: 255, nullable: true})
  path: string;

  @Column({ length: 255, nullable: true })
  method: string;

  @Column({ length: 255, nullable: true })
  display_name: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  updated_at: Date;

  @ManyToMany(() => Roles, (role) => role.userRolePermissions)
  roles: Roles[];
  @OneToMany(
    () => UserRolePermissions,
    (userRolePermissions) => userRolePermissions.permission,
  )
  userRolePermissions: UserRolePermissions[];
}
