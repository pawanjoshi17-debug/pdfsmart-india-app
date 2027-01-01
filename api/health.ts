import type {ServerlessRequest, ServerlessResponse} from './_shared.js';
import {sendJson} from './_shared.js';

export default function handler(req: ServerlessRequest, res: ServerlessResponse): void {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    sendJson(res, 405, {error: 'Method not allowed.'});
    return;
  }
  sendJson(res, 200, {status: 'ok', service: 'pdfsmart-india'});
}
