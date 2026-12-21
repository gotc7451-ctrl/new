import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword } from './lib/password.js';
import { UserStore } from './lib/store.js';
import { validateRegistration } from './lib/validation.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 20;

function createRateLimiter() {
  const hits = new Map();
  return function rateLimit(req, res, next) {
    const key = req.ip || 'unknown';
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > RATE_LIMIT_MAX) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({
        ok: false,
        error: 'Too many registration attempts. Please try again later.',
      });
    }
    return next();
  };
}

export function createApp({
  dataFile = process.env.DATA_FILE || path.join(__dirname, 'data', 'users.json'),
  distDir = path.join(__dirname, 'dist'),
} = {}) {
  const app = express();
  const store = new UserStore({ file: dataFile });
  const rateLimit = createRateLimiter();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; form-action 'self'; base-uri 'self'; frame-ancestors 'none'",
    });
    next();
  });
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, service: 'registration-page' });
  });

  app.post('/api/register', rateLimit, async (req, res, next) => {
    try {
      const { valid, fields, value } = validateRegistration(req.body);
      if (!valid) {
        return res.status(400).json({
          ok: false,
          error: 'Please fix the highlighted fields.',
          fields,
        });
      }

      const existing = await store.findByEmail(value.email);
      if (existing) {
        return res.status(409).json({
          ok: false,
          error: 'An account with this email already exists.',
          fields: { email: 'An account with this email already exists.' },
        });
      }

      const passwordHash = await hashPassword(value.password);
      const result = await store.create({
        name: value.name,
        email: value.email,
        passwordHash,
      });

      if (!result.created) {
        return res.status(409).json({
          ok: false,
          error: 'An account with this email already exists.',
          fields: { email: 'An account with this email already exists.' },
        });
      }

      const { id, name, email, createdAt } = result.user;
      return res.status(201).json({
        ok: true,
        user: { id, name, email, createdAt },
      });
    } catch (err) {
      return next(err);
    }
  });

  // Unknown API routes should never fall through to the HTML shell.
  app.use('/api', (req, res) => {
    res.status(404).json({ ok: false, error: 'Not found' });
  });

  // Serve the built client.
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { index: false, maxAge: '1h' }));
    app.get(/.*/, (req, res) => {
      res.set('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.get(/.*/, (req, res) => {
      res
        .status(503)
        .type('text/plain')
        .send('Client build not found. Run "npm run build" first.');
    });
  }

  // JSON parse errors and unexpected failures.
  app.use((err, req, res, next) => {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ ok: false, error: 'Invalid request body.' });
    }
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({ ok: false, error: 'Request body too large.' });
    }
    console.error('Unexpected error:', err);
    return res.status(500).json({ ok: false, error: 'Something went wrong. Please try again.' });
  });

  app.locals.store = store;
  return app;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const app = createApp();
  const port = Number(process.env.PORT) || 3000;
  serverStart(app, port);
}

export function serverStart(app, port) {
  return app.listen(port, '0.0.0.0', () => {
    console.log(`Registration app listening on http://0.0.0.0:${port}`);
  });
}
