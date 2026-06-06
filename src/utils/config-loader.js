/**
 * @license MIT
 * Copyright (c) 2026-present AetherFramework Contributors.
 * SPDX-License-Identifier: MIT
 * @module @aetherframework/src/utils/config-loader
 */

import { readFileSync } from 'fs';
import { resolve } from 'path';

class ConfigLoader {
  constructor(defaults = {}) {
    this.defaults = defaults;
    this.config = { ...defaults };
  }

  /**
   * Load config from .env file (simple parser, no deps)
   * @param {string} path - Path to .env file
   */
  loadEnvFile(path = '.env') {
    try {
      const content = readFileSync(resolve(process.cwd(), path), 'utf8');
      const lines = content.split('\n');
      
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        
        const eqIndex = trimmed.indexOf('=');
        if (eqIndex === -1) continue;
        
        const key = trimmed.substring(0, eqIndex).trim();
        let value = trimmed.substring(eqIndex + 1).trim();
        
        // Remove quotes if present
        if ((value.startsWith('"') && value.endsWith('"')) || 
            (value.startsWith("'") && value.endsWith("'"))) {
          value = value.substring(1, value.length - 1);
        }
        
        // Only set if not already set by process.env (priority: Env Var > .env > Default)
        if (process.env[key] === undefined) {
          process.env[key] = value;
        }
      }
    } catch (e) {
      // Ignore if file not found, rely on process.env or defaults
    }
  }

  /**
   * Get a configuration value
   * @param {string} key - Dot notation key e.g., 'server.port'
   * @param {any} defaultValue - Fallback value
   * @returns {any}
   */
  get(key, defaultValue) {
    // Check process.env first (flattened keys usually UPPER_SNAKE_CASE)
    const envKey = key.replace(/\./g, '_').toUpperCase();
    
    if (process.env[envKey] !== undefined) {
      return this._parseValue(process.env[envKey]);
    }

    // Check nested defaults
    const keys = key.split('.');
    let val = this.defaults;
    for (const k of keys) {
      if (val === undefined || val === null) return defaultValue;
      val = val[k];
    }

    return val !== undefined ? val : defaultValue;
  }

  /**
   * Get number config
   */
  getNumber(key, defaultValue) {
    const val = this.get(key, defaultValue);
    const num = Number(val);
    return isNaN(num) ? defaultValue : num;
  }

  /**
   * Get boolean config
   */
  getBoolean(key, defaultValue) {
    const val = this.get(key, defaultValue);
    if (typeof val === 'boolean') return val;
    if (typeof val === 'string') {
      return ['true', '1', 'yes'].includes(val.toLowerCase());
    }
    return !!val;
  }

  _parseValue(val) {
    if (val === 'true') return true;
    if (val === 'false') return false;
    if (val === 'null') return null;
    if (!isNaN(val) && val !== '') return Number(val);
    return val;
  }

  /**
   * Static method to load configuration
   * @param {Object} userConfig - User-provided configuration
   * @returns {Object} Merged configuration
   */
  static load(userConfig = {}) {
    // Default configuration
    const defaults = {
      driver: process.env.WS_DRIVER || 'tcp',
      port: parseInt(process.env.WS_PORT) || 8080,
      host: process.env.WS_HOST || '0.0.0.0',
      maxPayload: parseInt(process.env.WS_MAX_PAYLOAD) || 1024 * 1024,
      pingInterval: parseInt(process.env.WS_PING_INTERVAL) || 30000,
      pingTimeout: parseInt(process.env.WS_PING_TIMEOUT) || 10000,
      compression: process.env.WS_COMPRESSION === 'true',
      tls: process.env.WS_TLS === 'true',
      tlsOptions: {
        key: process.env.WS_TLS_KEY || null,
        cert: process.env.WS_TLS_CERT || null,
        ca: process.env.WS_TLS_CA || null
      },
      socketTimeout: parseInt(process.env.WS_SOCKET_TIMEOUT) || 30000,
      maxConnections: parseInt(process.env.WS_MAX_CONNECTIONS) || 10000,
      enableStats: process.env.WS_ENABLE_STATS !== 'false'
    };
    
    // Merge configurations (user config overrides env, env overrides defaults)
    const config = { ...defaults, ...userConfig };
    
    // Validate configuration
    this._validateConfig(config);
    
    return config;
  }

  /**
   * Validate configuration
   * @param {Object} config - Configuration to validate
   * @throws {Error} If configuration is invalid
   * @private
   */
  static _validateConfig(config) {
    // Validate port
    if (config.port < 1 || config.port > 65535) {
      throw new Error(`Invalid port: ${config.port}. Must be between 1 and 65535`);
    }
    
    // Validate maxPayload
    if (config.maxPayload < 1 || config.maxPayload > 100 * 1024 * 1024) {
      throw new Error(`Invalid maxPayload: ${config.maxPayload}. Must be between 1 and 100MB`);
    }
    
    // Validate pingInterval
    if (config.pingInterval < 1000) {
      throw new Error(`Invalid pingInterval: ${config.pingInterval}. Must be at least 1000ms`);
    }
    
    // Validate pingTimeout
    if (config.pingTimeout < 1000) {
      throw new Error(`Invalid pingTimeout: ${config.pingTimeout}. Must be at least 1000ms`);
    }
    
    // Validate driver
    const validDrivers = ['tcp', 'tls', 'http', 'memory'];
    if (!validDrivers.includes(config.driver)) {
      throw new Error(`Invalid driver: ${config.driver}. Must be one of: ${validDrivers.join(', ')}`);
    }
    
    // Validate TLS options if TLS is enabled
    if (config.tls && config.driver === 'tls') {
      if (!config.tlsOptions.key || !config.tlsOptions.cert) {
        throw new Error('TLS requires both key and certificate');
      }
    }
  }
}

export default ConfigLoader;
