import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit {
  private readonly redis: Redis;
  private readonly logger = new Logger(RedisService.name);

  constructor(private configService: ConfigService) {
    this.redis = new Redis({
      host: this.configService.get('redis.host'),
      port: this.configService.get('redis.port'),
      password: this.configService.get('redis.password'),
      db: this.configService.get('redis.db'),
      enableReadyCheck: false,
      maxRetriesPerRequest: 3,    // số lần retry khi kết nối redis thất bại
      lazyConnect: this.configService.get('redis.lazyConnect'),
      keepAlive: this.configService.get('redis.keepAlive'),        // TCP giữ cho kết nối luôn sống ngay cả khi không có request
    });
  }

  async onModuleInit() {
    // Test connection
    try {
      await this.redis.ping();
      console.log('✅ Redis connected successfully');
    } catch (error) {
      console.error('❌ Redis connection failed:', error);
    }
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const value = await this.redis.get(key);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      console.error('Redis get error:', error);
      return null;
    }
  }

  async set(key: string, value: any, ttl?: number): Promise<void> {
    try {
      const serializedValue = JSON.stringify(value);
      if (ttl) {
        await this.redis.setex(key, ttl, serializedValue);
      } else {
        await this.redis.set(key, serializedValue);
      }
    } catch (error) {
      console.error('Redis set error:', error);
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.redis.del(key);
    } catch (error) {
      console.error('Redis del error:', error);
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      const result = await this.redis.exists(key);
      return result === 1;
    } catch (error) {
      console.error('Redis exists error:', error);
      return false;
    }
  }

  // async getTicketInventory(ticketId: number): Promise<number> {
  //   const key = `ticket:${ticketId}:available`;
  //   const available = await this.redis.get(key);
  //   return available ? parseInt(available) : 0;
  // }

  async setTicketInventory(ticketId: number, quantity: number): Promise<void> {
    const key = `ticket:${ticketId}:available`;
    await this.redis.set(key, quantity);
  }

  async reserveTicket(ticketId: number, quantity: number, userId: number, ttl: number = 300): Promise<boolean> {
    const lockKey = `ticket:${ticketId}:lock:${userId}`;  // lock key temporary avoid race condition
    const availableKey = `ticket:${ticketId}:available`;  // save quantity ticket can book
    const reservedKey = `ticket:${ticketId}:reserved:${userId}`;  // save quantity ticket reserved by users

    // Use Redis transaction for atomicity
    const multi = this.redis.multi();
    
    multi.decrby(availableKey, quantity);
    multi.setex(reservedKey, ttl, quantity.toString());
    multi.setex(lockKey, ttl, userId.toString());
    
    try {
      const results = await multi.exec() as [Error | null, number][];;
      
      if (results && results[0] && results[0][1] >= 0) {
        return true; // Successfully reserved
      }
      
      return false; // Failed to reserve
    } catch (error) {
      console.error('Reserve tickets error:', error);
      return false;
    }
  }

  async releaseTicket(ticketId: number, userId: number, quantity: number): Promise<void> {
    const lockKey = `ticket:${ticketId}:lock:${userId}`;
    const availableKey = `ticket:${ticketId}:available`;
    const reservedKey = `ticket:${ticketId}:reserved:${userId}`;

    const multi = this.redis.multi();
    multi.incrby(availableKey, quantity);
    multi.del(reservedKey);
    multi.del(lockKey);

    try {
      await multi.exec();
    } catch (error) {
      console.error('Release tickets error:', error);
    }
  }

  async confirmTicket(ticketId: number, userId: number, quantity: number): Promise<void> {
    const reservedKey = `ticket:${ticketId}:reserved:${userId}`;
    const confirmedKey = `ticket:${ticketId}:confirmed:${userId}`;
    
    await this.redis.rename(reservedKey, confirmedKey);
    await this.redis.expire(confirmedKey, 86400);
  }
  
  async getEvent(eventId: number) {
    return this.get(`event:${eventId}`);
  }

  async setEvent(eventId: number, eventData: any, ttl?: number) {
    return this.set(`event:${eventId}`, eventData, ttl);
  }

  async delEvent(eventId: number) {
    return this.del(`event:${eventId}`);
  }

  async getShows(eventId: number) {
    return this.get(`shows:${eventId}`);
  }

  async setShows(eventId: number, showsData: any, ttl?: number) {
    return this.set(`shows:${eventId}`, showsData, ttl);
  }

  async delShows(eventId: number) {
    return this.del(`shows:${eventId}`);
  }

  async atomicReserveInventory(
    ticketId: number, 
    userId: number, 
    quantity: number, 
    ttlSeconds: number = 300
  ) : Promise<{ success: boolean; available: number; reserved: number }> {
    const script = `
      local stockKey = KEYS[1]
      local reservedKey = KEYS[2]
      local lockKey = KEYS[3]
      
      local stock = redis.call('GET', stockKey)
      if not stock then return {0, 0, 0} end

      stock = tonumber(stock)
      local qty = tonumber(ARGV[1])
      local ttl = tonumber(ARGV[2])
      local userId = ARGV[3]

      if stock < qty then return {0, stock, 0} end

      redis.call('DECRBY', stockKey, qty)
      redis.call('SETEX', reservedKey, ttl, tostring(qty))
      redis.call('SETEX', lockKey, ttl, userId)

      return {1, stock - qty, qty}
    `

    const keys = [
      `ticket:${ticketId}:available`,
      `ticket:${ticketId}:reserved:${userId}`,
      `ticket:${ticketId}:lock:${userId}`,
    ]
    const args = [quantity, ttlSeconds, userId]
    try {
      const results = await this.redis.eval(script, keys.length, ...keys, ...args)
      const [success, available, reserved] = results as [number, number, number]
      return {
        success: success === 1,
        available: available,
        reserved: reserved,
      }
    } catch (error) {
      console.error('Atomic reserve inventory error:', error)
      return { success: false, available: 0, reserved: 0 }
    }
  }
  
  // trả lại số lượng vé đã giữ (reserve) về kho trong Redis
  async atomicReleaseInventory(
    ticketId: number, 
    userId: number, 
  ): Promise<{success: boolean; released: number}> {
    const script = `
      local stockKey = KEYS[1]
      local reservedKey = KEYS[2]
      local lockKey = KEYS[3]
      
      local reserved = redis.call('GET', reservedKey)
      if not reserved then return {0, 0} end

      local qty = tonumber(reserved)
      redis.call('INCRBY', stockKey, qty)
      redis.call('DEL', reservedKey)
      redis.call('DEL', lockKey)

      return {1, qty}
    `

    const keys = [
      `ticket:${ticketId}:available`,
      `ticket:${ticketId}:reserved:${userId}`,
      `ticket:${ticketId}:lock:${userId}`,
    ]
    try {
      const results = await this.redis.eval(script, keys.length, ...keys)
      const [success, released] = results as [number, number]
      return {
        success: success === 1,
        released: released,
      }
    } catch (error) {
      console.error('Atomic release inventory error:', error)
      return { success: false, released: 0 }
    }
  }

  // khi thanh toán thành công để chuyển trạng thái vé từ "đã giữ tạm thời" sang "đã xác nhận".
  async atomicConfirmInventory(
    ticketId: number, 
    userId: number, 
  ): Promise<{success: boolean, confirmed: number}> {
    const script = `
      local reservedKey = KEYS[1]
      local confirmedKey = KEYS[2]

      local reserved = redis.call('GET', reservedKey)
      if not reserved then return {0, 0} end

      local qty = tonumber(reserved)
      redis.call('RENAME', reservedKey, confirmedKey)
      redis.call('EXPIRE', confirmedKey, 86400) -- 24 hours

      return {1, qty}
    `

    const keys = [
      `ticket:${ticketId}:reserved:${userId}`,
      `ticket:${ticketId}:confirmed:${userId}`,
    ]
    try {
      const results = await this.redis.eval(script, keys.length, ...keys)
      const [success, confirmed] = results as [number, number]
      return {
        success: success === 1,
        confirmed: confirmed,
      }
    } catch (error) {
      console.error('Atomic confirm inventory error:', error)
      return { success: false, confirmed: 0 }
    }
  }

  async initializeTicketInventory(ticketId: number, totalQuantity: number): Promise<void> {
    const key = `ticket:${ticketId}:available`
    await this.redis.set(key, totalQuantity)
    this.logger.log(`🎫 Initialized inventory for ticket ${ticketId}: ${totalQuantity}`);
  }

  async getTicketInventory(ticketId: number): Promise<{
    available: number;
    reserved: number;
    confirmed: number;
  }> {
    const available = await this.redis.get(`ticket:${ticketId}:available`)
    const reservedKeys = await this.redis.keys(`ticket:${ticketId}:reserved:*`)
    const confirmedKeys = await this.redis.keys(`ticket:${ticketId}:confirmed:*`)
    
    let reservedTotal = 0; 
    for (const key of reservedKeys) {
      const value = await this.redis.get(key)
      if (value) {
        reservedTotal += parseInt(value)
      }
    }

    let confirmedTotal = 0;
    for (const key of confirmedKeys) {
      const value = await this.redis.get(key)
      if (value) {
        confirmedTotal += parseInt(value)
      }
    }

    return {
      available: available ? parseInt(available) : 0,
      reserved: reservedTotal,
      confirmed: confirmedTotal,
    }
  }

  async cleanupExpiredReservations(): Promise<void> {
    const script = `
      local pattern = ARGV[1]
      local keys = redis.call('KEYS', pattern)
      local count = 0

      for i, key in inpair(keys) do
        local ttl = redis.call('TTL', key)
        if ttl < 0 then
          redis.call('DEL', key)
          count = count + 1
        end
      end
      return count
    `

    try {
      const result = await this.redis.eval(script, 0, 'ticket:*:reserved:*');
      this.logger.log(`🧹 Cleaned up ${result} expired reservations`);
    } catch (error) {
      this.logger.error('Cleanup failed:', error);
    }
  }

  // Health check
  async ping(): Promise<string> {
    try {
      return await this.redis.ping();
    } catch (error) {
      console.error('Redis ping error:', error);
      return 'ERROR';
    }
  }

  // Get Redis client for advanced operations
  getClient(): Redis {
    return this.redis;
  }
}