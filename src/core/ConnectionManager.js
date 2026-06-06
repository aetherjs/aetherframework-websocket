/**
 * @license MIT
 * Copyright (c) 2026-present AetherFramework Contributors.
 * SPDX-License-Identifier: MIT
 * @module @aetherframework/src/core/ConnectionManager
 */

class ConnectionManager {
  constructor() {
    this.connections = new Map();
    this.groups = new Map();
    this.stats = {
      totalConnections: 0,
      activeConnections: 0,
      messagesSent: 0,
      messagesReceived: 0,
      bytesSent: 0,
      bytesReceived: 0
    };
  }
  
  /**
   * Add a new connection
   * @param {Object} connection - Connection object
   * @returns {Object} Enhanced connection object
   */
  add(connection) {
    const enhancedConnection = {
      ...connection,
      groups: new Set(),
      metadata: {},
      createdAt: Date.now(),
      lastActivity: Date.now(),
      
      // Enhanced send method with statistics
      send: (data, options = {}) => {
        const result = connection.send(data, options);
        if (result) {
          this.stats.messagesSent++;
          this.stats.bytesSent += Buffer.byteLength(data);
          connection.lastActivity = Date.now();
        }
        return result;
      },
      
      // Enhanced close method
      close: (code = 1000, reason = '') => {
        this.remove(connection.id);
        return connection.close(code, reason);
      },
      
      // Join a group
      join: (groupName) => {
        if (!this.groups.has(groupName)) {
          this.groups.set(groupName, new Set());
        }
        this.groups.get(groupName).add(connection.id);
        enhancedConnection.groups.add(groupName);
        return true;
      },
      
      // Leave a group
      leave: (groupName) => {
        const group = this.groups.get(groupName);
        if (group) {
          group.delete(connection.id);
          enhancedConnection.groups.delete(groupName);
          return true;
        }
        return false;
      },
      
      // Get connection statistics
      getStats: () => ({
        id: connection.id,
        readyState: connection.readyState,
        uptime: Date.now() - enhancedConnection.createdAt,
        lastActivity: enhancedConnection.lastActivity,
        groups: Array.from(enhancedConnection.groups),
        metadata: enhancedConnection.metadata,
        remoteAddress: connection.remoteAddress,
        remotePort: connection.remotePort
      })
    };
    
    this.connections.set(connection.id, enhancedConnection);
    this.stats.totalConnections++;
    this.stats.activeConnections++;
    
    // Set up cleanup on close
    connection.on('close', () => {
      this.remove(connection.id);
    });
    
    return enhancedConnection;
  }
  
  /**
   * Remove a connection
   * @param {string} connectionId - Connection ID
   * @returns {boolean} Success status
   */
  remove(connectionId) {
    const connection = this.connections.get(connectionId);
    if (connection) {
      // Remove from all groups
      connection.groups.forEach(groupName => {
        const group = this.groups.get(groupName);
        if (group) {
          group.delete(connectionId);
          if (group.size === 0) {
            this.groups.delete(groupName);
          }
        }
      });
      
      this.connections.delete(connectionId);
      this.stats.activeConnections--;
      return true;
    }
    return false;
  }
  
  /**
   * Get connection by ID
   * @param {string} connectionId - Connection ID
   * @returns {Object|null} Connection object or null
   */
  get(connectionId) {
    return this.connections.get(connectionId) || null;
  }
  
  /**
   * Get all connections
   * @returns {Array} Array of connection objects
   */
  getAll() {
    return Array.from(this.connections.values());
  }
  
  /**
   * Get connections by group
   * @param {string} groupName - Group name
   * @returns {Array} Array of connections in the group
   */
  getGroup(groupName) {
    const group = this.groups.get(groupName);
    if (!group) return [];
    
    return Array.from(group)
      .map(id => this.get(id))
      .filter(conn => conn !== null && conn.readyState === 1);
  }
  
  /**
   * Broadcast to a specific group
   * @param {string} groupName - Group name
   * @param {string|Buffer} message - Message to send
   * @returns {number} Number of connections that received the message
   */
  broadcastToGroup(groupName, message) {
    const connections = this.getGroup(groupName);
    let successCount = 0;
    
    connections.forEach(connection => {
      if (connection.send(message)) {
        successCount++;
      }
    });
    
    return successCount;
  }
  
  /**
   * Filter connections based on criteria
   * @param {Function} filterFn - Filter function
   * @returns {Array} Filtered connections
   */
  filter(filterFn) {
    return this.getAll().filter(filterFn);
  }
  
  /**
   * Get connection statistics
   * @returns {Object} Statistics object
   */
  getStats() {
    return {
      ...this.stats,
      groups: this.groups.size,
      timestamp: Date.now()
    };
  }
  
  /**
   * Clear all connections
   */
  clear() {
    this.connections.clear();
    this.groups.clear();
    this.stats.activeConnections = 0;
  }
  
  /**
   * Get connection count
   * @returns {number} Number of connections
   */
  count() {
    return this.connections.size;
  }
}

export default ConnectionManager;
