/**
 * @license MIT
 * Copyright (c) 2026-present AetherFramework Contributors.
 * SPDX-License-Identifier: MIT
 * @module @aetherframework/src/middleware/rate-limiter
 */

class RateLimiter {
  constructor(options = {}) {
    this.options = {
      windowMs: options.windowMs || 60000, // 1 minute window
      max: options.max || 100, // Max requests per window
      message: options.message || 'Rate limit exceeded',
      statusCode: options.statusCode || 429,
      skipFailedRequests: options.skipFailedRequests || false,
      skipSuccessfulRequests: options.skipSuccessfulRequests || false,
      keyGenerator: options.keyGenerator || ((connection) => connection.id),
      skip: options.skip || (() => false),
      ...options
    };
    
    this.store = new Map(); // key -> { count: number, resetTime: number }
    this.cleanupInterval = setInterval(() => this._cleanup(), this.options.windowMs);
  }
  
  /**
   * Rate limiting middleware function
   * @returns {Function} Middleware function
   */
  middleware() {
    return async (connection, next) => {
      // Skip if configured
      if (this.options.skip(connection)) {
        return next();
      }
      
      const key = this.options.keyGenerator(connection);
      const now = Date.now();
      
      // Get or create rate limit info
      let info = this.store.get(key);
      if (!info || info.resetTime < now) {
        info = {
          count: 0,
          resetTime: now + this.options.windowMs
        };
        this.store.set(key, info);
      }
      
      // Check rate limit
      if (info.count >= this.options.max) {
        const retryAfter = Math.ceil((info.resetTime - now) / 1000);
        
        connection.sendJSON({
          type: 'error',
          code: this.options.statusCode,
          message: this.options.message,
          retryAfter
        });
        
        if (this.options.statusCode === 429) {
          connection.close(1008, 'Rate limit exceeded');
        }
        
        return; // Stop further processing
      }
      
      // Increment counter
      info.count++;
      
      // Add rate limit headers to response
      connection.rateLimit = {
        limit: this.options.max,
        remaining: this.options.max - info.count,
        reset: info.resetTime
      };
      
      next();
    };
  }
  
  /**
   * Clean up expired rate limit records
   * @private
   */
  _cleanup() {
    const now = Date.now();
    for (const [key, info] of this.store.entries()) {
      if (info.resetTime < now) {
        this.store.delete(key);
      }
    }
  }
  
  /**
   * Reset rate limit for a specific key
   * @param {string} key - Rate limit key
   */
  resetKey(key) {
    this.store.delete(key);
  }
  
  /**
   * Reset all rate limits
   */
  resetAll() {
    this.store.clear();
  }
  
  /**
   * Get rate limit info for a key
   * @param {string} key - Rate limit key
   * @returns {Object|null} Rate limit information
   */
  getInfo(key) {
    const info = this.store.get(key);
    if (!info) return null;
    
    const now = Date.now();
    if (info.resetTime < now) return null;
    
    return {
      limit: this.options.max,
      remaining: this.options.max - info.count,
      reset: info.resetTime,
      windowMs: this.options.windowMs
    };
  }
  
  /**
   * Destroy the rate limiter
   */
  destroy() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    this.store.clear();
  }
}

export default RateLimiter;
