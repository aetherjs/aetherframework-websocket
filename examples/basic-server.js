/**
 * @file Basic WebSocket Server Example - Final Version
 */

import { WebSocketFactory } from '../index.js';

async function main() {
  try {
    // Create WebSocket factory instance
    const factory = new WebSocketFactory({
      driver: 'http', // Use HTTP upgrade driver
      port: process.env.WS_PORT || 8080,
      host: process.env.WS_HOST || '0.0.0.0',
      maxPayload: 1024 * 1024, // 1MB
      pingInterval: 30000, // 30 seconds heartbeat
      pingTimeout: 10000 // 10 seconds timeout
    });

    // Create server
    const server = await factory.createServer();
    
    console.log('✅ WebSocket server starting...');
    
    // Listen for connection events
    factory.on('connection', (connection) => {
      console.log(`🔗 Client connected: ${connection.id} from ${connection.remoteAddress || 'unknown'}`);
      
      // Send welcome message
      connection.send(JSON.stringify({
        type: 'welcome',
        message: 'Connected to WebSocket server',
        connectionId: connection.id,
        timestamp: Date.now()
      }));
      
      // Listen for message events
      connection.on('message', (data, isBinary) => {
        const message = isBinary ? '[Binary Data]' : data.toString();
        console.log(`📨 Received from ${connection.id}: ${message}`);
        
        // Echo back the message
        connection.send(`Echo: ${message}`);
      });
      
      // Listen for close events
      connection.on('close', (code, reason) => {
        console.log(`❌ Client disconnected: ${connection.id}, code: ${code}, reason: ${reason}`);
      });
      
      // Listen for error events
      connection.on('error', (error) => {
        console.error(`⚠️ Connection error for ${connection.id}:`, error);
      });
    });
    
    // Listen for server listening event
    factory.on('server:listening', (address) => {
      console.log(`🚀 Server listening on ws://${address.host}:${address.port}`);
      console.log('📡 Waiting for connections...');
      console.log('🛑 Press Ctrl+C to stop the server');
    });
    
    // Listen for server error events
    factory.on('error', (error) => {
      console.error('💥 Server error:', error);
    });
    
    // Graceful shutdown handling
    process.on('SIGINT', async () => {
      console.log('\n🔄 Shutting down WebSocket server...');
      try {
        await factory.close();
        console.log('✅ Server closed successfully');
        process.exit(0);
      } catch (error) {
        console.error('❌ Error closing server:', error);
        process.exit(1);
      }
    });
    
    // Keep process running
    process.on('SIGTERM', async () => {
      console.log('\n🔄 Received SIGTERM, shutting down...');
      await factory.close();
      process.exit(0);
    });
    
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Start the server
main();
