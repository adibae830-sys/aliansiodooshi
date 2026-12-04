import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  authError: string | null;
  authNotice: string | null;
  clearAuthMessages: () => void;
  signInWithGoogle: (rememberDevice?: boolean) => Promise<void>;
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
  getToken: () => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function translateFirebaseAuthError(error: unknown, fallback: string): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/user-disabled':
      return 'Akun ini telah dinonaktifkan oleh administrator.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Email atau kata sandi tidak sesuai. Silakan periksa kembali.';
    case 'auth/email-already-in-use':
      return 'Email sudah terdaftar. Silakan masuk menggunakan kata sandi atau Google.';
    case 'auth/weak-password':
      return 'Kata sandi terlalu pendek. Gunakan minimal 6 karakter.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan gagal. Silakan tunggu beberapa saat.';
    case 'auth/popup-closed-by-user':
      return 'Jendela masuk Google ditutup sebelum proses selesai.';
    case 'auth/unauthorized-domain':
      return 'Domain situs ini belum didaftarkan di Firebase Authentication. Tambahkan domain ini di Firebase Console -> Authentication -> Settings -> Authorized domains.';
    case 'auth/operation-not-allowed':
      return 'Metode masuk email/kata sandi belum diaktifkan di konsol autentikasi. Silakan gunakan Google atau aktifkan Email/Password provider.';
    default:
      return error instanceof Error && error.message ? error.message : fallback;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const clearAuthMessages = () => {
    setAuthError(null);
    setAuthNotice(null);
  };

  const applyPersistence = async (rememberDevice: boolean) => {
    await setPersistence(
      auth,
      rememberDevice ? browserLocalPersistence : browserSessionPersistence
    );
  };

  const signInWithGoogle = async (rememberDevice = true) => {
    clearAuthMessages();
    try {
      await applyPersistence(rememberDevice);
      await signInWithPopup(auth, googleAuthProvider);
    } catch (error: unknown) {
      setAuthError(translateFirebaseAuthError(error, 'Gagal masuk dengan akun Google.'));
    }
  };

  const signInWithEmail = async (
    email: string,
    password: string,
    rememberDevice = true
  ): Promise<boolean> => {
    clearAuthMessages();
    try {
      await applyPersistence(rememberDevice);
      await signInWithEmailAndPassword(auth, email.trim(), password);
      return true;
    } catch (error: unknown) {
      setAuthError(
        translateFirebaseAuthError(error, 'Gagal masuk menggunakan email dan kata sandi.')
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
      await applyPersistence(rememberDevice);
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (displayName && displayName.trim()) {
        await updateProfile(cred.user, { displayName: displayName.trim() });
      }
      return true;
    } catch (error: unknown) {
      setAuthError(translateFirebaseAuthError(error, 'Gagal mendaftarkan akun baru.'));
      return false;
    }
  };

  const resetPassword = async (email: string): Promise<boolean> => {
    clearAuthMessages();
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setAuthError('Masukkan alamat email terlebih dahulu untuk mengatur ulang kata sandi.');
      return false;
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setAuthNotice(
        `Tautan atur ulang kata sandi telah dikirim ke ${cleanEmail}. Silakan periksa kotak masuk Anda.`
      );
      return true;
    } catch (error: unknown) {
      setAuthError(
        translateFirebaseAuthError(error, 'Gagal mengirim email atur ulang kata sandi.')
      );
      return false;
    }
  };

  const logout = async () => {
    clearAuthMessages();
    await signOut(auth);
  };

  const getToken = async (): Promise<string> => {
    if (!auth.currentUser) {
      throw new Error('Sesi belum aktif.');
    }
    return await auth.currentUser.getIdToken();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        authNotice,
        clearAuthMessages,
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
