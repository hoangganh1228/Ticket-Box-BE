import { Injectable } from '@nestjs/common';
import { BaseService } from 'src/common/base/base.service';
import { Categories } from 'src/database/entities/Categories';

@Injectable()
export class CategoriesService extends BaseService<Categories> {
  
  
}
