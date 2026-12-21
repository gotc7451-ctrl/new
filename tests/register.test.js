import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';
import { verifyPassword } from '../lib/password.js';

async function startServer() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'register-test-'));
  const dataFile = path.join(dir, 'users.json');
  const app = createApp({ dataFile });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  return {
    base: `http://127.0.0.1:${port}`,
    dataFile,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

const validPayload = {
  name: 'Ada Lovelace',
  email: 'Ada@Example.com',
  password: 'analytical-engine-1843',
  passwordConfirm: 'analytical-engine-1843',
  terms: true,
};

test('health endpoint responds', async () => {
  const srv = await startServer();
  try {
    const res = await fetch(`${srv.base}/api/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true, service: 'registration-page' });
  } finally {
    await srv.close();
  }
});

test('rejects invalid input with field-level errors', async () => {
  const srv = await startServer();
  try {
    const res = await fetch(`${srv.base}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'A',
        email: 'not-an-email',
        password: 'short',
        passwordConfirm: 'different',
        terms: false,
      }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.ok(body.fields.name, 'name error expected');
    assert.ok(body.fields.email, 'email error expected');
    assert.ok(body.fields.password, 'password error expected');
    assert.ok(body.fields.terms, 'terms error expected');
  } finally {
    await srv.close();
  }
});

test('rejects mismatched password confirmation and weak password', async () => {
  const srv = await startServer();
  try {
    const res = await fetch(`${srv.base}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...validPayload, password: 'abcdefgh', passwordConfirm: 'abcdefgh' }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.fields.password, /letters and numbers/);

    const mismatch = await fetch(`${srv.base}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...validPayload, passwordConfirm: 'something-else-9' }),
    });
    assert.equal(mismatch.status, 400);
    assert.ok((await mismatch.json()).fields.passwordConfirm);
  } finally {
    await srv.close();
  }
});

test('creates an account, hashes the password and normalizes the email', async () => {
  const srv = await startServer();
  try {
    const res = await fetch(`${srv.base}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.user.email, 'ada@example.com');
    assert.equal(body.user.name, 'Ada Lovelace');
    assert.ok(body.user.id);
    assert.equal(JSON.stringify(body).includes('analytical-engine'), false, 'plaintext leaked');

    const saved = JSON.parse(await fs.readFile(srv.dataFile, 'utf8'));
    assert.equal(saved.length, 1);
    assert.equal(saved[0].email, 'ada@example.com');
    assert.match(saved[0].passwordHash, /^scrypt\$[0-9a-f]+\$[0-9a-f]+$/);
    assert.equal(await verifyPassword(validPayload.password, saved[0].passwordHash), true);
    assert.equal(await verifyPassword('wrong-password-1', saved[0].passwordHash), false);
  } finally {
    await srv.close();
  }
});

test('rejects duplicate email with 409 and tolerates concurrent attempts', async () => {
  const srv = await startServer();
  try {
    const attempts = await Promise.all(
      [1, 2, 3].map(() =>
        fetch(`${srv.base}/api/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(validPayload),
        }),
      ),
    );
    const statuses = attempts.map((r) => r.status).sort();
    assert.deepEqual(statuses, [201, 409, 409]);

    const res = await fetch(`${srv.base}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...validPayload, email: 'ADA@example.com' }),
    });
    assert.equal(res.status, 409);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.ok(body.fields.email);

    const saved = JSON.parse(await fs.readFile(srv.dataFile, 'utf8'));
    assert.equal(saved.length, 1);
  } finally {
    await srv.close();
  }
});

test('handles malformed JSON and unknown API routes as JSON', async () => {
  const srv = await startServer();
  try {
    const bad = await fetch(`${srv.base}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"name": "Ada"',
    });
    assert.equal(bad.status, 400);
    assert.equal((await bad.json()).ok, false);

    const missing = await fetch(`${srv.base}/api/does-not-exist`);
    assert.equal(missing.status, 404);
    assert.equal((await missing.json()).ok, false);
  } finally {
    await srv.close();
  }
});
