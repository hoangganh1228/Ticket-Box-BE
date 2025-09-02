import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { BaseRepository } from 'src/common/base/base.repository';
import { Shows } from 'src/database/entities/Shows';
import { Tickets } from 'src/database/entities/Tickets';
import { Repository } from 'typeorm';

@Injectable()
export class ShowsRepository extends BaseRepository<Shows> {
  constructor(@InjectRepository(Shows) showsRepo: Repository<Shows>) {
    super(showsRepo);
  }

  async findAllByEvent(eventId: number): Promise<Shows[]> {
    return this.repository.find({ 
      where: { event_id: eventId },
      relations: ['tickets']
    });
  }
  
  async findById(showId: number): Promise<Shows | null> {
    return this.repository.findOne({ 
      where: { id: showId }, 
      relations: ['tickets'] 
    });
  }
}
