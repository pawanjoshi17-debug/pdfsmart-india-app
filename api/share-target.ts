import type {ServerlessRequest, ServerlessResponse} from './_shared.js';
import {setApiSecurityHeaders} from './_shared.js';

// Fallback if Android Share Target POST hits Vercel before the service worker activates
export default function handler(_req: ServerlessRequest, res: ServerlessResponse): void {
  setApiSecurityHeaders(res);
  res.statusCode = 303;
  res.setHeader('Location', '/?shared=error');
  res.end();
}
