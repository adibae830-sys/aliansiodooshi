import type { IncomingMessage, ServerResponse } from 'node:http';
import type express from 'express';
import { createApiApp } from './server/createApp.ts';

let cachedApp: express.Express | null = null;

function getApp(): express.Express {
  if (!cachedApp) {
    cachedApp = createApiApp();
  }
  return cachedApp;
}

type VercelReq = IncomingMessage & {
  url?: string;
  originalUrl?: string;
};

export default function handler(req: VercelReq, res: ServerResponse) {
  try {
    const rawUrl = req.url || '/';
    if (rawUrl.startsWith('/api/index')) {
      const parsed = new URL(rawUrl, 'http://localhost');
      const pathParam = parsed.searchParams.get('__path');
      if (pathParam !== null) {
        parsed.searchParams.delete('__path');
        const cleanPath = pathParam.replace(/^\/+/, '');
        const qs = parsed.searchParams.toString();
        req.url = `/api${cleanPath ? `/${cleanPath}` : ''}${qs ? `?${qs}` : ''}`;
      } else if (req.originalUrl && !req.originalUrl.startsWith('/api/index')) {
        req.url = req.originalUrl;
      }
    }
    const app = getApp();
    return app(req as never, res as never);
  } catch (error) {
    console.error('Unhandled error in Vercel serverless handler:', error);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: false,
        stage: 'express_handler',
        error: error instanceof Error ? error.message : 'Internal server error',
      })
    );
  }
}
