/**
 * @license MIT
 * Copyright (c) 2026-present AetherFramework Contributors.
 * SPDX-License-Identifier: MIT
 * @module @aetherframework/src/utils/frame-encoder
 */


class FrameEncoder {
  /**
   * Create a WebSocket frame
   * @param {number} opcode - Operation code (1=text, 2=binary, 8=close, 9=ping, 10=pong)
   * @param {Buffer|string} data - Payload data
   * @param {boolean} fin - FIN bit (default true)
   * @param {boolean} mask - Mask bit (default false for server->client)
   * @returns {Buffer} Encoded frame
   */
  /**
 * Parse a WebSocket frame from buffer
 * @param {Buffer} buffer - Raw WebSocket frame buffer
 * @param {number} maxPayload - Maximum allowed payload size
 * @returns {Object} Parsed frame object
 */
static parse(buffer, maxPayload = 1024 * 1024) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 2) {
    throw new Error('Invalid WebSocket frame: buffer too short or not a buffer');
  }

  let offset = 0;
  
  // Byte 1: FIN + RSV1-3 + Opcode
  const firstByte = buffer[offset++];
  const fin = (firstByte & 0x80) !== 0;
  const rsv1 = (firstByte & 0x40) !== 0;
  const rsv2 = (firstByte & 0x20) !== 0;
  const rsv3 = (firstByte & 0x10) !== 0;
  const opcode = firstByte & 0x0F;

  // Byte 2: Mask + Payload Length
  const secondByte = buffer[offset++];
  const masked = (secondByte & 0x80) !== 0;
  let payloadLength = secondByte & 0x7F;

  // Extended payload length
  if (payloadLength === 126) {
    if (buffer.length < offset + 2) {
      throw new Error('Invalid WebSocket frame: insufficient data for extended length');
    }
    payloadLength = buffer.readUInt16BE(offset);
    offset += 2;
  } else if (payloadLength === 127) {
    if (buffer.length < offset + 8) {
      throw new Error('Invalid WebSocket frame: insufficient data for 64-bit length');
    }
    const bigLength = buffer.readBigUInt64BE(offset);
    if (bigLength > Number.MAX_SAFE_INTEGER) {
      throw new Error('WebSocket frame too large for JavaScript safe integer');
    }
    payloadLength = Number(bigLength);
    offset += 8;
  }

  // Check payload size limit
  if (payloadLength > maxPayload) {
    throw new Error(`Payload exceeds maximum size: ${payloadLength} > ${maxPayload}`);
  }

  // Masking Key
  let maskingKey = null;
  if (masked) {
    if (buffer.length < offset + 4) {
      throw new Error('Invalid WebSocket frame: insufficient data for masking key');
    }
    maskingKey = buffer.slice(offset, offset + 4);
    offset += 4;
  }

  // Payload
  if (buffer.length < offset + payloadLength) {
    throw new Error('Invalid WebSocket frame: insufficient data for payload');
  }

  let payload = buffer.slice(offset, offset + payloadLength);

  // Unmask payload if masked
  if (masked && maskingKey) {
    for (let i = 0; i < payload.length; i++) {
      payload[i] = payload[i]^ maskingKey[i % 4];
    }
  }

  return {
    fin,
    rsv1,
    rsv2,
    rsv3,
    opcode,
    masked,
    payloadLength,
    maskingKey,
    payload,
    totalLength: offset + payloadLength
  };
}

  static encode(opcode, data, fin = true, mask = false) {
    let payload;
    if (typeof data === 'string') {
      payload = Buffer.from(data, 'utf8');
    } else if (Buffer.isBuffer(data)) {
      payload = data;
    } else {
      payload = Buffer.from(String(data));
    }

    const payloadLength = payload.length;
    let headerLength = 2;

    if (payloadLength <= 125) {
      // No extra length bytes
    } else if (payloadLength <= 65535) {
      headerLength += 2;
    } else {
      headerLength += 8;
    }

    if (mask) {
      headerLength += 4;
    }

    const frame = Buffer.allocUnsafe(headerLength + payloadLength);
    let offset = 0;

    // Byte 1: FIN + Opcode
    frame[offset++] = (fin ? 0x80 : 0) | (opcode & 0x0F);

    // Byte 2: Mask + Payload Length
    let lengthByte = mask ? 0x80 : 0;
    if (payloadLength <= 125) {
      lengthByte |= payloadLength;
      frame[offset++] = lengthByte;
    } else if (payloadLength <= 65535) {
      lengthByte |= 126;
      frame[offset++] = lengthByte;
      frame.writeUInt16BE(payloadLength, offset);
      offset += 2;
    } else {
      lengthByte |= 127;
      frame[offset++] = lengthByte;
      // Write 64-bit length (only lower 53 bits safely used in JS usually, but spec allows 64)
      frame.writeBigUInt64BE(BigInt(payloadLength), offset);
      offset += 8;
    }

    // Masking Key (if masked)
    if (mask) {
      const maskingKey = crypto.randomBytes(4);
      frame.set(maskingKey, offset);
      offset += 4;

      // Mask payload
      for (let i = 0; i < payloadLength; i++) {
        frame[offset + i] = payload[i]^ maskingKey[i % 4];
      }
    } else {
      // Copy payload directly
      payload.copy(frame, offset);
    }

    return frame;
  }

  /**
   * Create a Close frame
   * @param {number} code - Status code
   * @param {string} reason - Reason string
   * @returns {Buffer}
   */
  static createCloseFrame(code = 1000, reason = '') {
    const reasonBuf = Buffer.from(reason, 'utf8');
    const payload = Buffer.allocUnsafe(2 + reasonBuf.length);
    payload.writeUInt16BE(code, 0);
    if (reasonBuf.length > 0) {
      reasonBuf.copy(payload, 2);
    }
    return this.encode(0x8, payload);
  }

  /**
   * Create a Ping frame
   * @param {Buffer} data - Optional ping data
   * @returns {Buffer}
   */
  static createPingFrame(data = Buffer.alloc(0)) {
    return this.encode(0x9, data);
  }

  /**
   * Create a Pong frame
   * @param {Buffer} data - Pong data (usually echo of ping)
   * @returns {Buffer}
   */
  static createPongFrame(data = Buffer.alloc(0)) {
    return this.encode(0xA, data);
  }
}

// Import crypto dynamically to avoid circular deps if needed, but top-level is fine here
import crypto from 'crypto';

export default FrameEncoder;
