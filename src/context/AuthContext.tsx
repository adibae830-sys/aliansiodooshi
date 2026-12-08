import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { setActiveCompanyHeaderId } from '../lib/api';
import { CompanyAccessInfo } from '../types/erp';

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  companyName: string;
  role: string;
  department: string;
  approvalStatus: 'approved' | 'pending' | 'rejected' | string;
  allowedModules: string[];
  workspaceOwnerId: number | null;
  sessionActiveCompanyId?: number | null;
  activeCompanyId?: number | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  activeCompany: CompanyAccessInfo | null;
  companies: CompanyAccessInfo[];
  loading: boolean;
  authError: string | null;
  authErrorCode: string | null;
  authNotice: string | null;
  clearAuthMessages: () => void;
  refreshSession: () => Promise<AuthUser | null>;
  switchCompany: (companyId: number) => Promise<CompanyAccessInfo | null>;
  signInWithGoogle: (
    mode?: 'login' | 'register',
    rememberDevice?: boolean
  ) => Promise<boolean>;
  signInWithEmail: (
    email: string,
    password: string,
    rememberDevice?: boolean
  ) => Promise<boolean>;
  registerWithEmail: (
    email: string,
    password: string,
    displayName?: string,
    rememberDevice?: boolean
  ) => Promise<boolean>;
  resetPassword: (email: string) => Promise<boolean>;
  logout: () => Promise<void>;
  getToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function translateFirebasePopupError(error: unknown, fallback: string): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Jendela masuk Google ditutup sebelum proses selesai.';
    case 'auth/popup-blocked':
      return 'Pop-up Google diblokir oleh browser. Izinkan pop-up atau masuk menggunakan Email & Kata Sandi.';
    case 'auth/unauthorized-domain':
      return 'Domain situs ini belum didaftarkan di Firebase Authorized domains. Anda tetap dapat masuk menggunakan Email & Kata Sandi.';
    default:
      return error instanceof Error && error.message ? error.message : fallback;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeCompany, setActiveCompany] = useState<CompanyAccessInfo | null>(null);
  const [companies, setCompanies] = useState<CompanyAccessInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);

  const applyCompanyContext = (
    nextActive: CompanyAccessInfo | null | undefined,
    nextList: CompanyAccessInfo[] | null | undefined
  ) => {
    const resolvedActive = nextActive ?? null;
    const resolvedList = Array.isArray(nextList) ? nextList : [];
    setActiveCompany(resolvedActive);
    setCompanies(resolvedList);
    setActiveCompanyHeaderId(resolvedActive?.id ?? null);
  };

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 10000);

    (async () => {
      try {
        const res = await fetch('/api/auth/me', {
          method: 'GET',
          credentials: 'include',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
          signal: controller.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (active && res.ok && data?.authenticated && data?.user) {
          setUser(data.user as AuthUser);
          applyCompanyContext(data.activeCompany, data.companies);
        }
      } catch {
        // Keep unauthenticated state if session check fails or times out
      } finally {
        window.clearTimeout(timeoutId);
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, []);

  const refreshSession = async (): Promise<AuthUser | null> => {
    try {
      const token = tokenRef.current;
      const res = await fetch('/api/auth/me', {
        method: 'GET',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.authenticated && data?.user) {
        const nextUser = data.user as AuthUser;
        setUser(nextUser);
        applyCompanyContext(data.activeCompany, data.companies);
        return nextUser;
      }
      if (res.ok && data?.authenticated === false) {
        setUser(null);
        applyCompanyContext(null, []);
      }
      return null;
    } catch {
      return null;
    }
  };

  const switchCompany = async (companyId: number): Promise<CompanyAccessInfo | null> => {
    const token = tokenRef.current;
    const res = await fetch('/api/auth/switch-company', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ companyId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Gagal berpindah perusahaan aktif.');
    }
    applyCompanyContext(data.activeCompany, data.companies);
    return (data.activeCompany as CompanyAccessInfo) ?? null;
  };

  const clearAuthMessages = () => {
    setAuthError(null);
    setAuthErrorCode(null);
    setAuthNotice(null);
  };

  const signInWithEmail = async (
    email: string,
    password: string,
    rememberDevice = true
  ): Promise<boolean> => {
    clearAuthMessages();
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
          rememberDevice,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(
          data?.error || `Gagal masuk menggunakan email dan kata sandi (HTTP ${res.status}).`
        );
        setAuthErrorCode(data?.code || null);
        return false;
      }
      tokenRef.current = typeof data?.token === 'string' ? data.token : null;
      setUser(data.user as AuthUser);
      applyCompanyContext(data.activeCompany, data.companies);
      return true;
    } catch (error: unknown) {
      setAuthError(
        error instanceof Error && error.message
          ? error.message
          : 'Gagal terhubung ke server untuk masuk.'
      );
      return false;
    }
  };

  const registerWithEmail = async (
    email: string,
    password: string,
    displayName?: string,
    rememberDevice = true
  ): Promise<boolean> => {
    clearAuthMessages();
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          fullName: displayName?.trim() || '',
          email: email.trim(),
          password,
          rememberDevice,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(data?.error || `Gagal mendaftarkan akun baru (HTTP ${res.status}).`);
        setAuthErrorCode(data?.code || null);
        return false;
      }
      tokenRef.current = typeof data?.token === 'string' ? data.token : null;
      setUser(data.user as AuthUser);
      applyCompanyContext(data.activeCompany, data.companies);
      return true;
    } catch (error: unknown) {
      setAuthError(
        error instanceof Error && error.message
          ? error.message
          : 'Gagal terhubung ke server untuk mendaftar.'
      );
      return false;
    }
  };

  const signInWithGoogle = async (
    mode: 'login' | 'register' = 'login',
    rememberDevice = true
  ): Promise<boolean> => {
    clearAuthMessages();
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          idToken,
          mode,
          rememberDevice,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        await signOut(auth).catch(() => {});
        setAuthError(data?.error || `Gagal autentikasi dengan akun Google (HTTP ${res.status}).`);
        setAuthErrorCode(data?.code || null);
        return false;
      }
      tokenRef.current = typeof data?.token === 'string' ? data.token : null;
      setUser(data.user as AuthUser);
      applyCompanyContext(data.activeCompany, data.companies);
      return true;
    } catch (error: unknown) {
      await signOut(auth).catch(() => {});
      setAuthError(translateFirebasePopupError(error, 'Gagal masuk dengan akun Google.'));
      return false;
    }
  };

  const resetPassword = async (email: string): Promise<boolean> => {
    clearAuthMessages();
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setAuthError('Masukkan alamat email Anda terlebih dahulu.');
      return false;
    }
    setAuthNotice(
      `Untuk mengatur ulang kata sandi akun (${cleanEmail}), silakan hubungi Administrator sistem di menu Pengaturan -> User & Akun Tim.`
    );
    return true;
  };

  const logout = async () => {
    clearAuthMessages();
    const token = tokenRef.current;
    tokenRef.current = null;
    setUser(null);
    applyCompanyContext(null, []);
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
    } catch {
      // Ignore network errors on logout cleanup
    }
    await signOut(auth).catch(() => {});
  };

  const getToken = async (): Promise<string | null> => {
    return tokenRef.current;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        activeCompany,
        companies,
        loading,
        authError,
        authErrorCode,
        authNotice,
        clearAuthMessages,
        refreshSession,
        switchCompany,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resetPassword,
        logout,
        getToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
