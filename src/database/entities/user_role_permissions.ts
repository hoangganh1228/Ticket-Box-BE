import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Roles } from './Roles';
import { Permissions } from './Permissions';

@Entity('user_role_permissions')
export class UserRolePermissions {
  @PrimaryGeneratedColumn()
  id: number;
  @Column()
  permission_id: number;

  @Column()
  role_id: number;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  updated_at: Date;

  @ManyToOne(() => Roles, (role) => role.userRolePermissions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'role_id' })
  role: Roles;
  @ManyToOne(
    () => Permissions,
    (permission) => permission.userRolePermissions,
    { onDelete: 'CASCADE' },
  )
  @JoinColumn({ name: 'permission_id' })
  permission: Permissions;
}
