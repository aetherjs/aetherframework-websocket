/**
 * @file Realtime API Example with Auth and Rate Limiting
 */

import { WebSocketFactory } from '../index.js';
import AuthMiddleware from '../src/middleware/auth-middleware.js';
import RateLimiter from '../src/middleware/rate-limiter.js';

async function main() {
  // Create WebSocket factory instance with HTTP driver
  const factory = new WebSocketFactory({
    driver: 'http',
    port: 4000
  });

  // Create authentication middleware instance
  const auth = new AuthMiddleware({
    verify: async (token) => {
      // Mock token verification logic
      // In production, replace with actual JWT or OAuth verification
      return token === 'secret-token' ? { userId: 'user_123' } : null;
    }
  });

  // Create rate limiter middleware instance
  const limiter = new RateLimiter({
    windowMs: 10000, // Time window in milliseconds (10 seconds)
    max: 50 // Maximum requests per window
  });

  // Create WebSocket server
  const server = await factory.createServer();

  // Listen for connection events
  factory.on('connection', (ws) => {
    // Chain middlewares: auth -> rate limiter -> connection handler
    auth.middleware()(ws, () => {
      limiter.middleware()(ws, () => {
        console.log(`Authenticated user connected: ${ws.user?.userId}`);
        
        // Listen for message events
        ws.on('message', (data) => {
          // Echo back with status confirmation
          ws.send(JSON.stringify({ 
            status: 'ok', 
            received: data,
            timestamp: Date.now()
          }));
        });

        // Listen for close events
        ws.on('close', (code, reason) => {
          console.log(`User ${ws.user?.userId} disconnected: ${code} - ${reason}`);
        });

        // Listen for error events
        ws.on('error', (error) => {
          console.error(`Connection error for user ${ws.user?.userId}:`, error);
        });
      });
    });
  });

  // Listen for server listening event
  factory.on('server:listening', (address) => {
    console.log(`Secure Realtime API listening on ws://${address.host}:${address.port}`);
    console.log('🔒 Authentication required: Send token in connection header');
    console.log('⏱️ Rate limiting: 50 requests per 10 seconds');
    console.log('🛑 Press Ctrl+C to stop the server');
  });

  // Listen for server error events
  factory.on('error', (error) => {
    console.error('Server error:', error);
  });

  // Graceful shutdown handling
  process.on('SIGINT', async () => {
    console.log('\nShutting down Realtime API server...');
    try {
      await factory.close();
      console.log('Server closed successfully');
      process.exit(0);
    } catch (error) {
      console.error('Error closing server:', error);
      process.exit(1);
    }
  });

  process.on('SIGTERM', async () => {
    console.log('\nReceived SIGTERM, shutting down...');
    await factory.close();
    process.exit(0);
  });
}

// Start the server
main().catch(console.error);
