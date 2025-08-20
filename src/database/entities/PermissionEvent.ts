import { Entity, PrimaryGeneratedColumn, Column, OneToMany } from 'typeorm';
import { EventRolePermissions } from './EventRolePermissions';

@Entity('permission_event')
export class PermissionEvent {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 255, nullable: true, unique: true })
  display_name: string;

  @Column({ length: 255, nullable: true, unique: true })
  code: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  updated_at: Date;

  @OneToMany(() => EventRolePermissions, (erp) => erp.permission)
  eventRolePermissions: EventRolePermissions[];
}
