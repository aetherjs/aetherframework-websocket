/**
 * @file client-test.js - Native WebSocket Stress Test Client
 * @description Uses Node.js built-in WebSocket (no 'ws' package required)
 */

// No import needed! Node.js 18+ has global WebSocket
const URL = 'ws://localhost:8081';

console.log('🚀 Starting stress test client using native WebSocket...');

const ws = new WebSocket(URL);

ws.onopen = () => {
  console.log('✅ Connected to server!');
  
  // 1. Request initial stats
  ws.send(JSON.stringify({ type: 'stats_request' }));
  
  // 2. Start stress test sequence
  // Sending 1000 messages with 512 bytes payload, no delay
  console.log('📤 Sending stress test command (1000 iterations)...');
  ws.send(JSON.stringify({
    type: 'stress_test',
    iterations: 1000,
    delay: 0,
    payloadSize: 512
  }));
};

ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  
  if (data.type === 'stats_response') {
    console.log('📊 Server Stats Received:', {
      activeConnections: data.stats.connections.active,
      totalMessages: data.stats.messages.received
    });
  } 
  else if (data.type === 'stress_test_complete') {
    console.log('\n🏁 ===== STRESS TEST COMPLETE =====');
    console.log(`⚡ Speed: ${data.messagesPerSecond} msgs/sec`);
    console.log(`⏱️ Duration: ${data.duration} ms`);
    console.log(`📦 Total Iterations: ${data.iterations}`);
    console.log('==================================\n');
    
    // Close connection after test
    ws.close();
  }
};

ws.onerror = (error) => {
  console.error('❌ WebSocket Error:', error.message);
};

ws.onclose = () => {
  console.log('🔌 Connection closed.');
  process.exit(0);
};
