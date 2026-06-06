/**
 * @license MIT
 * Copyright (c) 2026-present AetherFramework Contributors.
 * SPDX-License-Identifier: MIT
 * @module @aetherframework/src/utils/connection-pool
 */


class ConnectionPool {
  constructor(factory, options = {}) {
    this.factory = factory; // Function to create new connections
    this.maxSize = options.maxSize || 10;
    this.acquireTimeout = options.acquireTimeout || 5000;
    
    this.available = [];
    this.inUse = new Set();
    this.waitingQueue = [];
  }

  /**
   * Acquire a connection from the pool
   * @returns {Promise<Object>}
   */
  async acquire() {
    // Try to get an available healthy connection
    while (this.available.length > 0) {
      const conn = this.available.pop();
      if (conn.readyState === 1) {
        this.inUse.add(conn);
        return conn;
      }
      // If dead, just discard and try next
    }

    // If pool not full, create new
    if (this.inUse.size + this.available.length < this.maxSize) {
      const conn = await this.factory();
      this.inUse.add(conn);
      return conn;
    }

    // Wait for a connection to be released
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Connection pool acquisition timeout'));
      }, this.acquireTimeout);

      this.waitingQueue.push({ resolve, reject, timeout });
    });
  }

  /**
   * Release a connection back to the pool
   * @param {Object} conn 
   */
  release(conn) {
    this.inUse.delete(conn);

    // If there are waiters, give it to them
    if (this.waitingQueue.length > 0) {
      const { resolve, timeout } = this.waitingQueue.shift();
      clearTimeout(timeout);
      this.inUse.add(conn);
      resolve(conn);
      return;
    }

    // Otherwise put back in available if healthy
    if (conn.readyState === 1) {
      this.available.push(conn);
    }
  }

  /**
   * Close all connections
   */
  async drain() {
    const closePromises = [];
    
    for (const conn of this.available) {
      closePromises.push(conn.close());
    }
    for (const conn of this.inUse) {
      closePromises.push(conn.close());
    }
    
    this.available = [];
    this.inUse.clear();
    
    // Reject all waiters
    for (const { reject, timeout } of this.waitingQueue) {
      clearTimeout(timeout);
      reject(new Error('Pool drained'));
    }
    this.waitingQueue = [];

    await Promise.all(closePromises);
  }
  
  getStats() {
    return {
      available: this.available.length,
      inUse: this.inUse.size,
      waiting: this.waitingQueue.length,
      maxSize: this.maxSize
    };
  }
}

export default ConnectionPool;
