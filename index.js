/**
 * @license MIT
 * Copyright (c) 2026-present AetherFramework Contributors.
 * SPDX-License-Identifier: MIT
 * @module @aetherframework/index
 */


import WebSocketFactory from './src/core/WebSocketFactory.js';
import ConfigLoader from './src/utils/config-loader.js';

/**
 * Create a WebSocket factory instance
 * @param {Object} options - Configuration options
 * @returns {WebSocketFactory} Factory instance
 */
export function createWebSocketFactory(options = {}) {
  // Load environment configuration
  const config = ConfigLoader.load(options);
  return new WebSocketFactory(config);
}

/**
 * Create a WebSocket server
 * @param {Object} options - Server options
 * @returns {Promise<Object>} WebSocket server instance
 */
export async function createServer(options = {}) {
  const factory = createWebSocketFactory(options);
  return await factory.createServer();
}

/**
 * Create a WebSocket client
 * @param {string} url - WebSocket URL
 * @param {Object} options - Client options
 * @returns {Promise<Object>} WebSocket client instance
 */
export async function createClient(url, options = {}) {
  const factory = createWebSocketFactory(options);
  return await factory.createClient(url);
}

// Export core components
export { default as WebSocketFactory } from './src/core/WebSocketFactory.js';
export { default as ConnectionManager } from './src/core/ConnectionManager.js';
export { default as FrameParser } from './src/core/FrameParser.js';
export { default as ProtocolHandler } from './src/core/ProtocolHandler.js';

// Export middleware
export { default as AuthMiddleware } from './src/middleware/auth-middleware.js';
export { default as RateLimiter } from './src/middleware/rate-limiter.js';
export { default as Compression } from './src/middleware/compression.js';

// Export utilities
export { default as ConfigLoader } from './src/utils/config-loader.js';
export { default as HeartbeatManager } from './src/utils/heartbeat-manager.js';

export default createWebSocketFactory;
