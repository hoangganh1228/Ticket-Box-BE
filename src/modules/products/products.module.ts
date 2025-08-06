import { Module } from '@nestjs/common';
import { AdminController } from './admin/admin.controller';
import { ClientController } from './client/client.controller';
import { ProductsService } from './products.service';

@Module({
  controllers: [AdminController, ClientController],
  providers: [ProductsService]
})
export class ProductsModule {}
