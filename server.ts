import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { isDatabaseConfigured } from './src/db/config.ts';
import { closeDbPool } from './src/db/pool.ts';
import {
  createApiRateLimiter,
  createAuthProbeRateLimiter,
  createCorsMiddleware,
  createSecurityHeadersMiddleware,
} from './src/middleware/security.middleware.ts';
import { createAccountingRouter } from './src/modules/accounting/routes/accounting.routes.ts';
import { createSubledgersRouter } from './src/modules/subledgers/routes/subledgers.routes.ts';
import { createTakeoffPdfRouter } from './src/modules/takeoff/takeoffPdf.routes.ts';
import { createTenantSecurityRouter } from './src/modules/tenants/tenants.routes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApiErrorMiddleware() {
  return (err: unknown, _req: Request, res: Response, next: NextFunction): void => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const errObj = err as { type?: string; status?: number; statusCode?: number; message?: string };
    if (err instanceof SyntaxError && (errObj.status === 400 || errObj.type === 'entity.parse.failed')) {
      res.status(400).json({
        ok: false,
        error: { code: 'INVALID_JSON_BODY', message: 'Malformed JSON request payload.' },
      });
      return;
    }
    if (errObj.type === 'entity.too.large' || errObj.status === 413) {
      res.status(413).json({
        ok: false,
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'حجم الطلب يتجاوز الحد الأقصى المسموح به (50MB).',
        },
      });
      return;
    }
    const status = typeof errObj.statusCode === 'number' ? errObj.statusCode : 500;
    res.status(status).json({
      ok: false,
      error: {
        code: status >= 500 ? 'INTERNAL_SERVER_ERROR' : 'API_ERROR',
        message: status >= 500 ? 'Internal server error.' : String(errObj.message || 'Request failed.'),
      },
    });
  };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(createSecurityHeadersMiddleware());
  app.use('/api', createCorsMiddleware());

  // Safe operational readiness check (never leaks secrets or infrastructure details)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'al-bunyan-api',
      databaseConfigured: isDatabaseConfigured(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  app.use('/api', createApiRateLimiter());

  // Mount PDF Drawing Quantity Extraction route before global middlewares
  app.use('/api/takeoff', createTakeoffPdfRouter());

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // Mount AL BUNYAN Financial Core Accounting Engine routes (Phase 1B)
  app.use('/api/v1/accounting', createAccountingRouter());

  // Mount AL BUNYAN AR/AP Sub-Ledgers & Bank Reconciliation routes (Phase 1C)
  app.use('/api/v1/subledgers', createSubledgersRouter());

  // Mount AL BUNYAN Multi-Tenant Auth & Membership Security API routes (Phase 1A)
  app.use('/api/v1', createAuthProbeRateLimiter(), createTenantSecurityRouter());

  // API JSON 404 handler (prevents falling through to HTML SPA fallback)
  app.use('/api', (_req, res) => {
    res.status(404).json({
      ok: false,
      error: { code: 'API_ROUTE_NOT_FOUND', message: 'API endpoint not found.' },
    });
  });

  // Safe JSON API error middleware (malformed JSON, payload limits, unhandled errors)
  app.use('/api', createApiErrorMiddleware());

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[BUNYAN SERVER] Listening on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'development'})`);
  });

  let shuttingDown = false;
  const gracefulShutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[BUNYAN SERVER] Received ${signal}; closing HTTP server and PostgreSQL pool...`);
    httpServer.close(async () => {
      try {
        await closeDbPool();
      } catch {
        // ignore close error on shutdown
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectEntry) {
  void startServer();
}

