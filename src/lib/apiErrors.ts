export type TranslateFn = (
  key: string,
  fallbackOrParams?: string | Record<string, string | number>,
  paramsMaybe?: Record<string, string | number>
) => string;

export interface ApiErrorShape {
  code?: string;
  params?: Record<string, string | number>;
  message?: string;
  status?: number;
  meta?: Record<string, unknown>;
}

/**
 * Translates an error thrown by apiRequest/apiUploadBinary/apiDownloadBlob using `code` + `params`
 * when a matching `err.*` key exists in `ERP_I18N`; otherwise returns `error.message` verbatim.
 */
export function translateApiError(
  error: unknown,
  t: TranslateFn,
  fallback = ''
): string {
  if (error && typeof error === 'object') {
    const e = error as { code?: unknown; params?: unknown; message?: unknown };
    const messageFallback =
      typeof e.message === 'string' && e.message.trim() ? e.message : fallback;
    if (typeof e.code === 'string' && e.code.startsWith('err.')) {
      const params =
        e.params && typeof e.params === 'object' && !Array.isArray(e.params)
          ? (e.params as Record<string, string | number>)
          : undefined;
      return t(e.code, messageFallback, params);
    }
    if (messageFallback) {
      return messageFallback;
    }
  }
  return fallback;
}
