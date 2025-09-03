const axios = require('axios');

const BASE_URL = 'http://localhost:3001';

// Sử dụng data test của bạn
const BOOKING_DATA = {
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

async function testRaceCondition() {
  console.log('🧪 Testing Race Condition...');
  console.log('📊 Test Data:', JSON.stringify(BOOKING_DATA, null, 2));
  console.log('🎯 Testing with 5 concurrent requests...\n');
  
  // Tạo 5 requests cùng lúc
  const promises = [];
  
  for (let i = 0; i < 5; i++) {
    const promise = axios.post(`${BASE_URL}/events/115/booking`, BOOKING_DATA)
      .then(response => {
        const data = response.data;
        console.log(`✅ Request ${i + 1} SUCCESS:`);
        console.log(`   Order ID: ${data.data.orderId}`);
        console.log(`   Order Number: ${data.data.orderNumber}`);
        console.log(`   Status: ${data.data.status}`);
        console.log(`   Amount: ${data.data.amount}`);
        console.log(`   Expires At: ${data.data.expiresAt}`);
        console.log('');
        return { success: true, data: response.data, requestId: i + 1 };
      })
      .catch(error => {
        console.log(`❌ Request ${i + 1} FAILED:`);
        if (error.response) {
          console.log(`   Status: ${error.response.status}`);
          console.log(`   Error: ${JSON.stringify(error.response.data, null, 2)}`);
        } else {
          console.log(`   Error: ${error.message}`);
        }
        console.log('');
        return { success: false, error: error.response?.data || error.message, requestId: i + 1 };
      });
    
    promises.push(promise);
  }
  
  // Chạy tất cả requests cùng lúc
  console.log('🚀 Sending 5 concurrent requests...\n');
  const results = await Promise.all(promises);
  
  // Phân tích kết quả
  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;
  
  console.log('�� FINAL RESULTS:');
  console.log('================');
  console.log(`✅ Success: ${successCount}`);
  console.log(`❌ Failed: ${failCount}`);
  console.log('');
  
  if (successCount === 1 && failCount === 4) {
    console.log('🎉 Race condition PROTECTED!');
    console.log('   Only 1 request succeeded as expected.');
    console.log('   Database row-level lock is working correctly.');
  } else if (successCount > 1) {
    console.log('�� Race condition DETECTED!');
    console.log('   Multiple requests succeeded - this is a serious problem!');
    console.log('   Database locking is not working properly.');
  } else if (successCount === 0) {
    console.log('⚠️ All requests failed.');
    console.log('   Check if your backend is running and database is accessible.');
  } else {
    console.log('🤔 Unexpected result.');
    console.log('   Check your test setup and database state.');
  }
  
  // Hiển thị chi tiết từng request
  console.log('\n📋 DETAILED RESULTS:');
  console.log('====================');
  results.forEach(result => {
    if (result.success) {
      console.log(`Request ${result.requestId}: ✅ SUCCESS - Order ${result.data.data.orderId}`);
    } else {
      console.log(`Request ${result.requestId}: ❌ FAILED - ${result.error.message || result.error}`);
    }
  });
}

// Test function với error handling
async function runTest() {
  try {
    await testRaceCondition();
  } catch (error) {
    console.error('💥 Test execution failed:', error.message);
    console.log('\n🔧 Troubleshooting tips:');
    console.log('1. Make sure your backend is running on http://localhost:3000');
    console.log('2. Check if database is accessible');
    console.log('3. Verify that tickets with ID 1 and 2 exist');
    console.log('4. Check if event with ID 8 exists');
    console.log('5. Ensure Redis is running and accessible');
  }
}

// Chạy test
runTest();