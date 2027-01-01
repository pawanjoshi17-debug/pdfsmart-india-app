import type {ServerlessRequest, ServerlessResponse} from './_shared.js';
import {BodyParseError, checkAiRateLimit, getClientIp, readJsonBody, sendJson} from './_shared.js';
import {processAiSummary} from './_ai.js';

export default async function handler(req: ServerlessRequest, res: ServerlessResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, {error: 'Method not allowed.'});
    return;
  }

  let body: unknown;
  try {
    body = await readJsonBody(req);
  } catch (err: unknown) {
    const status = err instanceof BodyParseError ? err.status : 400;
    const message = err instanceof Error ? err.message : 'Invalid JSON request payload.';
    sendJson(res, status, {error: message});
    return;
  }

  const language = (body as {language?: unknown} | undefined)?.language === 'hi' ? 'hi' : 'en';
  const rate = checkAiRateLimit(getClientIp(req), language);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    sendJson(res, 429, {error: rate.error});
    return;
  }

  const result = await processAiSummary(body);
  sendJson(res, result.status, result.body);
}
