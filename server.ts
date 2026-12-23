import 'dotenv/config';
import path from 'path';
import fs from 'fs';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from './server/config/db';
import { seedDatabase } from './server/seed/seedData';
import { errorHandler } from './server/middleware/errorHandler';
import authRoutes from './server/routes/authRoutes';
import dashboardRoutes from './server/routes/dashboardRoutes';
import departmentRoutes from './server/routes/departmentRoutes';
import designationRoutes from './server/routes/designationRoutes';
import employeeRoutes from './server/routes/employeeRoutes';
import salaryRoutes from './server/routes/salaryRoutes';
import attendanceRoutes from './server/routes/attendanceRoutes';
import leaveRoutes from './server/routes/leaveRoutes';
import payrollRoutes from './server/routes/payrollRoutes';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  await connectDatabase();
  await seedDatabase();

  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = new Set<string>(
    [
      process.env.CLIENT_URL,
      process.env.APP_URL,
      'http://localhost:3000',
      'http://localhost:5173',
      'http://127.0.0.1:3000',
      'http://127.0.0.1:5173',
    ].filter((v): v is string => Boolean(v && v.trim()))
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.has(origin)) return callback(null, true);
        if (origin.endsWith('.run.app') || origin.endsWith('.googleusercontent.com')) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  // CSRF origin guard for cookie-authenticated mutating API calls
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
    const hasBearer = req.headers.authorization?.startsWith('Bearer ');
    if (isMutating && !hasBearer && req.headers.cookie?.includes('ems_session=')) {
      const origin = req.headers.origin;
      const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
      if (origin && host) {
        try {
          const originHost = new URL(origin).host;
          if (originHost !== host && !allowedOrigins.has(origin)) {
            res.status(403).json({ success: false, message: 'Cross-origin request denied.' });
            return;
          }
        } catch {
          res.status(403).json({ success: false, message: 'Invalid request origin.' });
          return;
        }
      }
    }
    next();
  });

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    });
  });

  // API Modules
  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/departments', departmentRoutes);
  app.use('/api/designations', designationRoutes);
  app.use('/api/employees', employeeRoutes);
  app.use('/api/salaries', salaryRoutes);
  app.use('/api/attendance', attendanceRoutes);
  app.use('/api/leaves', leaveRoutes);
  app.use('/api/payroll', payrollRoutes);

  // Unknown API route
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ success: false, message: 'API endpoint not found.' });
  });

  // Error Handler
  app.use(errorHandler);

  // Vite dev middleware OR static production dist
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] Employee Management System running on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('[Fatal] Failed to start server:', err);
  process.exit(1);
});
