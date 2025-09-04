const axios = require('axios');
const fs = require('fs');
const path = require('path');

// Configuration
const API_URL = 'http://localhost:3001/events/115/booking';
const TOTAL_REQUESTS = 6000;
const CONCURRENT_REQUESTS = 1000; // Số requests đồng thời
const REQUEST_TIMEOUT = 30000; // 30 giây

// Test data
const bookingData = {
  event_id: 115,
  total_amount: 40000,
  discount_amount: 0,
  final_amount: 40000,
  items: [
    {
      ticket_id: 186,
      show_id: 208,
      quantity: 1,
      unit_price: 0,
      total_price: 0,
      discount_amount: 0,
      final_price: 0,
      special_requests: "Ghi chú cho vé này"
    },
    {
      ticket_id: 187,
      show_id: 208,
      quantity: 1,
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

// Statistics tracking
const stats = {
  total: 0,
  success: 0,
  failed: 0,
  errors: {},
  responseTimes: [],
  startTime: null,
  endTime: null,
  successfulBookings: []
};

// Create axios instance with timeout
const api = axios.create({
  timeout: REQUEST_TIMEOUT,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Function to make a single booking request
async function makeBookingRequest(requestId) {
  const startTime = Date.now();
  
  try {
    const response = await api.post(API_URL, bookingData);
    const responseTime = Date.now() - startTime;
    
    stats.success++;
    stats.responseTimes.push(responseTime);
    
    if (response.data.bookingId) {
      stats.successfulBookings.push({
        requestId,
        bookingId: response.data.bookingId,
        responseTime,
        status: response.data.status
      });
    }
    
    console.log(`✅ Request ${requestId}: ${response.status} - ${responseTime}ms - ${response.data.status}`);
    
  } catch (error) {
    const responseTime = Date.now() - startTime;
    stats.failed++;
    stats.responseTimes.push(responseTime);
    
    const errorKey = error.response?.status || error.code || 'UNKNOWN';
    stats.errors[errorKey] = (stats.errors[errorKey] || 0) + 1;
    
    console.log(`❌ Request ${requestId}: ${errorKey} - ${responseTime}ms - ${error.message}`);
  }
  
  stats.total++;
}

// Function to create batches of concurrent requests
async function runBatch(batchNumber, batchSize) {
  const promises = [];
  
  for (let i = 0; i < batchSize; i++) {
    const requestId = batchNumber * CONCURRENT_REQUESTS + i + 1;
    promises.push(makeBookingRequest(requestId));
  }
  
  await Promise.all(promises);
  console.log(`📦 Batch ${batchNumber + 1} completed`);
}

// Main load test function
async function runLoadTest() {
  console.log(`�� Starting load test: ${TOTAL_REQUESTS} requests with ${CONCURRENT_REQUESTS} concurrent`);
  console.log(`📊 API: ${API_URL}`);
  console.log(`⏰ Timeout: ${REQUEST_TIMEOUT}ms`);
  console.log('=' * 60);
  
  stats.startTime = Date.now();
  
  const totalBatches = Math.ceil(TOTAL_REQUESTS / CONCURRENT_REQUESTS);
  
  for (let batch = 0; batch < totalBatches; batch++) {
    const remainingRequests = TOTAL_REQUESTS - (batch * CONCURRENT_REQUESTS);
    const currentBatchSize = Math.min(CONCURRENT_REQUESTS, remainingRequests);
    
    await runBatch(batch, currentBatchSize);
    
    // Small delay between batches to avoid overwhelming
    if (batch < totalBatches - 1) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  
  stats.endTime = Date.now();
  
  // Generate report
  generateReport();
}

// Function to generate detailed report
function generateReport() {
  const totalTime = stats.endTime - stats.startTime;
  const avgResponseTime = stats.responseTimes.reduce((a, b) => a + b, 0) / stats.responseTimes.length;
  const minResponseTime = Math.min(...stats.responseTimes);
  const maxResponseTime = Math.max(...stats.responseTimes);
  
  // Calculate percentiles
  const sortedTimes = stats.responseTimes.sort((a, b) => a - b);
  const p50 = sortedTimes[Math.floor(sortedTimes.length * 0.5)];
  const p90 = sortedTimes[Math.floor(sortedTimes.length * 0.9)];
  const p95 = sortedTimes[Math.floor(sortedTimes.length * 0.95)];
  const p99 = sortedTimes[Math.floor(sortedTimes.length * 0.99)];
  
  const report = {
    summary: {
      totalRequests: stats.total,
      successfulRequests: stats.success,
      failedRequests: stats.failed,
      successRate: `${((stats.success / stats.total) * 100).toFixed(2)}%`,
      totalTime: `${totalTime}ms`,
      requestsPerSecond: `${(stats.total / (totalTime / 1000)).toFixed(2)}`,
      concurrentRequests: CONCURRENT_REQUESTS
    },
    responseTime: {
      average: `${avgResponseTime.toFixed(2)}ms`,
      minimum: `${minResponseTime}ms`,
      maximum: `${maxResponseTime}ms`,
      p50: `${p50}ms`,
      p90: `${p90}ms`,
      p95: `${p95}ms`,
      p99: `${p99}ms`
    },
    errors: stats.errors,
    successfulBookings: stats.successfulBookings.slice(0, 10) // First 10 for reference
  };
  
  // Console output
  console.log('\n' + '=' * 60);
  console.log('📊 LOAD TEST REPORT');
  console.log('=' * 60);
  console.log(`Total Requests: ${report.summary.totalRequests}`);
  console.log(`Successful: ${report.summary.successfulRequests}`);
  console.log(`Failed: ${report.summary.failedRequests}`);
  console.log(`Success Rate: ${report.summary.successRate}`);
  console.log(`Total Time: ${report.summary.totalTime}`);
  console.log(`Requests/Second: ${report.summary.requestsPerSecond}`);
  console.log(`Concurrent: ${report.summary.concurrentRequests}`);
  
  console.log('\n⏱️  RESPONSE TIMES');
  console.log(`Average: ${report.responseTime.average}`);
  console.log(`Min: ${report.responseTime.minimum}`);
  console.log(`Max: ${report.responseTime.maximum}`);
  console.log(`P50: ${report.responseTime.p50}`);
  console.log(`P90: ${report.responseTime.p90}`);
  console.log(`P95: ${report.responseTime.p95}`);
  console.log(`P99: ${report.responseTime.p99}`);
  
  if (Object.keys(report.errors).length > 0) {
    console.log('\n❌ ERRORS');
    Object.entries(report.errors).forEach(([error, count]) => {
      console.log(`${error}: ${count}`);
    });
  }
  
  // Save detailed report to file
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const reportFile = `load-test-report-${timestamp}.json`;
  const reportPath = path.join(__dirname, reportFile);
  
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`\n💾 Detailed report saved to: ${reportFile}`);
  
  // Save successful bookings for verification
  if (stats.successfulBookings.length > 0) {
    const bookingsFile = `successful-bookings-${timestamp}.json`;
    const bookingsPath = path.join(__dirname, bookingsFile);
    fs.writeFileSync(bookingsPath, JSON.stringify(stats.successfulBookings, null, 2));
    console.log(`💾 Successful bookings saved to: ${bookingsFile}`);
  }
  
  // Performance analysis
  console.log('\n🔍 PERFORMANCE ANALYSIS');
  if (parseFloat(report.summary.requestsPerSecond) < 100) {
    console.log('⚠️  Low throughput detected - possible bottlenecks:');
    console.log('   - Database connection pool');
    console.log('   - Redis connection');
    console.log('   - RabbitMQ queue processing');
    console.log('   - CPU/Memory resources');
  } else if (parseFloat(report.summary.requestsPerSecond) > 500) {
    console.log('✅ Good throughput achieved!');
  }
  
  if (parseFloat(report.responseTime.average) > 5000) {
    console.log('⚠️  High response times detected - check:');
    console.log('   - Database query performance');
    console.log('   - Network latency');
    console.log('   - Queue processing speed');
  }
  
  if (parseFloat(report.summary.successRate) < 95) {
    console.log('⚠️  Low success rate - investigate errors above');
  }
}

// Error handling
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

// Run the test
if (require.main === module) {
  runLoadTest().catch(console.error);
}

module.exports = { runLoadTest, makeBookingRequest };
