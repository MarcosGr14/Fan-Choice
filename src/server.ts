// ==============================================================================
// K-POP / J-POP RANKINGS LEAGUE: EXPRESS REST APPLICATION SERVER
// ==============================================================================

import express from 'express';
import compression from 'compression';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { CONFIG } from './config';
import { securityHeaders, corsMiddleware, rateLimiter } from './middleware/security';
import apiRouter from './routes/api';
import { startAutoSync } from './services/autoSync';
import { leagueStore } from './repositories/leagueStore';

export { startAutoSync, leagueStore };
export const app = express();
app.disable('x-powered-by');

const publicReads = new Set([
  '/health', '/league/overview', '/league/artists', '/league/listening-history',
  '/idols', '/periodic', '/archive/seasons',
]);

// Security and CORS
app.use(securityHeaders);
app.use(corsMiddleware);

// Only public data and static text are eligible for compression.
app.use(compression({
  threshold: 1024,
  filter(req, res) {
    if (res.statusCode !== 200 || !['GET', 'HEAD'].includes(req.method)) return false;
    if (req.path.startsWith('/api/')) {
      const route = req.path.slice('/api/v1'.length);
      if (!req.path.startsWith('/api/v1/') || (!publicReads.has(route) && route !== '/acting')) return false;
    }
    return compression.filter(req, res);
  },
}));

app.use('/api/v1', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// Body parsers
app.use('/api/v1', rateLimiter(240));
app.post('/api/v1/auth/login', rateLimiter(10));
app.post('/api/v1/idols/votes', rateLimiter(30));
app.post('/api/v1/periodic/votes', rateLimiter(20));
app.post('/api/v1/daily-luck/:action(roll|choose)', rateLimiter(20));
app.post('/api/v1/special-events', rateLimiter(20));
app.post('/api/v1/acting', rateLimiter(40));
app.use('/api/v1', express.json({ limit: '32kb', inflate: false }),
  express.urlencoded({ extended: true, limit: '32kb', inflate: false }));

// Global Health Check
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', server: 'rankings-league-api', timestamp: new Date().toISOString() });
});

// API v1 Routing
app.use('/api/v1', (req, res, next) => {
  if (req.path === '/acting' && ['GET', 'HEAD'].includes(req.method)) return next();
  // Read-only views can use the committed snapshot without waiting for writes.
  // Mutations still pass through the serialized fresh-state path below.
  const snapshotReads = ['/daily-luck', '/music-engagement', '/votes/today',
    '/idols/me', '/periodic/me', '/special-events'];
  if (['GET', 'HEAD'].includes(req.method) && snapshotReads.includes(req.path)) {
    leagueStore.refreshPublicSnapshotIfDue();
    return next();
  }
  if ((req.method === 'GET' || req.method === 'HEAD') &&
      (publicReads.has(req.path) || /^\/weekly-highlights\/(?:artist|idol|acting)$/.test(req.path) || /^\/profiles\/(?:artist|idol|acting)\/[^/]+$/.test(req.path) || /^\/archive\/seasons\/[^/]+$/.test(req.path))) {
    if (req.path !== '/health' && req.path !== '/league/listening-history') leagueStore.refreshPublicSnapshotIfDue();
    return next();
  }
  void leagueStore.withFreshState(async () => {
    // A request may disconnect while waiting for the shared state lock.
    // Its close event has already fired; do not wait forever and retain the lock.
    if (res.destroyed || res.writableEnded) return;
    await new Promise<void>((resolve) => {
      res.once('finish', resolve);
      res.once('close', resolve);
      next();
    });
    // A disconnected client still owns the write until its handler settles.
    await res.locals.apiCompletion?.catch(() => undefined);
  }).catch(next);
}, apiRouter);
app.use((error: { type?: string; code?: string }, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) return next(error);
  const validation = {
    'entity.parse.failed': [400, 'INVALID_BODY', 'El cuerpo de la solicitud no es válido.'],
    'entity.too.large': [413, 'BODY_TOO_LARGE', 'La solicitud supera el tamaño permitido.'],
    'encoding.unsupported': [415, 'UNSUPPORTED_ENCODING', 'La codificación de la solicitud no es compatible.'],
    'charset.unsupported': [415, 'UNSUPPORTED_CHARSET', 'El juego de caracteres no es compatible.'],
  } as const;
  const entry = error.type && Object.hasOwn(validation, error.type) ? validation[error.type as keyof typeof validation] : undefined;
  if (entry) return res.status(entry[0]).json({ success: false, errorCode: entry[1], error: entry[2] });

  const code = /^[A-Z0-9_]{2,40}$/.test(error.code ?? '') ? error.code : 'UNKNOWN';
  console.error('[API] Error interno', code);
  res.status(503).json({ success: false, errorCode: 'SERVICE_UNAVAILABLE', error: 'No se pudo completar la operación. Inténtalo de nuevo.' });
});

// Serve the built UI when deployed together with the API.
const distDir = fileURLToPath(new URL('../dist/', import.meta.url));
if (CONFIG.NODE_ENV === 'production' && existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir, { setHeaders: (res, file) => {
    if (path.dirname(file) === path.join(distDir, 'assets') && /-[A-Za-z0-9_-]{8}\.[a-z0-9]+$/.test(file)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (/\.(?:html|webmanifest)$/.test(file) || path.basename(file) === 'sw.js') {
      res.setHeader('Cache-Control', 'no-cache');
    }
  } }));
  app.get('*', (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.type('html').send('<!doctype html><html lang="es"><meta charset="utf-8"><title>Rankings League API</title><h1>Rankings League API</h1><p>La API está funcionando. Para abrir la interfaz, ejecuta <code>npm run dev</code>.</p><p><a href="http://localhost:3000">Abrir la aplicación local</a></p><p><a href="/api/v1/health">Estado de la API</a></p></html>');
  });
}

// 404 Handler
app.use((_req, res) => {
  res.status(404).json({ success: false, error: 'Endpoint no encontrado.' });
});

// Start listening if run directly
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const port = CONFIG.PORT;

  // Primero se cargan los datos de la base de datos (si hay DATABASE_URL) y
  // recién después se abre el puerto, para no atender peticiones con datos de ejemplo.
  leagueStore
    .initFromDatabase()
    .then(() => {
      const stopSync = startAutoSync();
      process.once('SIGTERM', () => { stopSync(); void leagueStore.close().finally(() => process.exit(0)); });
      app.listen(port, () => {
        console.log(`🚀 [RankingsLeague] Servidor REST API escuchando en http://127.0.0.1:${port}`);
        console.log(`📌 Base URL: http://127.0.0.1:${port}/api/v1`);
        console.log(`⏱️ Zona Horaria: ${CONFIG.LEAGUE_TIMEZONE}`);
        console.log(`💾 Almacenamiento: ${leagueStore.isPersistent() ? 'Postgres (Supabase)' : 'memoria (modo demo)'}`);
      });
    })
    .catch((err: any) => {
      console.error('❌ [RankingsLeague] No se pudo iniciar:', err.message);
      process.exit(1);
    });
}