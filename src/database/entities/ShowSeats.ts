import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { Shows } from './Shows';
import { SEAT_STATUS } from 'src/common/enums/seat_status.enum';

@Entity('show_seats')
export class ShowSeats {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  show_id: number;

  @ManyToOne(() => Shows, s => s.id, { onDelete: 'CASCADE' })
  show: Shows;

  @Column({ type: 'varchar', length: 4 })
  seat_code: string;

  @Column({ type: 'enum', enum: SEAT_STATUS })
  status: SEAT_STATUS;

  @Column({ type: 'int', nullable: true })
  reserved_by_user_id: number | null;
  
  @Column({ type: 'datetime', nullable: true })
  reserved_at: Date | null;

  @Column({ type: 'datetime', nullable: true })
  reserved_until: Date | null;

  @Column({ type: 'int', nullable: true })
  order_id: number | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
  
}