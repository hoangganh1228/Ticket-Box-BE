import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { PermissionEvent } from './PermissionEvent';
import { EventRoles } from './EventRoles';

@Entity('event_role_permissions')
export class EventRolePermissions {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  event_role_id: number;

  @Column()
  permission_id: number;

  @ManyToOne(() => EventRoles, (user) => user.eventRolePermissions)
  @JoinColumn({ name: 'event_role_id' })
  eventRole: EventRoles;

  @ManyToOne(
    () => PermissionEvent,
    (permission) => permission.eventRolePermissions,
  )
  @JoinColumn({ name: 'permission_id' })
  permission: PermissionEvent;
}
