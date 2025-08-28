import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Events } from './Events';
import { Tickets } from './Tickets';
import { BaseEntity } from 'src/common/base/base.entity';
import { OrderItems } from './OrderItems';

@Entity('shows')
export class Shows extends BaseEntity {
  @Column()
  event_id: number;

  @Column({ type: 'timestamp' })
  time_start: Date;

  @Column({ type: 'timestamp', nullable: true })
  time_end: Date;

  @ManyToOne(() => Events, (event) => event.shows)
  @JoinColumn({ name: 'event_id' })
  event: Events;

  @OneToMany(() => Tickets, (ticket) => ticket.show)
  tickets: Tickets[];

  @OneToMany(() => OrderItems, (orderItem) => orderItem.show)
  orderItems: OrderItems[];
}
