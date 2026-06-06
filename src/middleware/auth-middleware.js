/**
 * @license MIT
 * Copyright (c) 2026-present AetherFramework Contributors.
 * SPDX-License-Identifier: MIT
 * @module @aetherframework/src/middleware/auth-middleware
 */

/**
 * Create auth middleware
 * @param {Function} verifyFn - Async function to verify token
 * @returns {Function} Middleware function
 */
export function createAuthMiddleware(verifyFn) {
  return async (connection, next) => {
    const token = connection.headers['sec-websocket-protocol'] || 
                  connection.url?.searchParams?.get('token');
    
    if (!token) {
      connection.close(4001, 'Authentication required');
      return;
    }

    try {
      const user = await verifyFn(token);
      if (!user) {
        connection.close(4003, 'Invalid token');
        return;
      }
      connection.user = user;
      next();
    } catch (error) {
      connection.close(4002, 'Auth error');
    }
  };
}

export default createAuthMiddleware;
