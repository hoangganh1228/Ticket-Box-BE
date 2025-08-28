import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Shows } from './Shows';
import { OrderItems } from './OrderItems';

@Entity('tickets')
export class Tickets {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 120 })
  name: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  price: number;

  @Column()
  total_ticket: number;

  @Column({ default: 1 })
  min_ticket: number;

  @Column({ default: 10 })
  max_ticket: number;

  @Column()
  show_id: number;

  @Column({ length: 250, nullable: true })
  description: string;

  @Column({ length: 250, nullable: true })
  thumbnail: string;

  @Column({ length: 50, unique: true, nullable: true })
  slug: string;

  @Column({ type: 'datetime', nullable: true })
  start_time: Date;

  @Column({ type: 'datetime', nullable: true })
  end_time: Date;

  @Column({ type: 'bool', nullable: true })
  is_free: boolean;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  updated_at: Date;

  @ManyToOne(() => Shows, (show) => show.tickets, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'show_id' })
  show: Shows;
  
  @OneToMany(() => OrderItems, (orderItem) => orderItem.ticket)
  orderItems: OrderItems[];

}
