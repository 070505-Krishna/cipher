import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { connectDatabase } from './config/db.js';
import { ensureLocalFallbackSeeded, ensureSeededIfConnected } from './services/dataStore.js';
import portalRoutes from './routes/portalRoutes.js';
import { validateStartupSecurityConfig } from './utils/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST_PATH = path.resolve(__dirname, '../../client/dist');

export function resolveAllowedOrigins(rawOriginEnv = process.env.CLIENT_ORIGIN, nodeEnv = process.env.NODE_ENV) {
  const isProd = nodeEnv === 'production';
  const raw = String(rawOriginEnv || '').trim();

  if (!raw || raw === '*') {
    if (isProd) {
      throw new Error(
        '[cipher-cors] FATAL: CLIENT_ORIGIN must be explicitly set to real origin(s) in production and cannot be "*".'
      );
    }
    return null; // Wildcard allowed only in non-production local dev
  }

  const origins = raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    throw new Error('[cipher-cors] FATAL: CLIENT_ORIGIN contains no valid origins.');
  }

  const validated = [];
  for (const origin of origins) {
    if (origin === '*') {
      throw new Error('[cipher-cors] FATAL: Wildcard "*" is not allowed inside CLIENT_ORIGIN list.');
    }
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`[cipher-cors] FATAL: Invalid origin URL in CLIENT_ORIGIN: "${origin}".`);
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error(`[cipher-cors] FATAL: Origin must use http or https: "${origin}".`);
    }
    validated.push(parsed.origin);
  }

  return validated;
}

export function createApp({ skipStartupValidation = false } = {}) {
  if (!skipStartupValidation) {
    validateStartupSecurityConfig();
  }
  const allowedOrigins = resolveAllowedOrigins();

  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // HTTP Security Headers + strict Content-Security-Policy
  app.use((req, res, next) => {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');

    const cspDirectives = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: https:",
      "media-src 'self'",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ];
    if (isHttps) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      cspDirectives.push('upgrade-insecure-requests');
    }
    res.setHeader('Content-Security-Policy', cspDirectives.join('; '));
    next();
  });

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          return callback(null, true);
        }
        if (!allowedOrigins || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(Object.assign(new Error('Origin not allowed by CORS'), { statusCode: 403 }));
      },
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      credentials: false,
    })
  );

  app.use(express.json({ limit: '6mb' }));

  app.use('/api', portalRoutes);

  // Serve built React frontend in production / unified server deployments
  if (fs.existsSync(CLIENT_DIST_PATH)) {
    app.use(
      express.static(CLIENT_DIST_PATH, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(CLIENT_DIST_PATH, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    console.error('[cipher-server] error:', err);
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Malformed JSON request body.' });
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request payload exceeds maximum allowed size.' });
    }
    const status = err.statusCode || 500;
    const safeMessage =
      status >= 500 && process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : status >= 500
        ? 'Internal server error'
        : err.message || 'Request error';
    return res.status(status).json({ error: safeMessage });
  });

  return app;
}

async function startServer() {
  const PORT = process.env.PORT || 5000;
  const app = createApp();
  const connected = await connectDatabase(process.env.MONGO_URI);
  if (connected) {
    await ensureSeededIfConnected();
  } else {
    ensureLocalFallbackSeeded();
  }
  app.listen(PORT, () => {
    console.log(`[cipher-server] listening on http://localhost:${PORT}`);
  });
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  startServer();
}
