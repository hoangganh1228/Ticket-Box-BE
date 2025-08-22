import { Entity, PrimaryGeneratedColumn, Column, OneToMany } from 'typeorm';
import { EventMemberships } from './EventMemberships';
import { EventRolePermissions } from './EventRolePermissions';

@Entity('event_roles')
export class EventRoles {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 50, unique: true })
  code: string;

  @Column({ length: 255, unique: true, nullable: true })
  display_name: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  updated_at: Date;

  @OneToMany(() => EventMemberships, (membership) => membership.role)
  eventMemberships: EventMemberships[];
  @OneToMany(() => EventRolePermissions, (permission) => permission.eventRole)
  eventRolePermissions: [];
}
