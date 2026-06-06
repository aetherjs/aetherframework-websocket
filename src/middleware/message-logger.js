/**
 * @license MIT
 * Copyright (c) 2026-present AetherFramework Contributors.
 * SPDX-License-Identifier: MIT
 * @module @aetherframework/src/middleware/message-logger
 */

class MessageLogger {
  constructor(options = {}) {
    this.options = {
      level: options.level || 'info', // 'debug', 'info', 'warn', 'error'
      format: options.format || 'json', // 'json', 'text', 'simple'
      maxMessageLength: options.maxMessageLength || 1000,
      logConnect: options.logConnect !== false,
      logDisconnect: options.logDisconnect !== false,
      logMessages: options.logMessages !== false,
      logErrors: options.logErrors !== false,
      excludeMessages: options.excludeMessages || [],
      includeMessages: options.includeMessages || null,
      timestamp: options.timestamp !== false,
      ...options
    };
    
    this.loggers = {
      debug: console.debug || console.log,
      info: console.info || console.log,
      warn: console.warn || console.log,
      error: console.error || console.log
    };
  }
  
  /**
   * Message logging middleware function
   * @returns {Function} Middleware function
   */
  middleware() {
    return async (connection, next) => {
      const connectionId = connection.id;
      const remoteAddress = connection.remoteAddress || 'unknown';
      const timestamp = new Date().toISOString();
      
      // Log connection
      if (this.options.logConnect) {
        this._log('info', {
          type: 'connect',
          connectionId,
          remoteAddress,
          timestamp,
          protocol: connection.protocol,
          headers: this._sanitizeHeaders(connection.headers)
        });
      }
      
      // Override send to log outgoing messages
      const originalSend = connection.send;
      connection.send = (data, options = {}) => {
        const result = originalSend.call(connection, data, options);
        
        if (result && this.options.logMessages && this._shouldLogMessage(data, 'outgoing')) {
          this._logMessage('outgoing', connectionId, data, options);
        }
        
        return result;
      };
      
      // Listen for incoming messages
      connection.on('message', (message, isBinary) => {
        if (this.options.logMessages && this._shouldLogMessage(message, 'incoming')) {
          this._logMessage('incoming', connectionId, message, { isBinary });
        }
      });
      
      // Listen for errors
      connection.on('error', (error) => {
        if (this.options.logErrors) {
          this._log('error', {
            type: 'error',
            connectionId,
            remoteAddress,
            timestamp: new Date().toISOString(),
            error: error.message || String(error),
            stack: error.stack
          });
        }
      });
      
      // Listen for disconnection
      connection.on('close', (code, reason) => {
        if (this.options.logDisconnect) {
          this._log('info', {
            type: 'disconnect',
            connectionId,
            remoteAddress,
            timestamp: new Date().toISOString(),
            code,
            reason,
            duration: Date.now() - connection.createdAt
          });
        }
      });
      
      next();
    };
  }
  
  /**
   * Log a message
   * @param {string} direction - 'incoming' or 'outgoing'
   * @param {string} connectionId - Connection ID
   * @param {any} message - Message content
   * @param {Object} metadata - Additional metadata
   * @private
   */
  _logMessage(direction, connectionId, message, metadata = {}) {
    const logEntry = {
      type: 'message',
      direction,
      connectionId,
      timestamp: new Date().toISOString(),
      message: this._formatMessage(message),
      size: this._getMessageSize(message),
      ...metadata
    };
    
    this._log('debug', logEntry);
  }
  
  /**
   * Format message for logging
   * @param {any} message - Message to format
   * @returns {any} Formatted message
   * @private
   */
  _formatMessage(message) {
    if (Buffer.isBuffer(message)) {
      return `<Buffer ${message.length} bytes>`;
    }
    
    if (typeof message === 'string') {
      if (message.length > this.options.maxMessageLength) {
        return message.substring(0, this.options.maxMessageLength) + '...';
      }
      return message;
    }
    
    if (typeof message === 'object') {
      try {
        const str = JSON.stringify(message);
        if (str.length > this.options.maxMessageLength) {
          return str.substring(0, this.options.maxMessageLength) + '...';
        }
        return JSON.parse(str); // Return parsed to maintain object structure
      } catch {
        return '[Circular or non-serializable object]';
      }
    }
    
    return String(message);
  }
  
  /**
   * Get message size in bytes
   * @param {any} message - Message
   * @returns {number} Size in bytes
   * @private
   */
  _getMessageSize(message) {
    if (Buffer.isBuffer(message)) {
      return message.length;
    }
    
    if (typeof message === 'string') {
      return Buffer.byteLength(message, 'utf8');
    }
    
    if (typeof message === 'object') {
      try {
        return Buffer.byteLength(JSON.stringify(message), 'utf8');
      } catch {
        return 0;
      }
    }
    
    return Buffer.byteLength(String(message), 'utf8');
  }
  
  /**
   * Check if a message should be logged
   * @param {any} message - Message content
   * @param {string} direction - Message direction
   * @returns {boolean} Whether to log the message
   * @private
   */
  _shouldLogMessage(message, direction) {
    // Check exclude list
    if (this.options.excludeMessages.length > 0) {
      const messageStr = typeof message === 'string' ? message : JSON.stringify(message);
      for (const pattern of this.options.excludeMessages) {
        if (typeof pattern === 'string' && messageStr.includes(pattern)) {
          return false;
        }
        if (pattern instanceof RegExp && pattern.test(messageStr)) {
          return false;
        }
      }
    }
    
    // Check include list (if specified)
    if (this.options.includeMessages && this.options.includeMessages.length > 0) {
      const messageStr = typeof message === 'string' ? message : JSON.stringify(message);
      for (const pattern of this.options.includeMessages) {
        if (typeof pattern === 'string' && messageStr.includes(pattern)) {
          return true;
        }
        if (pattern instanceof RegExp && pattern.test(messageStr)) {
          return true;
        }
      }
      return false;
    }
    
    return true;
  }
  
  /**
   * Sanitize headers for logging
   * @param {Object} headers - HTTP headers
   * @returns {Object} Sanitized headers
   * @private
   */
  _sanitizeHeaders(headers) {
    if (!headers) return {};
    
    const sanitized = { ...headers };
    
    // Remove sensitive headers
    const sensitiveHeaders = [
      'authorization',
      'cookie',
      'set-cookie',
      'proxy-authorization',
      'x-api-key',
      'x-auth-token'
    ];
    
    sensitiveHeaders.forEach(header => {
      if (sanitized[header]) {
        sanitized[header] = '[REDACTED]';
      }
      if (sanitized[header.toLowerCase()]) {
        sanitized[header.toLowerCase()] = '[REDACTED]';
      }
    });
    
    return sanitized;
  }
  
  /**
   * Log with specified level
   * @param {string} level - Log level
   * @param {Object} data - Log data
   * @private
   */
  _log(level, data) {
    const logger = this.loggers[level];
    if (!logger || !this._shouldLogLevel(level)) return;
    
    const formatted = this._formatLogEntry(data);
    logger(formatted);
  }
  
  /**
   * Format log entry based on format option
   * @param {Object} data - Log data
   * @returns {string} Formatted log entry
   * @private
   */
  _formatLogEntry(data) {
    switch (this.options.format) {
      case 'json':
        return JSON.stringify(data, null, 2);
      
      case 'text':
        const timestamp = this.options.timestamp ? `[${data.timestamp || new Date().toISOString()}] ` : '';
        const type = data.type ? `[${data.type.toUpperCase()}] ` : '';
        const connection = data.connectionId ? `[${data.connectionId.substring(0, 8)}] ` : '';
        const message = data.message ? `: ${typeof data.message === 'object' ? JSON.stringify(data.message) : data.message}` : '';
        return `${timestamp}${type}${connection}${message}`;
      
      case 'simple':
      default:
        return `${data.type || 'log'}: ${data.message || JSON.stringify(data)}`;
    }
  }
  
  /**
   * Check if level should be logged
   * @param {string} level - Log level to check
   * @returns {boolean} Whether to log at this level
   * @private
   */
  _shouldLogLevel(level) {
    const levels = ['debug', 'info', 'warn', 'error'];
    const currentLevelIndex = levels.indexOf(this.options.level);
    const checkLevelIndex = levels.indexOf(level);
    
    return checkLevelIndex >= currentLevelIndex;
  }
  
  /**
   * Get logging statistics
   * @returns {Object} Logging statistics
   */
  getStats() {
    return {
      options: this.options,
      timestamp: new Date().toISOString()
    };
  }
}

export default MessageLogger;
