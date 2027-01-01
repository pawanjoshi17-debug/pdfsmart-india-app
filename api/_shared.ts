import type {IncomingMessage, ServerResponse} from 'node:http';

export interface ServerlessRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

export interface ServerlessResponse extends ServerResponse {
  status?: (code: number) => ServerlessResponse;
  json?: (data: unknown) => ServerlessResponse;
}

export interface ApiResult<T = unknown> {
  status: number;
  body: T;
}

export const MAX_JSON_BODY_BYTES = 2 * 1024 * 1024; // 2 MB

export function setApiSecurityHeaders(res: ServerResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

export function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  setApiSecurityHeaders(res);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export function getClientIp(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export class BodyParseError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function readJsonBody(req: ServerlessRequest): Promise<unknown> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      return req.body;
    }
    if (Buffer.isBuffer(req.body)) {
      if (req.body.byteLength > MAX_JSON_BODY_BYTES) {
        throw new BodyParseError(
          413,
          'The document text is too large for a single request (maximum 2 MB). Please try fewer pages.',
        );
      }
      const text = req.body.toString('utf8');
      if (!text.trim()) return {};
      try {
        return JSON.parse(text);
      } catch {
        throw new BodyParseError(400, 'Invalid JSON request payload.');
      }
    }
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_JSON_BODY_BYTES) {
        throw new BodyParseError(
          413,
          'The document text is too large for a single request (maximum 2 MB). Please try fewer pages.',
        );
      }
      if (!req.body.trim()) return {};
      try {
        return JSON.parse(req.body);
      } catch {
        throw new BodyParseError(400, 'Invalid JSON request payload.');
      }
    }
  }

  return await new Promise<unknown>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    const fail = (err: BodyParseError) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    };

    req.on('data', (chunk: Buffer | string) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.byteLength;
      if (totalBytes > MAX_JSON_BODY_BYTES) {
        fail(
          new BodyParseError(
            413,
            'The document text is too large for a single request (maximum 2 MB). Please try fewer pages.',
          ),
        );
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new BodyParseError(400, 'Invalid JSON request payload.'));
      }
    });

    req.on('error', () => {
      fail(new BodyParseError(400, 'Failed to read request body.'));
    });
  });
}

// Lightweight sliding-window rate limiter (20 req/min/IP).
// On serverless platforms this applies per warm instance; no dangling setInterval is created.
const AI_RATE_WINDOW_MS = 60_000;
const AI_RATE_MAX_REQUESTS = 20;
const aiRequestLog = new Map<string, number[]>();

export function checkAiRateLimit(ip: string, language: 'en' | 'hi'): {allowed: true} | {allowed: false; retryAfterSec: number; error: string} {
  const now = Date.now();
  const cutoff = now - AI_RATE_WINDOW_MS;

  if (aiRequestLog.size > 500) {
    for (const [key, timestamps] of aiRequestLog.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        aiRequestLog.delete(key);
      } else {
        aiRequestLog.set(key, fresh);
      }
    }
  }

  const recent = (aiRequestLog.get(ip) || []).filter((ts) => ts > cutoff);
  if (recent.length >= AI_RATE_MAX_REQUESTS) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + AI_RATE_WINDOW_MS - now) / 1000));
    return {
      allowed: false,
      retryAfterSec,
      error:
        language === 'hi'
          ? `बहुत अधिक AI अनुरोध भेजे गए। कृपया ${retryAfterSec} सेकंड बाद दोबारा प्रयास करें।`
          : `Too many AI requests. Please wait ${retryAfterSec} seconds and try again.`,
    };
  }

  recent.push(now);
  aiRequestLog.set(ip, recent);
  return {allowed: true};
}
