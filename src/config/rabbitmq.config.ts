import { registerAs } from '@nestjs/config';

export default registerAs('rabbitmq', () => ({
  url: process.env.RABBITMQ_URL || 'amqp://localhost:5672',
  exchange: process.env.RABBITMQ_EXCHANGE || 'booking_exchange',                // Tên exchange
  queue: process.env.RABBITMQ_QUEUE || 'booking_queue',                         // Tên queue
  deadLetterExchange: process.env.RABBITMQ_DLX || 'booking_dead_letter_exchange', // gom các lỗi xử lý vào nơi riêng để retry, log, inspect, hoặc xử lý khác (ví dụ gửi email báo lỗi).
  deadLetterQueue: process.env.RABBITMQ_DLQ || 'booking_dead_letter',           // lưu message lỗi để analyst / retry / reprocess; giúp không làm nghẽn queue chính.
  routingKey: process.env.RABBITMQ_ROUTING_KEY || 'booking', 
  prefetch: parseInt(process.env.RABBITMQ_PREFETCH || '10'),
  consumerCount: parseInt(process.env.RABBITMQ_CONSUMER_COUNT || '5'),          // số lượng consumer đồng thời để xử lý message
}));

