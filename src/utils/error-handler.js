/**
 * @license MIT
 * Copyright (c) 2026-present AetherFramework Contributors.
 * SPDX-License-Identifier: MIT
 * @module @aetherframework/src/utils/error-handler
 */


class WebSocketError extends Error {
  constructor(message, code = 1011, isOperational = true) {
    super(message);
    this.name = 'WebSocketError';
    this.code = code;
    this.isOperational = isOperational; // True if expected (e.g., validation fail), False if bug
    Error.captureStackTrace(this, this.constructor);
  }
}

class ErrorHandler {
  constructor(logger = console) {
    this.logger = logger;
  }

  /**
   * Handle error in async context
   * @param {Error} err 
   * @param {Object} connection - Optional connection to close
   */
  handle(err, connection = null) {
    if (err instanceof WebSocketError) {
      this.logger.warn(`Operational Error [${err.code}]: ${err.message}`);
      if (connection && connection.readyState === 1) {
        connection.close(err.code, err.message);
      }
    } else {
      this.logger.error(`Unexpected Error: ${err.message}\n${err.stack}`);
      if (connection && connection.readyState === 1) {
        // 1011 Internal Error
        connection.close(1011, 'Internal Server Error');
      }
      // In a real app, you might want to restart the process here for non-operational errors
    }
  }

  /**
   * Create a standardized error response object
   */
  createErrorResponse(message, code = 400) {
    return {
      type: 'error',
      code,
      message,
      timestamp: Date.now()
    };
  }
}

export { WebSocketError, ErrorHandler };
export default ErrorHandler;
