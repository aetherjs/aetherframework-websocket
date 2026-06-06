/**
 * @license MIT
 * Copyright (c) 2026-present AetherFramework Contributors.
 * SPDX-License-Identifier: MIT
 * @module @aetherframework/src/core/HandshakeHandler
 */


import crypto from 'crypto';

class HandshakeHandler {
  static GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

  /**
   * Parse HTTP headers from raw buffer
   * @param {Buffer} buffer 
   * @returns {Object|null} Parsed request or null if incomplete
   */
  static parseRequest(buffer) {
    const str = buffer.toString('utf8');
    const endOfHeaders = str.indexOf('\r\n\r\n');
    
    if (endOfHeaders === -1) return null;

    const lines = str.slice(0, endOfHeaders).split('\r\n');
    const requestLine = lines;
    const headers = {};

    // Parse method and path
    const [method, path] = requestLine.split(' ');
    
    // Parse headers
    for (let i = 1; i < lines.length; i++) {
      const index = lines[i].indexOf(':');
      if (index > 0) {
        const key = lines[i].slice(0, index).trim().toLowerCase();
        const value = lines[i].slice(index + 1).trim();
        headers[key] = value;
      }
    }

    return {
      method,
      path,
      headers,
      rawHeaderSize: endOfHeaders + 4
    };
  }

  /**
   * Validate WebSocket upgrade request
   * @param {Object} request 
   * @returns {boolean}
   */
  static isValidUpgrade(request) {
    return (
      request.method === 'GET' &&
      request.headers['upgrade']?.toLowerCase() === 'websocket' &&
      request.headers['connection']?.toLowerCase().includes('upgrade') &&
      request.headers['sec-websocket-key'] &&
      request.headers['sec-websocket-version'] === '13'
    );
  }

  /**
   * Generate handshake response headers
   * @param {string} key - Sec-WebSocket-Key from client
   * @param {string} protocol - Optional subprotocol
   * @returns {Buffer} Response headers
   */
  static createResponse(key, protocol = null) {
    const accept = crypto
      .createHash('sha1')
      .update(key + this.GUID)
      .digest('base64');

    let response = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`
    ];

    if (protocol) {
      response.push(`Sec-WebSocket-Protocol: ${protocol}`);
    }

    response.push('', ''); // Empty line to end headers
    return Buffer.from(response.join('\r\n'), 'utf8');
  }
}

export default HandshakeHandler;
