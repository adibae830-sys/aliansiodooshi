let activeCompanyHeaderId: number | null = null;

export function setActiveCompanyHeaderId(companyId: number | null) {
  activeCompanyHeaderId =
    typeof companyId === 'number' && Number.isInteger(companyId) && companyId > 0
      ? companyId
      : null;
}

export function getActiveCompanyHeaderId(): number | null {
  return activeCompanyHeaderId;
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

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Permintaan gagal (${res.status})`);
  }
  return data as T;
}
