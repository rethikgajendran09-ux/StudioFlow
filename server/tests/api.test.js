process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-at-least-32-characters-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-at-least-32-characters-long';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const createApp = require('../src/app');
const authorize = require('../src/middleware/authorize');
const {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} = require('../src/utils/tokens');

let server;
let baseUrl;

before(async () => {
  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

describe('Express 5 API foundation', () => {
  it('GET /api/v1/health honestly reports disconnected MongoDB as 503', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    const body = await res.json();
    assert.equal(res.status, 503);
    assert.equal(body.success, false);
    assert.equal(body.data.database.connected, false);
    assert.equal('sms' in body.data, false);
  });

  it('POST /api/v1/auth/login validates input via Zod', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bad-email', password: '' }),
    });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.ok(Array.isArray(body.error.details));
    assert.ok(body.error.details.length >= 2);
  });

  it('rejects unauthenticated requests to protected endpoints with 401', async () => {
    for (const path of ['/api/v1/auth/me', '/api/v1/overview/admin', '/api/v1/overview/teacher', '/api/v1/overview/student']) {
      const res = await fetch(`${baseUrl}${path}`);
      const body = await res.json();
      assert.equal(res.status, 401, `Expected 401 for ${path}`);
      assert.equal(body.error.code, 'NO_TOKEN');
    }
  });

  it('returns 404 JSON for unknown routes', async () => {
    const res = await fetch(`${baseUrl}/api/v1/does-not-exist`);
    const body = await res.json();
    assert.equal(res.status, 404);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'ROUTE_NOT_FOUND');
  });

  it('returns 400 JSON for malformed JSON body', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad json',
    });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.error.code, 'INVALID_JSON');
  });
});

describe('JWT tokens & role authorization', () => {
  it('signs and verifies access & refresh tokens with strict type separation', () => {
    const fakeUser = { _id: '507f1f77bcf86cd799439011', role: 'teacher' };
    const access = signAccessToken(fakeUser);
    const refresh = signRefreshToken(fakeUser);

    const accessPayload = verifyAccessToken(access);
    assert.equal(accessPayload.sub, fakeUser._id);
    assert.equal(accessPayload.role, 'teacher');

    const refreshPayload = verifyRefreshToken(refresh);
    assert.equal(refreshPayload.sub, fakeUser._id);

    assert.throws(() => verifyAccessToken(refresh));
    assert.throws(() => verifyRefreshToken(access));
  });

  it('authorize middleware blocks unauthorized roles with 403', () => {
    const guard = authorize('admin');
    let nextErr = null;
    guard({ user: { role: 'student' } }, {}, (err) => {
      nextErr = err;
    });
    assert.ok(nextErr);
    assert.equal(nextErr.statusCode, 403);
    assert.equal(nextErr.code, 'INSUFFICIENT_ROLE');

    let allowedErr = 'unset';
    guard({ user: { role: 'admin' } }, {}, (err) => {
      allowedErr = err;
    });
    assert.equal(allowedErr, undefined);
  });
});

