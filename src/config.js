import path from 'node:path';

export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';
  const port = Number(env.PORT || 4173);
  const host = env.HOST || (isProd ? '0.0.0.0' : '127.0.0.1');
  const appBaseUrl = env.APP_BASE_URL || `http://127.0.0.1:${port}`;
  const sessionSecret = env.SESSION_SECRET || '';
  const dataDir = path.resolve(env.DATA_DIR || './data');
  const cookieSecure = env.COOKIE_SECURE !== undefined ? env.COOKIE_SECURE === 'true' : isProd;
  const trustProxy = env.TRUST_PROXY === 'true';

  const config = {
    nodeEnv,
    isProd,
    port,
    host,
    appBaseUrl,
    sessionSecret,
    dataDir,
    cookieSecure,
    trustProxy
  };

  validateConfig(config);
  return config;
}

export function validateConfig(config) {
  if (!Number.isInteger(config.port) || config.port < 0 || config.port > 65535) {
    throw new Error(`Invalid PORT: ${config.port}`);
  }
  if (config.isProd) {
    if (!config.sessionSecret || config.sessionSecret.length < 32) {
      throw new Error('Unsafe production config: SESSION_SECRET must be set and at least 32 characters in production.');
    }
    if (!config.cookieSecure) {
      throw new Error('Unsafe production config: COOKIE_SECURE must be true in production (HTTPS).');
    }
  }
}
