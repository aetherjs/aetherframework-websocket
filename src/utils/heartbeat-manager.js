/**
 * @license MIT
 * Copyright (c) 2026-present AetherFramework Contributors.
 * SPDX-License-Identifier: MIT
 * @module @aetherframework/src/utils/heartbeat-manager
 */

class HeartbeatManager {
  constructor(options = {}) {
    this.interval = options.interval || 30000; // ms
    this.timeout = options.timeout || 5000; // ms to wait for pong
    this.timers = new Map(); // connId -> timerId
    this.isRunning = false;
  }

  /**
   * Start monitoring a connection
   * @param {Object} connection 
   */
  monitor(connection) {
    if (this.timers.has(connection.id)) return;

    const timer = setInterval(() => {
      if (connection.readyState !== 1) {
        this.stop(connection.id);
        return;
      }

      // If we are waiting for a pong and didn't get it
      if (connection.isWaitingForPong) {
        connection.terminate();
        this.stop(connection.id);
        return;
      }

      // Send Ping
      connection.isWaitingForPong = true;
      connection.ping();
      
      // Set timeout for Pong
      const timeoutTimer = setTimeout(() => {
        if (connection.isWaitingForPong) {
          connection.terminate();
          this.stop(connection.id);
        }
      }, this.timeout);
      
      // Store timeout ID to clear it when pong arrives
      connection.pongTimeout = timeoutTimer;

    }, this.interval);

    this.timers.set(connection.id, timer);
  }

  /**
   * Handle Pong received
   * @param {Object} connection 
   */
  acknowledge(connection) {
    connection.isWaitingForPong = false;
    if (connection.pongTimeout) {
      clearTimeout(connection.pongTimeout);
      connection.pongTimeout = null;
    }
  }

  /**
   * Stop monitoring
   * @param {string} connId 
   */
  stop(connId) {
    const timer = this.timers.get(connId);
    if (timer) {
      clearInterval(timer);
      this.timers.delete(connId);
    }
  }

  /**
   * Cleanup all
   */
  shutdown() {
    for (const timer of this.timers.values()) {
      clearInterval(timer);
    }
    this.timers.clear();
  }
}

export default HeartbeatManager;
