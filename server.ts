import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { initDatabase } from './server/db.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { connectRouter } from './server/routes/connectRoutes.ts';
import { academicRouter } from './server/routes/academicRoutes.ts';
import { campusRouter } from './server/routes/campusRoutes.ts';

async function startServer() {
  initDatabase();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api', authRouter);
  app.use('/api', connectRouter);
  app.use('/api', academicRouter);
  app.use('/api', campusRouter);

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`PeerBridge server listening on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PeerBridge server:', err);
  process.exit(1);
});
