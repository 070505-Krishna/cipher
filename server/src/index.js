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
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || '*';

app.use(cors({ origin: CLIENT_ORIGIN === '*' ? true : CLIENT_ORIGIN }));
app.use(express.json({ limit: '6mb' }));

app.use('/api', portalRoutes);

// Serve built React frontend in production / unified launch deployments
if (fs.existsSync(CLIENT_DIST_PATH)) {
  app.use(express.static(CLIENT_DIST_PATH));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(CLIENT_DIST_PATH, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error('[cipher-server] error:', err);
  res.status(err.statusCode || 500).json({
    error: err.message || 'Internal server error',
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
