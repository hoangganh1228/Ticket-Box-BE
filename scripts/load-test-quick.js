const axios = require('axios');

// Configuration for quick test
const CONFIG = {
  BASE_URL: 'http://localhost:3001',
  TOTAL_REQUESTS: 100,
  CONCURRENT_REQUESTS: 20,
  ENDPOINT: '/events/8/booking',
  EVENT_ID: 8,
  SHOW_ID: 2,
  TICKET_IDS: [1, 2],
};

// Base payload template
const BASE_PAYLOAD = {
  event_id: 8,
  total_amount: 4000,
  discount_amount: 0,
  final_amount: 4000,
  items: [
    {
      ticket_id: 1,
      show_id: 2,
      quantity: 2,
      unit_price: 0,
      total_price: 0,
      discount_amount: 0,
      final_price: 0,
      special_requests: "Ghi chú cho vé này"
    },
    {
      ticket_id: 2,
      show_id: 2,
      quantity: 4,
      unit_price: 1000,
      total_price: 4000,
      discount_amount: 0,
      final_price: 4000,
      special_requests: "Ghi chú cho vé ưu đãi"
    }
  ],
  phone: "0123456789",
  email: "user@example.com",
  address: "123 Main St",
  note: "Ghi chú đơn hàng"
};

// Create unique payload for each user
const createPayload = (userId) => {
  return {
    ...BASE_PAYLOAD,
    phone: `0123456${userId.toString().padStart(4, '0')}`,
    email: `user${userId}@example.com`,
    address: `${userId} Main St`,
    note: `Ghi chú đơn hàng ${userId}`,
  };
};

// Simple performance tracker
class QuickTracker {
  constructor() {
    this.startTime = Date.now();
    this.successCount = 0;
    this.errorCount = 0;
    this.responseTimes = [];
  }

  recordRequest(startTime, endTime, success) {
    const responseTime = endTime - startTime;
    this.responseTimes.push(responseTime);
    
    if (success) {
      this.successCount++;
    } else {
      this.errorCount++;
    }
  }

  getStats() {
    const totalTime = Date.now() - this.startTime;
    const avgResponseTime = this.responseTimes.length > 0 
      ? this.responseTimes.reduce((a, b) => a + b, 0) / this.responseTimes.length 
      : 0;
    
    return {
      totalRequests: this.successCount + this.errorCount,
      successCount: this.successCount,
      errorCount: this.errorCount,
      successRate: ((this.successCount / (this.successCount + this.errorCount)) * 100).toFixed(2) + '%',
      avgResponseTime: avgResponseTime.toFixed(2) + 'ms',
      requestsPerSecond: (totalTime > 0 ? ((this.successCount + this.errorCount) / (totalTime / 1000)).toFixed(2) : '0'),
    };
  }
}

// Quick load test
async function runQuickTest() {
  console.log('🚀 Starting Quick Load Test - 100 Requests...');
  console.log(`�� Target: ${CONFIG.TOTAL_REQUESTS} requests`);
  console.log(`⚡ Concurrent: ${CONFIG.CONCURRENT_REQUESTS} requests`);
  console.log('');
  
  const tracker = new QuickTracker();
  const startTime = Date.now();
  
  // Create batches
  const batches = [];
  for (let i = 0; i < CONFIG.TOTAL_REQUESTS; i += CONFIG.CONCURRENT_REQUESTS) {
    const batch = [];
    for (let j = 0; j < CONFIG.CONCURRENT_REQUESTS && i + j < CONFIG.TOTAL_REQUESTS; j++) {
      batch.push(i + j + 1);
    }
    batches.push(batch);
  }

  // Process batches
  for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
    const batch = batches[batchIndex];
    
    console.log(`📦 Processing batch ${batchIndex + 1}/${batches.length} (${batch.length} requests)`);
    
    const promises = batch.map(async (userId) => {
      const requestStart = Date.now();
      try {
        const payload = createPayload(userId);
        const response = await axios.post(`${CONFIG.BASE_URL}${CONFIG.ENDPOINT}`, payload, {
          timeout: 30000,
          headers: {
            'Content-Type': 'application/json',
          },
        });
        
        tracker.recordRequest(requestStart, Date.now(), true);
        console.log(`✅ User ${userId}: Success`);
        
      } catch (error) {
        tracker.recordRequest(requestStart, Date.now(), false);
        console.log(`❌ User ${userId}: ${error.message}`);
      }
    });

    await Promise.all(promises);
    
    const stats = tracker.getStats();
    console.log(`📊 Progress: ${stats.totalRequests}/${CONFIG.TOTAL_REQUESTS} (${stats.successRate} success rate)`);
    console.log('');
  }

  // Final stats
  const stats = tracker.getStats();
  console.log('�� QUICK TEST RESULTS:');
  console.log('======================');
  console.log(`Total Requests: ${stats.totalRequests}`);
  console.log(`Success Rate: ${stats.successRate}`);
  console.log(`Success Count: ${stats.successCount}`);
  console.log(`Error Count: ${stats.errorCount}`);
  console.log(`Average Response Time: ${stats.avgResponseTime}`);
  console.log(`Requests/Second: ${stats.requestsPerSecond}`);
  console.log(`Total Time: ${((Date.now() - startTime) / 1000).toFixed(2)}s`);
}

// Run quick test
runQuickTest().catch(console.error);
