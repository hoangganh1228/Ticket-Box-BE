import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Users } from './Users';
import { Events } from './Events';
import {
  PAYMENT_METHOD,
  PAYMENT_STATUS,
} from '../../common/enums/payment.enum';

@Entity('payments')
export class Payments {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  user_id: number;

  @Column({ nullable: true })
  event_id: number;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: number;

  @Column({ length: 10, default: 'VND' })
  currency: string;

  @Column({ length: 40 })
  provider: string;

  @Column({ type: 'enum', enum: PAYMENT_METHOD })
  method: PAYMENT_METHOD;

  @Column({
    type: 'enum',
    enum: PAYMENT_STATUS,
    default: PAYMENT_STATUS.PENDING,
  })
  status: PAYMENT_STATUS;

  @Column({ length: 100, nullable: true })
  transaction_id: string;

  @Column({ length: 255, nullable: true })
  failure_msg: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  updated_at: Date;

  @ManyToOne(() => Users, (user) => user.payments)
  @JoinColumn({ name: 'user_id' })
  user: Users;

  @ManyToOne(() => Events, (event) => event.payments)
  @JoinColumn({ name: 'event_id' })
  event: Events;
}
