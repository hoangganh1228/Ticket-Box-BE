import { Module, Global } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

@Global() // Global module để có thể inject ở mọi nơi
@Module({
  imports: [ConfigModule],
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
