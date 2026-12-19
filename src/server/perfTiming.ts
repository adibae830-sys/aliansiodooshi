import { AsyncLocalStorage } from 'node:async_hooks';
import type { Response } from 'express';

export interface PerfTimingEntry {
  name: string;
  durMs: number;
  desc?: string;
}

export interface PerfTracker {
  entries: PerfTimingEntry[];
  startedAt: number;
  record(name: string, durMs: number, desc?: string): void;
}

const perfStorage = new AsyncLocalStorage<PerfTracker>();

export function sanitizeTimingName(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  return cleaned || 'metric';
}

export function createPerfTracker(): PerfTracker {
  const entries: PerfTimingEntry[] = [];
  return {
    entries,
    startedAt: performance.now(),
    record(name: string, durMs: number, desc?: string) {
      if (!Number.isFinite(durMs) || durMs < 0) return;
      entries.push({
        name: sanitizeTimingName(name),
        durMs: Math.round(durMs * 10) / 10,
        ...(desc ? { desc: desc.replace(/"/g, "'") } : {}),
      });
    },
  };
}

export function getCurrentPerfTracker(): PerfTracker | undefined {
  return perfStorage.getStore();
}

export async function runWithPerfTracker<T>(
  fn: (tracker: PerfTracker) => Promise<T>,
  existing?: PerfTracker
): Promise<{ result: T; tracker: PerfTracker }> {
  const tracker = existing ?? createPerfTracker();
  const result = await perfStorage.run(tracker, () => fn(tracker));
  return { result, tracker };
}

export function recordTiming(name: string, durMs: number, desc?: string): void {
  const tracker = perfStorage.getStore();
  if (!tracker) return;
  tracker.record(name, durMs, desc);
}

export async function timeAsync<T>(name: string, fn: () => Promise<T> | T, desc?: string): Promise<T> {
  const tracker = perfStorage.getStore();
  if (!tracker) {
    return await fn();
  }
  const t0 = performance.now();
  try {
    return await fn();
  } finally {
    tracker.record(name, performance.now() - t0, desc);
  }
}

export function formatServerTimingHeader(entries: PerfTimingEntry[]): string {
  return entries
    .map((entry) => {
      const base = `${sanitizeTimingName(entry.name)};dur=${entry.durMs.toFixed(1)}`;
      return entry.desc ? `${base};desc="${entry.desc.replace(/"/g, "'")}"` : base;
    })
    .join(', ');
}

export function appendServerTimingHeader(res: Response, entries: PerfTimingEntry[]): void {
  if (!entries.length || res.headersSent) return;
  const formatted = formatServerTimingHeader(entries);
  if (!formatted) return;
  const existing = res.getHeader('Server-Timing');
  if (typeof existing === 'string' && existing.trim()) {
    res.setHeader('Server-Timing', `${existing}, ${formatted}`);
  } else if (Array.isArray(existing) && existing.length > 0) {
    res.setHeader('Server-Timing', `${existing.join(', ')}, ${formatted}`);
  } else {
    res.setHeader('Server-Timing', formatted);
  }
}
