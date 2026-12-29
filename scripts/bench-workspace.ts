/**
 * Benchmark script for GET /api/workspace (full vs ?modules= vs ?mode=shell)
 * and paginated master list endpoints (/api/products, /api/partners, /api/boms, /api/inventory/lots).
 *
 * Usage:
 *   BENCH_BASE_URL="https://preview.example.vercel.app" \
 *   BENCH_TOKEN="<session_token>" \
 *   BENCH_COMPANY_ID="1" \
 *   BENCH_RUNS="3" \
 *   npx tsx scripts/bench-workspace.ts
 *
 * Alternatively pass BENCH_COOKIE="session=..." instead of BENCH_TOKEN.
 * Never commit real tokens or cookies to the repository.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

export interface BenchTarget {
  label: string;
  path: string;
}

export const DEFAULT_BENCH_TARGETS: BenchTarget[] = [
  { label: 'workspace (full)', path: '/api/workspace' },
  { label: 'workspace?modules=home', path: '/api/workspace?modules=home' },
  { label: 'workspace?modules=sales', path: '/api/workspace?modules=sales' },
  { label: 'workspace?modules=purchase', path: '/api/workspace?modules=purchase' },
  { label: 'workspace?modules=inventory', path: '/api/workspace?modules=inventory' },
  { label: 'workspace?modules=manufacturing', path: '/api/workspace?modules=manufacturing' },
  { label: 'workspace?modules=invoicing', path: '/api/workspace?modules=invoicing' },
  { label: 'workspace?modules=repair', path: '/api/workspace?modules=repair' },
  { label: 'workspace?modules=expenses', path: '/api/workspace?modules=expenses' },
  { label: 'workspace?mode=shell', path: '/api/workspace?mode=shell' },
  { label: 'products (limit=30)', path: '/api/products?limit=30&offset=0' },
  { label: 'partners (limit=30)', path: '/api/partners?limit=30&offset=0' },
  { label: 'boms (limit=30)', path: '/api/boms?limit=30&offset=0' },
  { label: 'inventory/lots (hide 0)', path: '/api/inventory/lots?limit=30&offset=0' },
];

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface BenchStats {
  minMs: number;
  avgMs: number;
  maxMs: number;
}

export function computeBenchStats(samplesMs: number[]): BenchStats {
  if (samplesMs.length === 0) return { minMs: 0, avgMs: 0, maxMs: 0 };
  const sorted = [...samplesMs].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    minMs: Math.round(sorted[0]),
    avgMs: Math.round(sum / sorted.length),
    maxMs: Math.round(sorted[sorted.length - 1]),
  };
}

export function summarizeTopKeys(rawJson: string, topN = 2): string {
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return '-';
    const entries = Object.entries(parsed)
      .map(([k, v]) => ({
        key: k,
        bytes: Buffer.byteLength(JSON.stringify(v) ?? 'null', 'utf8'),
      }))
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, topN);
    return entries.map((e) => `${e.key}:${formatBytes(e.bytes)}`).join(', ');
  } catch {
    return '-';
  }
}

interface BenchRow {
  label: string;
  status: number;
  rawBytes: number;
  gzipBytes: number;
  minMs: number;
  avgMs: number;
  maxMs: number;
  heaviest: string;
}

function padCell(text: string, width: number, right = false): string {
  const s = text.length > width ? `${text.slice(0, width - 1)}…` : text;
  return right ? s.padStart(width) : s.padEnd(width);
}

export function formatBenchTable(rows: BenchRow[]): string {
  const header = [
    padCell('Endpoint', 30),
    padCell('HTTP', 4, true),
    padCell('Raw', 9, true),
    padCell('Gzip', 9, true),
    padCell('Min', 7, true),
    padCell('Avg', 7, true),
    padCell('Max', 7, true),
    padCell('Heaviest Keys', 32),
  ].join(' | ');
  const sep = '-'.repeat(header.length);
  const lines = rows.map((r) =>
    [
      padCell(r.label, 30),
      padCell(String(r.status), 4, true),
      padCell(formatBytes(r.rawBytes), 9, true),
      padCell(formatBytes(r.gzipBytes), 9, true),
      padCell(`${r.minMs}ms`, 7, true),
      padCell(`${r.avgMs}ms`, 7, true),
      padCell(`${r.maxMs}ms`, 7, true),
      padCell(r.heaviest, 32),
    ].join(' | ')
  );
  return [header, sep, ...lines].join('\n');
}

async function runBench() {
  const baseUrl = String(process.env.BENCH_BASE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
  const token = String(process.env.BENCH_TOKEN ?? '').trim();
  const cookie = String(process.env.BENCH_COOKIE ?? '').trim();
  const companyId = String(process.env.BENCH_COMPANY_ID ?? '').trim();
  const runsRaw = Number(process.env.BENCH_RUNS ?? '3');
  const runs = Number.isFinite(runsRaw) ? Math.min(10, Math.max(1, Math.trunc(runsRaw))) : 3;

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  if (companyId) headers['x-company-id'] = companyId;

  console.log(`[BENCH] Base: ${baseUrl} | Runs/endpoint: ${runs}`);
  if (!token && !cookie) {
    console.warn('[BENCH] Peringatan: BENCH_TOKEN / BENCH_COOKIE belum di-set (kemungkinan HTTP 401).');
  }

  const rows: BenchRow[] = [];
  for (const target of DEFAULT_BENCH_TARGETS) {
    const samples: number[] = [];
    let lastStatus = 0;
    let lastBody = '';
    for (let i = 0; i < runs; i++) {
      const t0 = performance.now();
      const res = await fetch(`${baseUrl}${target.path}`, { headers });
      const text = await res.text();
      const elapsed = performance.now() - t0;
      samples.push(elapsed);
      lastStatus = res.status;
      lastBody = text;
    }
    const rawBuf = Buffer.from(lastBody, 'utf8');
    const gzipBuf = gzipSync(rawBuf);
    const stats = computeBenchStats(samples);
    rows.push({
      label: target.label,
      status: lastStatus,
      rawBytes: rawBuf.byteLength,
      gzipBytes: gzipBuf.byteLength,
      ...stats,
      heaviest: lastStatus >= 200 && lastStatus < 300 ? summarizeTopKeys(lastBody) : '-',
    });
  }

  console.log('\n' + formatBenchTable(rows) + '\n');
  const overVercel = rows.filter((r) => r.rawBytes > 4.5 * 1024 * 1024);
  if (overVercel.length > 0) {
    console.log(
      `[BENCH-WARN] ${overVercel.length} endpoint melebihi batas respons Vercel Function 4.5 MB: ${overVercel
        .map((r) => `${r.label} (${formatBytes(r.rawBytes)})`)
        .join(', ')}`
    );
  }
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  runBench().catch((err) => {
    console.error('[BENCH ERROR]', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
