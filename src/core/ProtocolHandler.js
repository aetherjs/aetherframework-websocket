/**
 * @license MIT
 * Copyright (c) 2026-present AetherFramework Contributors.
 * SPDX-License-Identifier: MIT
 * @module @aetherframework/src/core/ProtocolHandler
 */


class ProtocolHandler {
  constructor(options = {}) {
    this.options = {
      supportedProtocols: options.supportedProtocols || [],
      maxMessageSize: options.maxMessageSize || 1024 * 1024, // 1MB
      autoPing: options.autoPing !== false,
      pingInterval: options.pingInterval || 30000,
      pingTimeout: options.pingTimeout || 10000,
      ...options
    };
    
    this.messageHandlers = new Map();
    this.protocols = new Set(this.options.supportedProtocols);
  }
  
  /**
   * Handle WebSocket handshake protocol negotiation
   * @param {Object} request - HTTP request object
   * @returns {string|null} Selected protocol or null
   */
  negotiateProtocol(request) {
    const clientProtocols = request.headers['sec-websocket-protocol'];
    if (!clientProtocols) return null;
    
    const requestedProtocols = clientProtocols.split(',').map(p => p.trim());
    
    // Find first matching protocol
    for (const protocol of requestedProtocols) {
      if (this.protocols.has(protocol)) {
        return protocol;
      }
    }
    
    return null;
  }
  
  /**
   * Register message handler for specific protocol
   * @param {string} protocol - Protocol name
   * @param {Function} handler - Message handler function
   */
  registerHandler(protocol, handler) {
    this.messageHandlers.set(protocol, handler);
  }
  
  /**
   * Process incoming WebSocket message
   * @param {Object} connection - WebSocket connection
   * @param {Buffer|string} message - Raw message
   * @param {boolean} isBinary - Whether message is binary
   * @returns {Promise<any>} Processing result
   */
  async processMessage(connection, message, isBinary = false) {
    const protocol = connection.protocol;
    const handler = this.messageHandlers.get(protocol) || this.messageHandlers.get('*');
    
    if (!handler) {
      throw new Error(`No handler registered for protocol: ${protocol}`);
    }
    
    // Validate message size
    const messageSize = isBinary ? message.length : Buffer.byteLength(message);
    if (messageSize > this.options.maxMessageSize) {
      throw new Error(`Message size ${messageSize} exceeds maximum ${this.options.maxMessageSize}`);
    }
    
    // Parse message based on protocol
    let parsedMessage;
    if (protocol === 'json') {
      try {
        parsedMessage = JSON.parse(message.toString());
      } catch (error) {
        throw new Error(`Invalid JSON: ${error.message}`);
      }
    } else if (protocol === 'binary') {
      parsedMessage = message;
    } else {
      parsedMessage = message.toString();
    }
    
    // Execute handler
    return await handler(connection, parsedMessage, isBinary);
  }
  
  /**
   * Handle ping/pong heartbeat
   * @param {Object} connection - WebSocket connection
   * @param {Buffer} data - Ping data
   * @returns {Buffer} Pong response
   */
  handlePing(connection, data) {
    connection.lastPingTime = Date.now();
    return data; // Echo back the same data for pong
  }
  
  /**
   * Handle pong response
   * @param {Object} connection - WebSocket connection
   * @param {Buffer} data - Pong data
   */
  handlePong(connection, data) {
    connection.lastPongTime = Date.now();
    connection.isAlive = true;
  }
  
  /**
   * Handle close frame
   * @param {Object} connection - WebSocket connection
   * @param {number} code - Close code
   * @param {string} reason - Close reason
   * @returns {Object} Close response
   */
  handleClose(connection, code, reason) {
    const validCodes = [
      1000, 1001, 1002, 1003, 1007, 1008, 1009, 1010, 1011,
      3000, 3999, 4000, 4999
    ];
    
    if (!validCodes.includes(code)) {
      code = 1002; // Protocol error
    }
    
    return {
      code,
      reason: reason || this.getCloseReason(code)
    };
  }
  
  /**
   * Get human-readable close reason
   * @param {number} code - Close code
   * @returns {string} Reason description
   */
  getCloseReason(code) {
    const reasons = {
      1000: 'Normal closure',
      1001: 'Going away',
      1002: 'Protocol error',
      1003: 'Unsupported data',
      1007: 'Invalid frame payload data',
      1008: 'Policy violation',
      1009: 'Message too big',
      1010: 'Mandatory extension',
      1011: 'Internal server error',
      3000: 'Custom code start',
      3999: 'Custom code end',
      4000: 'Reserved'
    };
    
    return reasons[code] || 'Unknown reason';
  }
  
  /**
   * Validate WebSocket version
   * @param {string} version - WebSocket version
   * @returns {boolean} Whether version is supported
   */
  validateVersion(version) {
    return version === '13'; // RFC 6455
  }
  
  /**
   * Get protocol statistics
   * @returns {Object} Statistics object
   */
  getStats() {
    return {
      supportedProtocols: Array.from(this.protocols),
      registeredHandlers: this.messageHandlers.size,
      maxMessageSize: this.options.maxMessageSize,
      autoPing: this.options.autoPing,
      pingInterval: this.options.pingInterval,
      pingTimeout: this.options.pingTimeout
    };
  }
}

export default ProtocolHandler;
