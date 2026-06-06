/**
 * @license MIT
 * Copyright (c) 2026-present AetherFramework Contributors.
 * SPDX-License-Identifier: MIT
 * @module @aetherframework/src/core/FrameParser
 */

class FrameParser {
  /**
   * Parse raw buffer data into WebSocket frames
   * @param {Buffer} buffer - Raw incoming data
   * @param {number} maxPayload - Maximum allowed payload size
   * @returns {Object} { frames: Array, remaining: Buffer }
   */
  static parse(buffer, maxPayload = 1024 * 1024) {
    const frames = [];
    let offset = 0;

    while (offset < buffer.length) {
      // Need at least 2 bytes for basic header
      if (buffer.length - offset < 2) break;

      const byte1 = buffer[offset];
      const byte2 = buffer[offset + 1];

      const fin = (byte1 & 0x80) !== 0;
      const opcode = byte1 & 0x0F;
      const mask = (byte2 & 0x80) !== 0;
      let payloadLength = byte2 & 0x7F;

      let headerSize = 2;
      let payloadOffset = offset + 2;

      // Handle extended payload length
      if (payloadLength === 126) {
        if (buffer.length - offset < 4) break;
        payloadLength = buffer.readUInt16BE(offset + 2);
        headerSize += 2;
        payloadOffset += 2;
      } else if (payloadLength === 127) {
        if (buffer.length - offset < 10) break;
        // JavaScript numbers are safe up to 2^53, but WS spec says 2^63
        // We use BigInt for safety then convert if safe, or throw if too large
        const bigLen = buffer.readBigUInt64BE(offset + 2);
        if (bigLen > BigInt(Number.MAX_SAFE_INTEGER)) {
          throw new Error('Payload too large');
        }
        payloadLength = Number(bigLen);
        headerSize += 8;
        payloadOffset += 8;
      }

      // Check payload size limit
      if (payloadLength > maxPayload) {
        throw new Error(`Payload exceeds maximum size: ${payloadLength} > ${maxPayload}`);
      }

      // Handle masking key
      let maskingKey = null;
      if (mask) {
        if (buffer.length - offset < headerSize + 4) break;
        maskingKey = buffer.slice(offset + headerSize, offset + headerSize + 4);
        headerSize += 4;
        payloadOffset += 4;
      }

      // Check if full payload is available
      if (buffer.length - offset < headerSize + payloadLength) break;

      // Extract payload
      let payload = buffer.slice(payloadOffset, payloadOffset + payloadLength);

      // Unmask if necessary
      if (mask && maskingKey) {
        payload = this._unmask(payload, maskingKey);
      }

      frames.push({
        fin,
        opcode,
        mask,
        payloadLength,
        payload
      });

      offset += headerSize + payloadLength;
    }

    return {
      frames,
      remaining: buffer.slice(offset)
    };
  }

  /**
   * Unmask payload using XOR operation
   * @param {Buffer} payload 
   * @param {Buffer} maskingKey 
   * @returns {Buffer} Unmasked payload
   * @private
   */
  static _unmask(payload, maskingKey) {
    const len = payload.length;
    const unmasked = Buffer.allocUnsafe(len);
    
    // Optimized loop for unmasking
    for (let i = 0; i < len; i++) {
      unmasked[i] = payload[i] ^ maskingKey[i % 4];
    }
    
    return unmasked;
  }
}

export default FrameParser;
