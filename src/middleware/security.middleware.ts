import cors, { type CorsOptions } from 'cors';
import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';

export function buildAllowedCorsOrigins(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const allowed = new Set<string>();

  const addOrigin = (raw?: string) => {
    if (!raw) return;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('MY_')) return;
    try {
      const parsed = new URL(trimmed);
      allowed.add(parsed.origin);
    } catch {
      // Ignore malformed origin entries cleanly
    }
  };

  addOrigin(env.APP_URL);
  if (env.CORS_ALLOWED_ORIGINS) {
    for (const entry of env.CORS_ALLOWED_ORIGINS.split(',')) {
      addOrigin(entry);
    }
  }

  if (env.NODE_ENV !== 'production') {
    allowed.add('http://localhost:3000');
    allowed.add('http://127.0.0.1:3000');
    allowed.add('http://localhost:5173');
    allowed.add('http://127.0.0.1:5173');
  }

  return allowed;
}

export function createSecurityHeadersMiddleware() {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'blob:', 'https://apis.google.com'],
        workerSrc: ["'self'", 'blob:'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://*.googleusercontent.com', 'https://*.googleapis.com'],
        connectSrc: [
          "'self'",
          'ws:',
          'wss:',
          'https://*.googleapis.com',
          'https://*.firebaseio.com',
          'https://*.firebaseapp.com',
          'https://securetoken.google.com',
          'https://identitytoolkit.googleapis.com',
          'https://*.cloudfunctions.net',
        ],
        frameSrc: ["'self'", 'https://*.firebaseapp.com', 'https://accounts.google.com'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: [
          "'self'",
          'https://aistudio.google.com',
          'https://*.google.com',
          'https://*.googleusercontent.com',
          'https://*.run.app',
          'http://localhost:*',
          'http://127.0.0.1:*',
        ],
        upgradeInsecureRequests: null,
      },
    },
    xFrameOptions: false,
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });
}

export function createCorsMiddleware(env: NodeJS.ProcessEnv = process.env) {
  const allowedOrigins = buildAllowedCorsOrigins(env);

  return (req: Request, res: Response, next: NextFunction): void => {
    const requestHost = req.headers.host;
    const corsOptions: CorsOptions = {
      origin(origin, callback) {
        // Same-origin / non-browser requests without Origin header are allowed
        if (!origin) {
          callback(null, true);
          return;
        }
        if (allowedOrigins.has(origin)) {
          callback(null, true);
          return;
        }
        try {
          const parsed = new URL(origin);
          if (requestHost && parsed.host === requestHost) {
            callback(null, true);
            return;
          }
        } catch {
          // Malformed Origin header
        }
        callback(new CorsOriginRejectedError(`Origin "${origin}" is not in the explicit CORS allowlist.`));
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-Id', 'X-Request-Id'],
      credentials: true,
      maxAge: 600,
    };

    const handler = cors(corsOptions);
    handler(req, res, (err) => {
      if (err instanceof CorsOriginRejectedError) {
        res.status(403).json({
          ok: false,
          error: {
            code: 'CORS_ORIGIN_DENIED',
            message: 'Request origin is not permitted by CORS policy.',
          },
        });
        return;
      }
      if (err) {
        next(err);
        return;
      }
      next();
    });
  };
}

class CorsOriginRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CorsOriginRejectedError';
  }
}

export function createApiRateLimiter(maxRequests = 180) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: maxRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      ok: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many API requests. Please wait before retrying.',
      },
    },
  });
}

export function createAuthProbeRateLimiter(maxRequests = 40) {
  return rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: maxRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      ok: false,
      error: {
        code: 'AUTH_RATE_LIMIT_EXCEEDED',
        message: 'Too many authentication or tenant probes. Please retry shortly.',
      },
    },
  });
}
