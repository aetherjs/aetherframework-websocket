/**
 * @license MIT
 * Copyright (c) 2026-present AetherFramework Contributors.
 * SPDX-License-Identifier: MIT
 * @module @aetherframework/src/drivers/index
 */

const drivers = {
  tcp: () => import('./tcp-driver.js'),
  tls: () => import('./tls-driver.js'),
  http: () => import('./http-driver.js'),
  memory: () => import('./memory-driver.js')
};

/**
 * Get driver class by name
 * @param {string} name - Driver name
 * @returns {Promise<Class>} Driver class
 */
export async function getDriver(name) {
  const loader = drivers[name];
  if (!loader) {
    throw new Error(`Unsupported driver: ${name}. Available: ${Object.keys(drivers).join(', ')}`);
  }
  const module = await loader();
  return module.default;
}

export default { getDriver };
