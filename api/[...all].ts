import type { IncomingMessage, ServerResponse } from 'node:http';

type RequestHandler = (req: IncomingMessage, res: ServerResponse) => unknown;
let cachedHandler: RequestHandler | null = null;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    if (!cachedHandler) {
      const mod = (await import('./_server.cjs')) as {
        default?: RequestHandler | { default?: RequestHandler };
      };
      const candidate =
        typeof mod.default === 'function' ? mod.default : mod.default?.default;
      if (typeof candidate !== 'function') {
        throw new Error('Serverless handler export tidak ditemukan di _server.cjs');
      }
      cachedHandler = candidate;
    }
    return await cachedHandler(req, res);
  } catch (error) {
    console.error('Vercel function bootstrap failed:', error);
    const err = error as { code?: string; message?: string; stack?: string };
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: false,
        stage: 'vercel_bootstrap',
        code: err?.code || null,
        error: err?.message || String(error),
        stack: err?.stack ? err.stack.split('\n').slice(0, 6) : [],
      })
    );
  }
}
