const axios = require('axios');
const fs = require('fs');

// Configuration
const CONFIG = {
  BASE_URL: 'http://localhost:3001',
  TOTAL_REQUESTS: 1000,
  CONCURRENT_REQUESTS: 500, // 100 requests đồng thời
  ENDPOINT: '/events/115/booking',
  EVENT_ID: 115,
  SHOW_ID: 208,
  TICKET_IDS: [1, 2],
};

// Base payload template
const BASE_PAYLOAD = {
  "event_id": 115,
  "total_amount": 4000,
  "discount_amount": 0,
  "final_amount": 4000,
  "items": [
      {
        "ticket_id": 186,
        "show_id": 208,
        "quantity": 2,
        "unit_price": 0,
        "total_price": 0,
        "discount_amount": 0,
        "final_price": 0,
        "special_requests": "Ghi chú cho vé này"
      },
      {
        "ticket_id": 187,
        "show_id": 208,
        "quantity": 4,
        "unit_price": 1000,
        "total_price": 4000,
        "discount_amount": 0,
        "final_price": 4000,
        "special_requests": "Ghi chú cho vé ưu đãi"
      }
  ],
  "phone": "0123456789",
  "email": "user@example.com",
  "address": "123 Main St",
  "note": "Ghi chú đơn hàng"
};

// Create unique payload for each user
const createPayload = (userId) => {
  return {
    ...BASE_PAYLOAD,
    phone: `0123456${userId.toString().padStart(4, '0')}`,
    email: `user${userId}@example.com`,
    address: `${userId} Main St`,
    note: `Ghi chú đơn hàng ${userId}`,
    items: [
      {
        ...BASE_PAYLOAD.items[0],
        special_requests: `Ghi chú cho vé này - User ${userId}`
      },
      {
        ...BASE_PAYLOAD.items[1],
        special_requests: `Ghi chú cho vé ưu đãi - User ${userId}`
      }
    ]
  };
};

// Performance tracker
class PerformanceTracker {
  constructor() {
    this.startTime = Date.now();
    this.requests = [];
    this.successCount = 0;
    this.errorCount = 0;
    this.responseTimes = [];
    this.errors = {};
    this.successfulOrders = [];
  }

  recordRequest(startTime, endTime, success, error = null, response = null) {
    const responseTime = endTime - startTime;
    const requestData = {
      startTime,
      endTime,
      responseTime,
      success,
      error: error?.message || null,
      orderNumber: response?.data?.data?.order_number || null,
    };
    
    this.requests.push(requestData);
    this.responseTimes.push(responseTime);
    
    if (success) {
      this.successCount++;
      if (response?.data?.data?.order_number) {
        this.successfulOrders.push(response.data.data.order_number);
      }
    } else {
      this.errorCount++;
      const errorKey = error?.message || 'Unknown error';
      this.errors[errorKey] = (this.errors[errorKey] || 0) + 1;
    }
  }

  getStats() {
    const totalTime = Date.now() - this.startTime;
    const avgResponseTime = this.responseTimes.length > 0 
      ? this.responseTimes.reduce((a, b) => a + b, 0) / this.responseTimes.length 
      : 0;
    const sortedTimes = [...this.responseTimes].sort((a, b) => a - b);
    
    return {
      totalRequests: this.requests.length,
      successCount: this.successCount,
      errorCount: this.errorCount,
      successRate: this.requests.length > 0 ? (this.successCount / this.requests.length * 100).toFixed(2) + '%' : '0%',
      totalTime: totalTime + 'ms',
      avgResponseTime: avgResponseTime.toFixed(2) + 'ms',
      minResponseTime: sortedTimes.length > 0 ? sortedTimes[0] + 'ms' : '0ms',
      maxResponseTime: sortedTimes.length > 0 ? sortedTimes[sortedTimes.length - 1] + 'ms' : '0ms',
      medianResponseTime: sortedTimes.length > 0 ? sortedTimes[Math.floor(sortedTimes.length / 2)] + 'ms' : '0ms',
      requestsPerSecond: totalTime > 0 ? (this.requests.length / (totalTime / 1000)).toFixed(2) : '0',
      successfulOrders: this.successfulOrders.length,
    };
  }

  generateReport() {
    const stats = this.getStats();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    
    const report = `
�� LOAD TEST REPORT - 1000 CONCURRENT BOOKING REQUESTS
=======================================================
📊 Performance Metrics:
- Total Requests: ${stats.totalRequests}
- Success Rate: ${stats.successRate}
- Success Count: ${stats.successCount}
- Error Count: ${stats.errorCount}
- Successful Orders: ${stats.successfulOrders}
- Total Test Time: ${stats.totalTime}
- Requests/Second: ${stats.requestsPerSecond}

⏱️ Response Times:
- Average: ${stats.avgResponseTime}
- Minimum: ${stats.minResponseTime}
- Maximum: ${stats.maxResponseTime}
- Median: ${stats.medianResponseTime}

📈 Response Time Distribution:
${this.generateResponseTimeDistribution()}

❌ Error Analysis:
${this.generateErrorAnalysis()}

🎫 Successful Orders (First 10):
${this.successfulOrders.slice(0, 10).join(', ')}

�� Test Configuration:
- Base URL: ${CONFIG.BASE_URL}
- Endpoint: ${CONFIG.ENDPOINT}
- Event ID: ${CONFIG.EVENT_ID}
- Show ID: ${CONFIG.SHOW_ID}
- Ticket IDs: ${CONFIG.TICKET_IDS.join(', ')}
- Concurrent Requests: ${CONFIG.CONCURRENT_REQUESTS}
- Total Requests: ${CONFIG.TOTAL_REQUESTS}

⏰ Test completed at: ${new Date().toLocaleString()}
    `;
    
    const filename = `load-test-report-${timestamp}.txt`;
    fs.writeFileSync(filename, report);
    console.log(report);
    console.log(`📄 Detailed report saved to: ${filename}`);
    
    // Save successful orders to separate file
    const ordersFile = `successful-orders-${timestamp}.json`;
    fs.writeFileSync(ordersFile, JSON.stringify(this.successfulOrders, null, 2));
    console.log(`📋 Successful orders saved to: ${ordersFile}`);
  }

  generateResponseTimeDistribution() {
    const ranges = [
      { min: 0, max: 100, label: '0-100ms' },
      { min: 100, max: 500, label: '100-500ms' },
      { min: 500, max: 1000, label: '500ms-1s' },
      { min: 1000, max: 3000, label: '1s-3s' },
      { min: 3000, max: 10000, label: '3s-10s' },
      { min: 10000, max: Infinity, label: '>10s' },
    ];

    return ranges.map(range => {
      const count = this.responseTimes.filter(time => 
        time >= range.min && time < range.max
      ).length;
      const percentage = this.responseTimes.length > 0 ? (count / this.responseTimes.length * 100).toFixed(1) : '0';
      return `  ${range.label}: ${count} requests (${percentage}%)`;
    }).join('\n');
  }

  generateErrorAnalysis() {
    const topErrors = Object.entries(this.errors)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 10);
    
    if (topErrors.length === 0) return '  No errors recorded';
    
    return topErrors.map(([error, count]) => 
      `  ${error}: ${count} times`
    ).join('\n');
  }
}

// Load testing function
async function runLoadTest() {
  console.log('�� Starting Load Test - 1000 Concurrent Booking Requests...');
  console.log(`�� Target: ${CONFIG.TOTAL_REQUESTS} requests`);
  console.log(`⚡ Concurrent: ${CONFIG.CONCURRENT_REQUESTS} requests`);
  console.log(`�� Base URL: ${CONFIG.BASE_URL}`);
  console.log(`�� Endpoint: ${CONFIG.ENDPOINT}`);
  console.log(`�� Event ID: ${CONFIG.EVENT_ID}`);
  console.log(`🎭 Show ID: ${CONFIG.SHOW_ID}`);
  console.log(`🎫 Ticket IDs: ${CONFIG.TICKET_IDS.join(', ')}`);
  console.log('');
  
  const tracker = new PerformanceTracker();
  const startTime = Date.now();
  
  // Create request batches
  const batches = [];
  for (let i = 0; i < CONFIG.TOTAL_REQUESTS; i += CONFIG.CONCURRENT_REQUESTS) {
    const batch = [];
    for (let j = 0; j < CONFIG.CONCURRENT_REQUESTS && i + j < CONFIG.TOTAL_REQUESTS; j++) {
      batch.push(i + j + 1);
    }
    batches.push(batch);
  }

  console.log(`📦 Total batches: ${batches.length}`);
  console.log('');

  // Process batches
  for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
    const batch = batches[batchIndex];
    const batchStartTime = Date.now();
    
    console.log(`📦 Processing batch ${batchIndex + 1}/${batches.length} (${batch.length} requests)`);
    
    const promises = batch.map(async (userId) => {
      const requestStart = Date.now();
      try {
        const payload = createPayload(userId);
        const response = await axios.post(`${CONFIG.BASE_URL}${CONFIG.ENDPOINT}`, payload, {
          timeout: 30000, // 30 seconds timeout
          headers: {
            'Content-Type': 'application/json',
          },
        });
        
        tracker.recordRequest(requestStart, Date.now(), true, null, response);
        
        if (response.data.success) {
          
          console.log(`✅ User ${userId}: Booking successful (${response.data.data.orderNumber})`);
        } else {
          console.log(`⚠️ User ${userId}: ${response.data.message}`);
        }
        
      } catch (error) {
        tracker.recordRequest(requestStart, Date.now(), false, error);
        console.log(`❌ User ${userId}: ${error.message}`);
      }
    });

    // Wait for current batch to complete
    await Promise.all(promises);
    
    const batchTime = Date.now() - batchStartTime;
    const stats = tracker.getStats();
    const elapsed = (Date.now() - startTime) / 1000;
    
    console.log(`⏱️ Batch ${batchIndex + 1} completed in ${batchTime}ms`);
    console.log(`📊 Progress: ${stats.totalRequests}/${CONFIG.TOTAL_REQUESTS} (${stats.successRate} success rate)`);
    console.log(`⏱️ Elapsed: ${elapsed.toFixed(1)}s, RPS: ${stats.requestsPerSecond}`);
    console.log('');
    
    // Small delay between batches to prevent overwhelming
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  // Generate final report
  console.log('📋 Generating final report...');
  tracker.generateReport();
  
  console.log('\n🎉 Load test completed!');
}

// Run the test
runLoadTest().catch(console.error);
