import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Events } from './Events';
import { SETTING_TYPE } from '../../common/enums/setting.enum';

@Entity('settings')
export class Settings {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  event_id: number;

  @Column({
    type: 'enum',
    enum: SETTING_TYPE,
    default: SETTING_TYPE.PUBLIC,
  })
  type: SETTING_TYPE;

  @Column({ length: 255, nullable: true })
  message: string;

  @Column({ length: 255, nullable: true })
  link: string;

  @Column({ length: 255, nullable: true })
  url: string;

  @Column({ length: 255, nullable: true })
  slug: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  updated_at: Date;

  @ManyToOne(() => Events, (event) => event.settings)
  @JoinColumn({ name: 'event_id' })
  event: Events;
}
