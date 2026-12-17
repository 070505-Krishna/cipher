import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { connectDatabase } from './config/db.js';
import { ensureSeededIfConnected } from './services/dataStore.js';
import portalRoutes from './routes/portalRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST_PATH = path.resolve(__dirname, '../../client/dist');

const app = express();
const PORT = process.env.PORT || 5000;
const RAW_CLIENT_ORIGIN = (process.env.CLIENT_ORIGIN || '*').trim();
const ALLOWED_ORIGINS =
  RAW_CLIENT_ORIGIN === '*'
    ? null
    : RAW_CLIENT_ORIGIN.split(',')
        .map((o) => o.trim())
        .filter(Boolean);

app.disable('x-powered-by');
app.set('trust proxy', 1);

// HTTP Security Headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || !ALLOWED_ORIGINS || ALLOWED_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      return callback(Object.assign(new Error('Origin not allowed by CORS'), { statusCode: 403 }));
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  })
);

app.use(express.json({ limit: '10mb' }));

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
  const status = err.statusCode || 500;
  res.status(status).json({
    error: status >= 500 && process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message || 'Internal server error',
  });
});

async function startServer() {
  const connected = await connectDatabase(process.env.MONGO_URI);
  if (connected) {
    await ensureSeededIfConnected();
  }
  app.listen(PORT, () => {
    console.log(`[cipher-server] listening on http://localhost:${PORT}`);
  });
}

startServer();
