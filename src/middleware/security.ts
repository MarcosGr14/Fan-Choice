// ==============================================================================
// K-POP / J-POP RANKINGS LEAGUE: SECURITY HEADERS, CORS & RATE LIMITER
// ==============================================================================

import { isIP } from 'node:net';
import { Request, Response, NextFunction } from 'express';

export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
}

export function corsMiddleware(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, x-auth-token');

  if (_req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
}

// Counters are independent per limiter and release expired addresses.
export function rateLimiter(limit: number, windowMs = 60_000) {
  const addresses = new Map<string, { count: number; expires: number }>();
  const behindRailway = process.env.NODE_ENV === 'production' && !!process.env.RAILWAY_ENVIRONMENT_ID;
  let sweepAt = 0;
  return (req: Request, res: Response, next: NextFunction) => {
    const edgeIp = behindRailway ? req.get('X-Real-IP') : undefined;
    const ip = edgeIp && isIP(edgeIp) ? edgeIp : req.socket.remoteAddress ?? 'unknown';
    const now = Date.now();
    if (now >= sweepAt) {
      for (const [address, record] of addresses) {
        if (record.expires <= now) addresses.delete(address);
      }
      sweepAt = now + windowMs;
    }
    let record = addresses.get(ip);
    if (!record || record.expires <= now) {
      if (!record && addresses.size >= 4096) {
        res.setHeader('Retry-After', String(Math.max(1, Math.ceil((sweepAt - now) / 1000))));
        return res.status(429).json({ success: false, errorCode: 'RATE_LIMIT', error: 'Demasiadas solicitudes. Intenta más tarde.' });
      }
      record = { count: 0, expires: now + windowMs };
      addresses.set(ip, record);
    }
    record.count += 1;
    if (record.count > limit) {
      res.setHeader('Retry-After', String(Math.ceil((record.expires - now) / 1000)));
      return res.status(429).json({ success: false, errorCode: 'RATE_LIMIT', error: 'Demasiadas solicitudes. Intenta más tarde.' });
    }
    next();
  };
}
