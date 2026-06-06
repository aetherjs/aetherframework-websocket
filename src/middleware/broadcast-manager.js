/**
 * @license MIT
 * Copyright (c) 2026-present AetherFramework Contributors.
 * SPDX-License-Identifier: MIT
 * @module @aetherframework/src/middleware/broadcast-manager
 */


class BroadcastManager {
  constructor(options = {}) {
    this.options = {
      maxRooms: options.maxRooms || 10000,
      batchSize: options.batchSize || 100, // Process sends in batches to avoid event loop blocking
      ...options
    };
    
    // Map<roomName, Set<connectionId>>
    this.rooms = new Map();
    // Map<connectionId, Set<roomName>> - for quick lookup of which rooms a conn belongs to
    this.connRooms = new Map();
    
    this.stats = {
      broadcasts: 0,
      messagesSent: 0
    };
  }

  /**
   * Middleware factory
   */
  middleware() {
    return (connection, next) => {
      // Attach room methods to connection object
      connection.join = (room) => this.addToRoom(connection.id, room);
      connection.leave = (room) => this.removeFromRoom(connection.id, room);
      connection.rooms = () => this.getConnRooms(connection.id);
      
      // Cleanup on close
      const originalClose = connection.close.bind(connection);
      connection.close = (code, reason) => {
        this.removeAllFromRooms(connection.id);
        return originalClose(code, reason);
      };

      next();
    };
  }

  /**
   * Add connection to a room
   * @param {string} connId 
   * @param {string} room 
   */
  addToRoom(connId, room) {
    if (!this.rooms.has(room)) {
      if (this.rooms.size >= this.options.maxRooms) {
        throw new Error(`Max rooms limit (${this.options.maxRooms}) reached`);
      }
      this.rooms.set(room, new Set());
    }
    this.rooms.get(room).add(connId);

    if (!this.connRooms.has(connId)) {
      this.connRooms.set(connId, new Set());
    }
    this.connRooms.get(connId).add(room);
  }

  /**
   * Remove connection from a room
   * @param {string} connId 
   * @param {string} room 
   */
  removeFromRoom(connId, room) {
    const roomSet = this.rooms.get(room);
    if (roomSet) {
      roomSet.delete(connId);
      if (roomSet.size === 0) {
        this.rooms.delete(room);
      }
    }

    const userRooms = this.connRooms.get(connId);
    if (userRooms) {
      userRooms.delete(room);
      if (userRooms.size === 0) {
        this.connRooms.delete(connId);
      }
    }
  }

  /**
   * Remove connection from all rooms
   * @param {string} connId 
   */
  removeAllFromRooms(connId) {
    const userRooms = this.connRooms.get(connId);
    if (userRooms) {
      for (const room of userRooms) {
        this.removeFromRoom(connId, room);
      }
    }
  }

  /**
   * Get rooms for a connection
   * @param {string} connId 
   * @returns {Array<string>}
   */
  getConnRooms(connId) {
    const rooms = this.connRooms.get(connId);
    return rooms ? Array.from(rooms) : [];
  }

  /**
   * Broadcast message to a specific room
   * @param {string} room 
   * @param {string|Buffer} data 
   * @param {Object} connectionManager - Instance to get active connections
   */
  broadcastToRoom(room, data, connectionManager) {
    const roomSet = this.rooms.get(room);
    if (!roomSet || roomSet.size === 0) return;

    this.stats.broadcasts++;
    let sentCount = 0;

    // Convert to buffer once if string to optimize memory
    const payload = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;

    for (const connId of roomSet) {
      const conn = connectionManager.getConnection(connId);
      if (conn && conn.readyState === 1) { // OPEN
        conn.sendBinary ? conn.sendBinary(payload) : conn.send(payload);
        sentCount++;
      }
    }
    
    this.stats.messagesSent += sentCount;
  }

  /**
   * Broadcast to all connected clients
   * @param {string|Buffer} data 
   * @param {Object} connectionManager 
   */
  broadcastAll(data, connectionManager) {
    const allConns = connectionManager.getAllConnections();
    this.stats.broadcasts++;
    let sentCount = 0;
    
    const payload = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;

    for (const conn of allConns) {
      if (conn.readyState === 1) {
        conn.sendBinary ? conn.sendBinary(payload) : conn.send(payload);
        sentCount++;
      }
    }
    
    this.stats.messagesSent += sentCount;
  }

  getStats() {
    return {
      ...this.stats,
      activeRooms: this.rooms.size,
      totalMappings: this.connRooms.size
    };
  }
}

export default BroadcastManager;
