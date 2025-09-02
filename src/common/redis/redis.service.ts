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

  async setReservedTicket(ticketId: number, userId: number, quantity: number, ttlSeconds: number): Promise<void> {
    const reservedKey = `ticket:${ticketId}:reserved:${userId}`;
    const lockKey = `ticket:${ticketId}:lock:${userId}`;

    await this.redis.setex(reservedKey, ttlSeconds, quantity.toString());
    await this.redis.setex(lockKey, ttlSeconds, userId.toString());
    
    this.logger.log(`🔒 Reserved ${quantity} tickets for user ${userId}, ticket ${ticketId}`);
  }   

  async getReservedTicket(ticketId: number): Promise<number> {
    const reservedKeys = `ticket:${ticketId}:reserved:*`;
    let totalReserved = 0;
    for(const key of reservedKeys) {
      const value = await this.redis.get(key)
      if (value) {
        totalReserved += parseInt(value)
      }
    }
    return totalReserved;
  }

  async releaseReservedTicket(ticketId: number, userId: number): Promise<boolean> {
    const reservedKey = `ticket:${ticketId}:reserved:${userId}`;
    const lockKey = `ticket:${ticketId}:lock:${userId}`;

    try {
      await this.redis.del(reservedKey);
      await this.redis.del(lockKey);
      this.logger.log(`🔓 Released reserved tickets for user ${userId}, ticket ${ticketId}`);
      return true;
    } catch (error) {
      this.logger.error('Release reserved tickets error:', error);
      return false;
    }
  }

  async confirmReservedTicket(ticketId: number, userId: number): Promise<boolean> {
    const reservedKey = `ticket:${ticketId}:reserved:${userId}`;
    const confirmedKey = `ticket:${ticketId}:confirmed:${userId}`;
    
    try {
      await this.redis.rename(reservedKey, confirmedKey);
      await this.redis.expire(confirmedKey, 86400);

      this.logger.log(`✅ Confirmed reserved tickets for user ${userId}, ticket ${ticketId}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to confirm reserved tickets:`, error);
      return false;
    }
  }

  async getTicketTracking(ticketId: number): Promise<{
    reserved: number;
    confirmed: number;
  }> {
    const reservedKeys = await this.redis.keys(`ticket:${ticketId}:reserved:*`)
    const confirmedKeys = await this.redis.keys(`ticket:${ticketId}:confirmed:*`)

    let reservedTotal = 0;
    for(const key of reservedKeys) {
      const value = await this.redis.get(key)
      if (value) {
        reservedTotal += parseInt(value)
      }
    }

    let confirmedTotal = 0;
    for(const key of confirmedKeys) {
      const value = await this.redis.get(key)
      if (value) {
        confirmedTotal += parseInt(value)
      }
    }

    return {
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