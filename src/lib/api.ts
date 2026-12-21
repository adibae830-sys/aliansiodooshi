let activeCompanyHeaderId: number | null = null;
let selectedCompanyHeaderIds: number[] = [];

export function setActiveCompanyHeaderId(companyId: number | null) {
  activeCompanyHeaderId =
    typeof companyId === 'number' && Number.isInteger(companyId) && companyId > 0
      ? companyId
      : null;
}

export function getActiveCompanyHeaderId(): number | null {
  return activeCompanyHeaderId;
}

export function setSelectedCompanyHeaderIds(companyIds: number[]) {
  selectedCompanyHeaderIds = Array.from(
    new Set(
      (companyIds || []).filter((id) => typeof id === 'number' && Number.isInteger(id) && id > 0)
    )
  );
}

export function getSelectedCompanyHeaderIds(): number[] {
  return selectedCompanyHeaderIds;
}

export function isDebugPerfEnabled(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem('debugPerf') === '1';
  } catch {
    return false;
  }
}

export function logDebugPerf(label: string, payload: Record<string, unknown>): void {
  if (!isDebugPerfEnabled()) return;
  console.log(`[perf] ${label}`, payload);
}

export async function apiRequest<T>(
  path: string,
  getToken: () => Promise<string | null>,
  options?: RequestInit
): Promise<T> {
  const token = await getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(activeCompanyHeaderId ? { 'X-Company-Id': String(activeCompanyHeaderId) } : {}),
    ...(selectedCompanyHeaderIds.length > 0
      ? { 'X-Company-Ids': selectedCompanyHeaderIds.join(',') }
      : {}),
    ...((options?.headers as Record<string, string>) || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const debugPerf = isDebugPerfEnabled();
  const t0 = debugPerf ? performance.now() : 0;
  const res = await fetch(path, {
    ...options,
    credentials: 'include',
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (debugPerf) {
    const durMs = Math.round((performance.now() - t0) * 10) / 10;
    const serverTiming = res.headers.get('Server-Timing');
    console.log(`[perf] api ${options?.method || 'GET'} ${path}`, {
      status: res.status,
      durMs,
      ...(serverTiming ? { serverTiming } : {}),
    });
  }
  if (!res.ok) {
    throw new Error(data?.error || `Permintaan gagal (${res.status})`);
  }
  return data as T;
}

export async function apiUploadBinary<T>(
  path: string,
  getToken: () => Promise<string | null>,
  file: File
): Promise<T> {
  const token = await getToken();
  const headers: Record<string, string> = {
    'Content-Type': file.type || 'application/octet-stream',
    'X-Requested-With': 'XMLHttpRequest',
    ...(activeCompanyHeaderId ? { 'X-Company-Id': String(activeCompanyHeaderId) } : {}),
    ...(selectedCompanyHeaderIds.length > 0
      ? { 'X-Company-Ids': selectedCompanyHeaderIds.join(',') }
      : {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    method: 'POST',
    credentials: 'include',
    headers,
    body: file,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Upload gagal (${res.status})`);
  }
  return data as T;
}

export async function apiDownloadBlob(
  path: string,
  getToken: () => Promise<string | null>,
  options?: RequestInit
): Promise<{ blob: Blob; filename: string | null }> {
  const token = await getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(activeCompanyHeaderId ? { 'X-Company-Id': String(activeCompanyHeaderId) } : {}),
    ...(selectedCompanyHeaderIds.length > 0
      ? { 'X-Company-Ids': selectedCompanyHeaderIds.join(',') }
      : {}),
    ...((options?.headers as Record<string, string>) || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    ...options,
    credentials: 'include',
    headers,
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Gagal mengunduh file (${res.status})`);
  }

  const cd = res.headers.get('Content-Disposition') || '';
  const match = cd.match(/filename="([^"]+)"/i) || cd.match(/filename=([^;]+)/i);
  const filename = match ? match[1].trim() : null;
  const blob = await res.blob();
  return { blob, filename };
}
