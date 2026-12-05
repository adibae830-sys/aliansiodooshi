import React, { useState } from 'react';
import { Eye, EyeOff, Leaf, Loader2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import heroIllustration from '../assets/images/shi_login_hero_muslimah_1796458679184.jpg';

const SHI_LOGO_PATH = '/assets/aistudio/Logo_SHI_png_2ef5be9e.png';

export function ShiLoginScreen() {
  const {
    authError,
    authErrorCode,
    authNotice,
    clearAuthMessages,
    signInWithEmail,
    registerWithEmail,
    resetPassword,
    signInWithGoogle,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    if (mode === 'register' && !fullName.trim()) return;
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password, rememberDevice);
      } else {
        await registerWithEmail(email, password, fullName, rememberDevice);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setSubmitting(true);
    try {
      await resetPassword(email);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    try {
      await signInWithGoogle(mode, rememberDevice);
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (nextMode: 'login' | 'register') => {
    clearAuthMessages();
    setMode(nextMode);
  };

  return (
    <div
      className="min-h-screen relative overflow-hidden flex items-center justify-center p-4 sm:p-8"
      style={{
        backgroundColor: '#E1ECE4',
        backgroundImage: `
          repeating-linear-gradient(
            122deg,
            transparent 0px,
            transparent 168px,
            rgba(255, 255, 255, 0.42) 168px,
            rgba(255, 255, 255, 0.42) 169.5px
          ),
          radial-gradient(circle at 18% 18%, #EFF6F0 0%, #DFEAE2 52%, #D4E2D7 100%)
        `,
      }}
    >
      {/* Decorative soft botanical circle bottom-left (matching reference composition) */}
      <div
        className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-[#2E7D32]/18 blur-[1px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -top-28 -right-24 w-80 h-80 rounded-full bg-[#66B82D]/12"
        aria-hidden="true"
      />

      {/* Decorative fine arc & dot bottom-right (matching reference composition) */}
      <div
        className="pointer-events-none fixed -bottom-16 -right-12 w-48 h-48 rounded-full border border-[#54A823]/45"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none fixed bottom-16 right-16 w-4 h-4 rounded-full bg-[#2E7D32]"
        aria-hidden="true"
      />

      {/* Main Centered Split Card */}
      <div className="relative z-10 w-full max-w-[960px] bg-white rounded-[20px] shadow-[0_24px_60px_rgba(19,56,24,0.14)] border border-[#2E7D32]/10 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT PANEL: Illustration & Editorial Headline */}
        <div className="lg:col-span-6 bg-[#EBF6EE] px-7 py-8 sm:px-10 sm:py-10 flex flex-col justify-between relative overflow-hidden">
          <div className="relative z-10">
            <h2 className="text-xl sm:text-[22px] font-bold leading-snug text-[#17331C] tracking-tight">
              Permudah pengelolaan{' '}
              <span className="text-[#2E7D32]">Produksi</span> dan{' '}
              <span className="text-[#56A822]">Maklon Herbal</span> secara terpadu!
            </h2>
            <p className="mt-2.5 text-xs font-semibold text-[#1E4725] leading-relaxed">
              &ldquo;Terhubung dalam Satu Sistem, Bergerak Menuju Satu Tujuan.&rdquo;
            </p>
            <p className="mt-1.5 text-xs text-[#3C5C42] leading-relaxed">
              &ldquo;SHI ERP hadir untuk menyatukan setiap proses kerja dan memperkuat kolaborasi seluruh departemen.&rdquo;
            </p>
          </div>

          <div className="relative z-10 my-5 flex items-center justify-center">
            {!heroImgFailed ? (
              <img
                src={heroIllustration}
                alt="Ilustrasi Sistem ERP PT. Sentra Herbal Internasional"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full max-w-[330px] aspect-square object-contain rounded-2xl mix-blend-multiply select-none"
              />
            ) : (
              <div className="w-full max-w-[300px] aspect-square rounded-2xl bg-white/70 border border-[#2E7D32]/15 flex flex-col items-center justify-center p-6 text-center">
                <div className="w-16 h-16 rounded-2xl bg-[#2E7D32]/12 flex items-center justify-center text-[#2E7D32]">
                  <Leaf className="w-8 h-8" />
                </div>
                <p className="mt-4 text-sm font-semibold text-[#17331C]">
                  PT. Sentra Herbal Internasional
                </p>
                <p className="mt-1 text-xs text-[#4C6D52]">
                  Make-to-Order Herbal Manufacturing ERP
                </p>
              </div>
            )}
          </div>

          <div className="relative z-10 flex items-center justify-between text-[11px] font-medium text-[#3B5E42] border-t border-[#2E7D32]/10 pt-3">
            <span>PT. Sentra Herbal Internasional</span>
            <span className="font-mono text-[#2E7D32]">CPOBAB • MTO ERP</span>
          </div>
        </div>

        {/* RIGHT PANEL: Clean Form Panel */}
        <div className="lg:col-span-6 bg-white relative px-7 py-9 sm:px-11 sm:py-11 flex flex-col justify-center">
          {/* Top-right diagonal green accent stripes (matching reference card) */}
          <svg
            viewBox="0 0 96 28"
            className="pointer-events-none absolute top-0 right-5 w-24 h-7 text-[#66B82D]/45"
            aria-hidden="true"
          >
            {[0, 11, 22, 33, 44, 55, 66, 77].map((x) => (
              <line
                key={x}
                x1={x}
                y1="0"
                x2={x + 14}
                y2="28"
                stroke="currentColor"
                strokeWidth="1.4"
              />
            ))}
          </svg>

          <div className="w-full max-w-[360px] mx-auto">
            {/* Official SHI Corporate Logo */}
            <div className="flex flex-col items-center justify-center mb-4">
              {!logoImgFailed ? (
                <img
                  src={SHI_LOGO_PATH}
                  alt="PT. Sentra Herbal Internasional"
                  onError={() => setLogoImgFailed(true)}
                  className="h-14 w-auto object-contain"
                />
              ) : (
                <div className="flex items-center gap-2 text-[#2E7D32] font-bold text-lg">
                  <Leaf className="w-6 h-6" />
                  <span>PT. Sentra Herbal Internasional</span>
                </div>
              )}
            </div>

            {/* Mode Switcher Tabs: Masuk vs Daftar Akun */}
            <div className="grid grid-cols-2 p-1 rounded-lg bg-slate-100 border border-slate-200/80 mb-5">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`py-1.5 text-xs font-semibold rounded-md transition ${
                  mode === 'login'
                    ? 'bg-white text-[#142D18] shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`py-1.5 text-xs font-semibold rounded-md transition ${
                  mode === 'register'
                    ? 'bg-white text-[#142D18] shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Daftar Akun
              </button>
            </div>

            <div className="text-center">
              <h1 className="text-[18px] sm:text-[19px] font-bold text-[#142D18] tracking-tight leading-snug">
                {mode === 'login'
                  ? 'Selamat Datang Kembali, Silahkan Log In Untuk Membuka Sistem'
                  : 'Buat akun karyawan SHI'}
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                {mode === 'login'
                  ? 'Gunakan email dan kata sandi yang sudah terdaftar.'
                  : 'Daftarkan email Anda ke database untuk mengakses ERP.'}
              </p>
            </div>

            {authError && (
              <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 leading-relaxed space-y-1.5">
                <div>{authError}</div>
                {authErrorCode === 'EMAIL_NOT_REGISTERED' && mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="font-semibold text-[#2E7D32] hover:underline block"
                  >
                    Daftar akun sekarang &rarr;
                  </button>
                )}
                {authErrorCode === 'EMAIL_ALREADY_EXISTS' && mode === 'register' && (
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-semibold text-[#2E7D32] hover:underline block"
                  >
                    Masuk ke akun Anda &rarr;
                  </button>
                )}
              </div>
            )}

            {authNotice && (
              <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 leading-relaxed">
                {authNotice}
              </div>
            )}

            <form onSubmit={handleSubmit} autoComplete="off" className="mt-5 space-y-3.5">
              {mode === 'register' && (
                <div>
                  <input
                    type="text"
                    name="shi_staff_name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nama lengkap karyawan"
                    autoComplete="off"
                    className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2E7D32] focus:ring-2 focus:ring-[#2E7D32]/15 transition"
                  />
                </div>
              )}

              <div>
                <input
                  type="email"
                  name="shi_staff_email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Contoh: nama@sentraherbal.co.id"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2E7D32] focus:ring-2 focus:ring-[#2E7D32]/15 transition"
                />
              </div>

              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name={mode === 'login' ? 'shi_login_secret' : 'shi_reg_secret'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === 'register'
                      ? 'Ketik kata sandi sendiri (minimal 6 karakter)'
                      : 'Masukkan kata sandi kamu'
                  }
                  autoComplete="one-time-code"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  className="w-full px-3.5 py-2.5 pr-10 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2E7D32] focus:ring-2 focus:ring-[#2E7D32]/15 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  title={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? (
                    <Eye className="w-4 h-4" />
                  ) : (
                    <EyeOff className="w-4 h-4" />
                  )}
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 bg-[#2E7D32] hover:bg-[#236327] active:bg-[#1C501F] text-white text-xs font-semibold rounded-md shadow-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {mode === 'login' ? 'Masuk' : 'Daftar Akun'}
              </button>

              {mode === 'login' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleForgotPassword}
                    className="text-xs font-medium text-[#2E7D32] hover:underline disabled:opacity-50"
                  >
                    Lupa kata sandi?
                  </button>
                </div>
              )}
            </form>

            {/* Optional Google Auth (strictly follows Login vs Register DB check) */}
            <div className="mt-5">
              <div className="text-center text-[11px] text-slate-400 mb-3">
                {mode === 'login'
                  ? 'Atau masuk menggunakan Google (khusus akun terdaftar)'
                  : 'Atau daftar menggunakan akun Google'}
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogleSignIn}
                className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-200 rounded-md text-xs font-medium text-slate-700 transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>
                  {mode === 'login' ? 'Masuk dengan Google' : 'Daftar dengan Google'}
                </span>
              </button>
            </div>

            {/* Remember Device & Terms */}
            <div className="mt-5 pt-3.5 border-t border-slate-100">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberDevice}
                  onChange={(e) => setRememberDevice(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 accent-[#2E7D32]"
                />
                <span className="text-xs text-slate-600">Ingat perangkat ini</span>
              </label>
            </div>

            <div className="mt-3.5 pt-3.5 border-t border-slate-100 text-[11px] text-slate-400 leading-relaxed">
              Dengan melanjutkan, kamu menerima{' '}
              <button
                type="button"
                onClick={() => setLegalModal('terms')}
                className="text-[#2E7D32] hover:underline font-medium"
              >
                Syarat Penggunaan
              </button>{' '}
              dan{' '}
              <button
                type="button"
                onClick={() => setLegalModal('privacy')}
                className="text-[#2E7D32] hover:underline font-medium"
              >
                Kebijakan Privasi
              </button>{' '}
              PT. Sentra Herbal Internasional.
            </div>
          </div>
        </div>
      </div>

      {/* Terms / Privacy Info Modal */}
      {legalModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setLegalModal(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                {legalModal === 'terms'
                  ? 'Syarat Penggunaan ERP SHI'
                  : 'Kebijakan Privasi Internal'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 text-xs text-slate-600 leading-relaxed space-y-2.5">
              {legalModal === 'terms' ? (
                <>
                  <p>
                    Sistem ERP ini diperuntukkan khusus bagi karyawan dan mitra resmi{' '}
                    <strong className="text-slate-800">PT. Sentra Herbal Internasional</strong>{' '}
                    untuk pengelolaan pesanan maklon, produksi CPOBAB, inventaris, dan keuangan.
                  </p>
                  <p>
                    Setiap perubahan data batch produksi, formula BoM, dan transaksi akuntansi tercatat pada akun autentikasi masing-masing pengguna.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Data akun, formula produksi, daftar mitra, dan transaksi bisnis{' '}
                    <strong className="text-slate-800">PT. Sentra Herbal Internasional</strong>{' '}
                    disimpan secara terenkripsi dan hanya dapat diakses oleh pengguna yang terverifikasi.
                  </p>
                  <p>
                    Opsi &quot;Ingat perangkat ini&quot; menyimpan sesi masuk pada browser Anda; nonaktifkan opsi tersebut saat menggunakan komputer bersama.
                  </p>
                </>
              )}
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="px-4 py-1.5 bg-[#2E7D32] hover:bg-[#236327] text-white text-xs font-semibold rounded-md"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
