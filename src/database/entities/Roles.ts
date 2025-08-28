import { Entity, PrimaryGeneratedColumn, Column, OneToMany } from 'typeorm';
import { UserRolePermissions } from './user_role_permissions';

@Entity('roles')
export class Roles {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 255, nullable: true })
  code: string;

  @Column({ length: 255, nullable: true })
  display_name: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  updated_at: Date;
  @OneToMany(
    () => UserRolePermissions,
    (userRolePermissions) => userRolePermissions.role,
  )
  userRolePermissions: UserRolePermissions[];
}
