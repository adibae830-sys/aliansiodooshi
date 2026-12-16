/**
 * Lightweight, bounded, short-TTL in-memory caches strictly scoped by user/session/company.
 * NEVER shared across different users or companies. Every related mutation explicitly invalidates
 * affected entries immediately so multi-company RBAC & company switches remain consistent.
 */

interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
}

class BoundedTtlCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly maxSize: number;

  constructor(maxSize = 500) {
    this.maxSize = maxSize;
  }

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAtMs) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number): void {
    if (this.store.size >= this.maxSize && !this.store.has(key)) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      value,
      expiresAtMs: Date.now() + ttlMs,
    });
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  deleteByPrefix(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  deleteWhere(predicate: (key: string, value: T) => boolean): void {
    for (const [key, entry] of this.store.entries()) {
      if (predicate(key, entry.value)) {
        this.store.delete(key);
      }
    }
  }

  clear(): void {
    this.store.clear();
  }
}

export const sessionUserCache = new BoundedTtlCache<{
  user: unknown;
  sessionExpiresAtMs: number;
}>(500);

export const userCompaniesCache = new BoundedTtlCache<unknown[]>(500);
export const workspaceCompaniesCache = new BoundedTtlCache<unknown[]>(200);
export const warehouseMasterCache = new BoundedTtlCache<{
  warehouses: unknown[];
  warehouseLocations: unknown[];
}>(200);
export const settingsMasterCache = new BoundedTtlCache<{
  appSettings: unknown;
  companySettings: unknown;
}>(300);
export const userPreferencesCache = new BoundedTtlCache<unknown>(500);
export const documentPrintTemplatesCache = new BoundedTtlCache<unknown>(300);

export function invalidateSessionCacheByTokenHash(tokenHash: string): void {
  sessionUserCache.delete(tokenHash);
}

export function invalidateSessionCacheByUserId(userId: number): void {
  sessionUserCache.deleteWhere((_k, val) => {
    const u = val?.user as { id?: number } | undefined;
    return u?.id === userId;
  });
}

export function invalidateAllSessionCaches(): void {
  sessionUserCache.clear();
}

export function invalidateUserCompaniesCache(userId?: number): void {
  if (typeof userId === 'number') {
    userCompaniesCache.deleteByPrefix(`${userId}:`);
  } else {
    userCompaniesCache.clear();
  }
}

export function invalidateWorkspaceCompaniesCache(workspaceOwnerId?: number): void {
  if (typeof workspaceOwnerId === 'number') {
    workspaceCompaniesCache.delete(String(workspaceOwnerId));
  } else {
    workspaceCompaniesCache.clear();
  }
}

export function invalidateWarehouseMasterCache(): void {
  warehouseMasterCache.clear();
}

export function invalidateSettingsMasterCache(userId?: number): void {
  if (typeof userId === 'number') {
    settingsMasterCache.deleteByPrefix(`${userId}:`);
  } else {
    settingsMasterCache.clear();
  }
}

export function invalidateUserPreferencesCache(userId?: number): void {
  if (typeof userId === 'number') {
    userPreferencesCache.delete(String(userId));
  } else {
    userPreferencesCache.clear();
  }
}

export function invalidateDocumentPrintTemplatesCache(companyId?: number): void {
  if (typeof companyId === 'number') {
    documentPrintTemplatesCache.deleteByPrefix(`${companyId}:`);
  } else {
    documentPrintTemplatesCache.clear();
  }
}

export function invalidateAllCompanyContextCaches(workspaceOwnerId?: number): void {
  invalidateUserCompaniesCache();
  invalidateWorkspaceCompaniesCache(workspaceOwnerId);
  invalidateSettingsMasterCache();
  invalidateDocumentPrintTemplatesCache();
  invalidateAllSessionCaches();
}
