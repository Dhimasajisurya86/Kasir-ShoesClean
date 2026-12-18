import fs from 'node:fs';
import path from 'node:path';
import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import { ensureInitialData } from './lib/bootstrap';
import { requireAuth } from './lib/auth';
import authRoutes from './routes/auth';
import usersRoutes from './routes/users';
import dashboardRoutes from './routes/dashboard';
import servicesRoutes from './routes/services';
import customersRoutes from './routes/customers';
import ordersRoutes from './routes/orders';
import transactionsRoutes from './routes/transactions';
import settingsRoutes from './routes/settings';
import masterOptionsRoutes from './routes/masterOptions';

const app = express();
const PORT = Number(process.env.PORT) || 4000;

// Security headers
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const corsOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
  : true;

app.use(cors({ origin: corsOrigins }));
app.use(express.json({ limit: '5mb' }));

// Public minimal healthcheck (no sensitive data)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'kasir-cuci-sepatu-api' });
});

// Public login & minimal branding routes
app.use('/api/auth', authRoutes);

// Protected API routes (require valid login token)
app.use('/api/users', requireAuth, usersRoutes);
app.use('/api/dashboard', requireAuth, dashboardRoutes);
app.use('/api/services', requireAuth, servicesRoutes);
app.use('/api/customers', requireAuth, customersRoutes);
app.use('/api/orders', requireAuth, ordersRoutes);
app.use('/api/transactions', requireAuth, transactionsRoutes);
app.use('/api/settings', requireAuth, settingsRoutes);
app.use('/api/master-options', requireAuth, masterOptionsRoutes);

// Serve built React frontend in production when client/dist exists
const clientDistDir = path.resolve(__dirname, '../../client/dist');
if (
  (process.env.NODE_ENV === 'production' || process.env.SERVE_CLIENT === 'true') &&
  fs.existsSync(clientDistDir)
) {
  app.use(express.static(clientDistDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada server.';
  res.status(400).json({ error: message });
});

ensureInitialData()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server berjalan di http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Gagal inisialisasi database awal:', err);
    process.exit(1);
  });
