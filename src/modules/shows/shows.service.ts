import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Shows } from 'src/database/entities/Shows';
import { CreateShowDto } from './dto/create-show.dto';
import { UpdateShowDto } from './dto/update-show.dto';

@Injectable()
export class ShowsService {
  constructor(
    @InjectRepository(Shows)
    private readonly showsRepository: Repository<Shows>,
  ) {}

  async create(createShowDto: CreateShowDto): Promise<Shows> {
    const show = this.showsRepository.create(createShowDto);
    return this.showsRepository.save(show);
  }

  async findAll(): Promise<Shows[]> {
    return this.showsRepository.find();
  }

  async findOne(id: number): Promise<Shows | null> {
    return this.showsRepository.findOne({ where: { id } });
  }

  async update(id: number, updateShowDto: UpdateShowDto): Promise<Shows | null> {
    await this.showsRepository.update(id, updateShowDto);
    return this.findOne(id);
  }

  async remove(id: number): Promise<void> {
    await this.showsRepository.delete(id);
  }
}
