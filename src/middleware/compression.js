/**
 * @license MIT
 * Copyright (c) 2026-present AetherFramework Contributors.
 * SPDX-License-Identifier: MIT
 * @module @aetherframework/src/middleware/compression
 */

import { createDeflate, createInflate, constants } from 'zlib';

class Compression {
  constructor(options = {}) {
    this.options = {
      level: options.level || constants.Z_DEFAULT_COMPRESSION,
      memLevel: options.memLevel || 8,
      chunkSize: options.chunkSize || 1024 * 16,
      windowBits: options.windowBits || 15,
      threshold: options.threshold || 1024, // Minimum size to compress
      ...options
    };
    
    this.compressionEnabled = new Map(); // connectionId -> boolean
  }
  
  /**
   * Compression middleware function
   * @returns {Function} Middleware function
   */
  middleware() {
    return async (connection, next) => {
      // Check if compression is supported and enabled
      const extensions = connection.headers['sec-websocket-extensions'];
      if (extensions && extensions.includes('permessage-deflate')) {
        this.compressionEnabled.set(connection.id, true);
        connection.supportsCompression = true;
      }
      
      // Override send method to add compression
      const originalSend = connection.send;
      connection.send = (data, options = {}) => {
        return this._sendCompressed(connection, data, options, originalSend);
      };
      
      // Override binary send method
      const originalSendBinary = connection.sendBinary;
      if (originalSendBinary) {
        connection.sendBinary = (data) => {
          return this._sendCompressed(connection, data, { binary: true }, originalSendBinary);
        };
      }
      
      next();
    };
  }
  
  /**
   * Send compressed data
   * @param {Object} connection - WebSocket connection
   * @param {string|Buffer} data - Data to send
   * @param {Object} options - Send options
   * @param {Function} originalSend - Original send function
   * @returns {boolean} Success status
   * @private
   */
  _sendCompressed(connection, data, options, originalSend) {
    // Check if compression should be used
    if (!this.compressionEnabled.get(connection.id) || 
        (typeof data === 'string' && data.length < this.options.threshold) ||
        (Buffer.isBuffer(data) && data.length < this.options.threshold)) {
      return originalSend.call(connection, data, options);
    }
    
    try {
      const isBinary = options.binary || Buffer.isBuffer(data);
      const input = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
      
      // Compress the data
      const compressed = this._compress(input);
      
      // Send with compression flag
      return originalSend.call(connection, compressed, {
        ...options,
        compressed: true,
        originalSize: input.length,
        compressedSize: compressed.length
      });
    } catch (error) {
      // Fall back to uncompressed
      console.warn('Compression failed, falling back to uncompressed:', error.message);
      return originalSend.call(connection, data, options);
    }
  }
  
  /**
   * Compress data using DEFLATE
   * @param {Buffer} data - Data to compress
   * @returns {Buffer} Compressed data
   * @private
   */
  _compress(data) {
    return new Promise((resolve, reject) => {
      const deflate = createDeflate({
        level: this.options.level,
        memLevel: this.options.memLevel,
        chunkSize: this.options.chunkSize,
        windowBits: this.options.windowBits
      });
      
      const chunks = [];
      deflate.on('data', (chunk) => chunks.push(chunk));
      deflate.on('end', () => resolve(Buffer.concat(chunks)));
      deflate.on('error', reject);
      
      deflate.write(data);
      deflate.end();
    });
  }
  
  /**
   * Decompress data
   * @param {Buffer} data - Compressed data
   * @returns {Buffer} Decompressed data
   * @private
   */
  _decompress(data) {
    return new Promise((resolve, reject) => {
      const inflate = createInflate({
        chunkSize: this.options.chunkSize,
        windowBits: this.options.windowBits
      });
      
      const chunks = [];
      inflate.on('data', (chunk) => chunks.push(chunk));
      inflate.on('end', () => resolve(Buffer.concat(chunks)));
      inflate.on('error', reject);
      
      inflate.write(data);
      inflate.end();
    });
  }
  
  /**
   * Handle incoming compressed message
   * @param {Object} connection - WebSocket connection
   * @param {Buffer} data - Compressed data
   * @param {boolean} isBinary - Whether data is binary
   * @returns {Promise<Buffer|string>} Decompressed data
   */
  async handleIncoming(connection, data, isBinary) {
    if (!this.compressionEnabled.get(connection.id)) {
      return isBinary ? data : data.toString('utf8');
    }
    
    try {
      const decompressed = await this._decompress(data);
      return isBinary ? decompressed : decompressed.toString('utf8');
    } catch (error) {
      console.warn('Decompression failed:', error.message);
      return isBinary ? data : data.toString('utf8');
    }
  }
  
  /**
   * Enable compression for a connection
   * @param {string} connectionId - Connection ID
   */
  enableForConnection(connectionId) {
    this.compressionEnabled.set(connectionId, true);
  }
  
  /**
   * Disable compression for a connection
   * @param {string} connectionId - Connection ID
   */
  disableForConnection(connectionId) {
    this.compressionEnabled.set(connectionId, false);
  }
  
  /**
   * Get compression statistics
   * @returns {Object} Compression statistics
   */
  getStats() {
    const enabledConnections = Array.from(this.compressionEnabled.values())
      .filter(enabled => enabled).length;
    
    return {
      enabledConnections,
      totalConnections: this.compressionEnabled.size,
      options: this.options
    };
  }
}

export default Compression;
