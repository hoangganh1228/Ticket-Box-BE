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

@Entity('shows')
export class Shows {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  event_id: number;

  @Column({ type: 'timestamp' })
  time_start: Date;

  @Column({ type: 'timestamp', nullable: true })
  time_end: Date;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  updated_at: Date;

  @ManyToOne(() => Events, (event) => event.shows)
  @JoinColumn({ name: 'event_id' })
  event: Events;

  @OneToMany(() => Tickets, (ticket) => ticket.show)
  tickets: Tickets[];
}
