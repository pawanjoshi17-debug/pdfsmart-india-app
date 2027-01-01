import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {fileURLToPath} from 'url';
import {processAiChat, processAiSummary} from './api/_ai.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  // Never allow browsers, proxies, or service workers to cache API responses or user document text
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });
  app.use(express.json({limit: '2mb'}));

  // Catch malformed JSON and >2MB payload errors cleanly and return JSON instead of HTML stack traces
  app.use(
    (
      err: {status?: number; type?: string; name?: string} | null,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (!err) {
        next();
        return;
      }
      if (err.type === 'entity.too.large' || err.name === 'PayloadTooLargeError' || err.status === 413) {
        res.status(413).json({
          error: 'The document text is too large for a single request (maximum 2 MB). Please try fewer pages.',
        });
        return;
      }
      if (err.type === 'entity.parse.failed' || err instanceof SyntaxError || err.status === 400) {
        res.status(400).json({
          error: 'Invalid JSON request payload.',
        });
        return;
      }
      next(err);
    },
  );

  // Lightweight in-memory sliding-window rate limiter for AI endpoints (20 req/min/IP)
  const AI_RATE_WINDOW_MS = 60_000;
  const AI_RATE_MAX_REQUESTS = 20;
  const aiRequestLog = new Map<string, number[]>();

  const aiCleanupTimer = setInterval(() => {
    const cutoff = Date.now() - AI_RATE_WINDOW_MS;
    for (const [ip, timestamps] of aiRequestLog.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        aiRequestLog.delete(ip);
      } else {
        aiRequestLog.set(ip, fresh);
      }
    }
  }, 60_000);
  aiCleanupTimer.unref();

  const aiRateLimiter: express.RequestHandler = (req, res, next) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const cutoff = now - AI_RATE_WINDOW_MS;
    const recent = (aiRequestLog.get(ip) || []).filter((ts) => ts > cutoff);

    if (recent.length >= AI_RATE_MAX_REQUESTS) {
      const oldest = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + AI_RATE_WINDOW_MS - now) / 1000));
      const language = (req.body as {language?: unknown} | undefined)?.language === 'hi' ? 'hi' : 'en';
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error:
          language === 'hi'
            ? `बहुत अधिक AI अनुरोध भेजे गए। कृपया ${retryAfterSec} सेकंड बाद दोबारा प्रयास करें।`
            : `Too many AI requests. Please wait ${retryAfterSec} seconds and try again.`,
      });
      return;
    }

    recent.push(now);
    aiRequestLog.set(ip, recent);
    next();
  };

  app.get('/api/health', (_req, res) => {
    res.json({status: 'ok', service: 'pdfsmart-india'});
  });

  // Fallback if Android Share Target POST hits the server before the service worker activates
  app.post('/share-target', (_req, res) => {
    res.redirect(303, '/?shared=error');
  });

  app.post('/api/ai-summary', aiRateLimiter, async (req, res) => {
    const result = await processAiSummary(req.body);
    return res.status(result.status).json(result.body);
  });

  app.post('/api/ai-chat', aiRateLimiter, async (req, res) => {
    const result = await processAiChat(req.body);
    return res.status(result.status).json(result.body);
  });

  // Return JSON 404 for any unmatched /api route instead of serving index.html
  app.all('/api/*', (_req, res) => {
    res.status(404).json({error: 'API endpoint not found.'});
  });

  if (!IS_PROD) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: {server: httpServer},
        ws: {server: httpServer},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        dotfiles: 'allow',
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (base === 'manifest.json') {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
          } else if (
            base === 'sw.js' ||
            base === 'sw-share-target.js' ||
            base.startsWith('workbox-') ||
            base === 'assetlinks.json'
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.use((_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PDFSmart India server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
