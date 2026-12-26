import { apiRequest } from './api';

export type OverviewTrendDays = 7 | 30;

export type OverviewChipKey =
  | 'gr'
  | 'qc'
  | 'pickup'
  | 'pick'
  | 'fg'
  | 'return'
  | 'waiting'
  | 'active'
  | 'batch'
  | 'client_mat';

export interface OverviewTrendPoint {
  date: string;
  value: number;
}

export interface InventoryOverviewTrendChipResult {
  available: boolean;
  points: OverviewTrendPoint[];
  reason?: 'missing_timestamps';
}

export interface InventoryOverviewTrendsResponse {
  days: OverviewTrendDays;
  asOf: string;
  chips: Record<OverviewChipKey, InventoryOverviewTrendChipResult>;
}

const CACHE_TTL_MS = 60_000;
const TRENDS_PERIOD_STORAGE_KEY = 'inventory_overview_trend_days_v1';

interface CacheEntry {
  expiresAt: number;
  data: InventoryOverviewTrendsResponse;
}

const trendsCache = new Map<string, CacheEntry>();

function buildCacheKey(companyKey: string, days: OverviewTrendDays): string {
  return `${companyKey}::${days}`;
}

export function getSavedOverviewTrendDays(): OverviewTrendDays {
  try {
    const raw = window.localStorage.getItem(TRENDS_PERIOD_STORAGE_KEY);
    return raw === '30' ? 30 : 7;
  } catch {
    return 7;
  }
}

export function saveOverviewTrendDays(days: OverviewTrendDays): void {
  try {
    window.localStorage.setItem(TRENDS_PERIOD_STORAGE_KEY, String(days));
  } catch {
    // Ignore storage quota or sandbox errors
  }
}

export function getCachedOverviewTrends(
  companyKey: string,
  days: OverviewTrendDays
): InventoryOverviewTrendsResponse | null {
  const key = buildCacheKey(companyKey, days);
  const entry = trendsCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    trendsCache.delete(key);
    return null;
  }
  return entry.data;
}

export async function fetchInventoryOverviewTrends(
  companyKey: string,
  days: OverviewTrendDays,
  getToken: () => Promise<string | null>
): Promise<InventoryOverviewTrendsResponse> {
  const cached = getCachedOverviewTrends(companyKey, days);
  if (cached) return cached;

  const data = await apiRequest<InventoryOverviewTrendsResponse>(
    `/api/inventory/overview-trends?days=${days}`,
    getToken,
    { method: 'GET' }
  );

  trendsCache.set(buildCacheKey(companyKey, days), {
    expiresAt: Date.now() + CACHE_TTL_MS,
    data,
  });
  return data;
}
