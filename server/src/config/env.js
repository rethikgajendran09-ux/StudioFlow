const path = require('path');
const dotenv = require('dotenv');
const { z } = require('zod');
const { STUDIO_DEFAULTS } = require('./constants');

// Load server/.env if present (quietly ignored when absent, e.g. in tests/CI)
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const boolFromString = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((val) => {
    if (typeof val === 'boolean') return val;
    if (typeof val === 'string') {
      return val.toLowerCase() === 'true' || val === '1';
    }
    return false;
  });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_ORIGIN: z.string().trim().default('http://localhost:5173'),
  TIMEZONE: z.string().trim().default(STUDIO_DEFAULTS.TIMEZONE),

  MONGO_URI: z.string().trim().optional().default(''),

  JWT_ACCESS_SECRET: z.string().trim().optional().default(''),
  JWT_REFRESH_SECRET: z.string().trim().optional().default(''),
  JWT_ACCESS_EXPIRES_IN: z.string().trim().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().trim().default('7d'),
  COOKIE_SECURE: boolFromString,

  SEED_ADMIN_NAME: z.string().trim().default('StudioFlow Admin'),
  SEED_ADMIN_EMAIL: z.string().trim().optional().default(''),
  SEED_ADMIN_PHONE: z.string().trim().optional().default(''),
  SEED_ADMIN_PASSWORD: z.string().optional().default(''),
  SEED_TEACHER_PASSWORD: z.string().optional().default(''),
});

function loadEnv(source = process.env) {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return parsed.data;
}

function validateServerEnv(config) {
  const missing = [];
  if (!config.MONGO_URI) missing.push('MONGO_URI');
  if (!config.JWT_ACCESS_SECRET || config.JWT_ACCESS_SECRET.length < 32) {
    missing.push('JWT_ACCESS_SECRET (min 32 characters)');
  }
  if (!config.JWT_REFRESH_SECRET || config.JWT_REFRESH_SECRET.length < 32) {
    missing.push('JWT_REFRESH_SECRET (min 32 characters)');
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing or invalid required environment variables: ${missing.join(', ')}. ` +
        'Copy server/.env.example to server/.env and configure real values.'
    );
  }
}

function validateSeedEnv(config) {
  const missing = [];
  if (!config.MONGO_URI) missing.push('MONGO_URI');
  if (!config.SEED_ADMIN_EMAIL) missing.push('SEED_ADMIN_EMAIL');
  if (!config.SEED_ADMIN_PHONE) missing.push('SEED_ADMIN_PHONE');
  if (!config.SEED_ADMIN_PASSWORD || config.SEED_ADMIN_PASSWORD.length < 8) {
    missing.push('SEED_ADMIN_PASSWORD (min 8 characters)');
  }
  if (!config.SEED_TEACHER_PASSWORD || config.SEED_TEACHER_PASSWORD.length < 8) {
    missing.push('SEED_TEACHER_PASSWORD (min 8 characters)');
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing or invalid required seed environment variables: ${missing.join(', ')}. ` +
        'Set them in server/.env before running npm run seed.'
    );
  }
}

const env = loadEnv();

module.exports = {
  env,
  loadEnv,
  validateServerEnv,
  validateSeedEnv,
};

