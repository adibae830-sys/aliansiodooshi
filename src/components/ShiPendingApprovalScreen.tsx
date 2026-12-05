import { useState } from 'react';
import { Clock, Lock, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const SHI_LOGO_PATH = '/assets/aistudio/Logo_SHI_png_2ef5be9e.png';

export function ShiPendingApprovalScreen() {
  const { user, refreshSession, logout } = useAuth();
  const [checking, setChecking] = useState(false);
  const [checkMsg, setCheckMsg] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  if (!user) return null;

  const isRejected = user.approvalStatus === 'rejected';
  const isApprovedButEmpty =
    user.approvalStatus === 'approved' &&
    user.role !== 'admin' &&
    (!user.allowedModules || user.allowedModules.length === 0);

  const handleCheckStatus = async () => {
    setChecking(true);
    setCheckMsg(null);
    try {
      const updated = await refreshSession();
      if (!updated) {
        setCheckMsg('Sesi Anda tidak ditemukan. Silakan masuk kembali.');
      } else if (updated.approvalStatus === 'pending') {
        setCheckMsg('Status akun masih menunggu persetujuan Administrator.');
      } else if (updated.approvalStatus === 'rejected') {
        setCheckMsg('Akses akun masih dikunci / dinonaktifkan oleh Administrator.');
      } else if (updated.role !== 'admin' && (!updated.allowedModules || updated.allowedModules.length === 0)) {
        setCheckMsg('Akun disetujui, namun modul kerja belum dibuka oleh Administrator.');
      }
    } finally {
      setChecking(false);
    }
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
      <div
        className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-[#2E7D32]/18 blur-[1px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -top-28 -right-24 w-80 h-80 rounded-full bg-[#66B82D]/12"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-[540px] bg-white rounded-[20px] shadow-[0_24px_60px_rgba(19,56,24,0.14)] border border-[#2E7D32]/12 p-7 sm:p-10">
        <div className="flex flex-col items-center text-center">
          {!logoFailed && (
            <img
              src={SHI_LOGO_PATH}
              alt="PT. Sentra Herbal Internasional"
              onError={() => setLogoFailed(true)}
              className="h-12 w-auto object-contain mb-4"
            />
          )}

          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 ${
              isRejected
                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                : 'bg-amber-50 text-amber-700 border border-amber-200'
            }`}
          >
            {isRejected ? <ShieldAlert className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-semibold mb-3 ${
              isRejected
                ? 'bg-rose-50 text-rose-800 border border-rose-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            {isRejected
              ? 'Akses Akun Dinonaktifkan'
              : isApprovedButEmpty
                ? 'Menunggu Penugasan Modul Kerja'
                : 'Menunggu Persetujuan Administrator'}
          </span>

          <h1 className="text-lg sm:text-xl font-bold text-[#142D18] tracking-tight">
            {isRejected
              ? 'Akses Sistem ERP Ditutup Sementara'
              : 'Akun Anda Berhasil Terdaftar, Akses Modul Masih Tertutup'}
          </h1>

          <p className="mt-2.5 text-xs text-slate-600 leading-relaxed max-w-md">
            {isRejected
              ? 'Administrator menonaktifkan atau mengunci akses akun Anda ke sistem ERP PT. Sentra Herbal Internasional. Hubungi Administrator apabila Anda memerlukan pembukaan kembali akses modul kerja.'
              : 'Demi keamanan data perusahaan, seluruh akses modul pada akun karyawan baru ditutup secara bawaan. Silakan minta Administrator untuk menyetujui akun Anda dan membuka modul sesuai job desk Anda.'}
          </p>
        </div>

        <div className="mt-6 bg-[#F4F8F5] border border-[#2E7D32]/15 rounded-xl p-4 text-xs space-y-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-500">Nama Akun</span>
            <span className="font-semibold text-[#17331C] text-right">
              {user.displayName || user.email.split('@')[0]}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-500">Email Terdaftar</span>
            <span className="font-mono text-slate-700 text-right truncate max-w-[260px]">
              {user.email}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-500">Departemen / Role</span>
            <span className="font-medium text-slate-700 text-right">
              {user.department || 'Menunggu Penempatan'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-500">Modul Terbuka</span>
            <span className="font-medium text-rose-700 text-right">
              0 Modul (Terkunci Bawaan)
            </span>
          </div>
        </div>

        {checkMsg && (
          <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 text-center">
            {checkMsg}
          </div>
        )}

        <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            disabled={checking}
            onClick={handleCheckStatus}
            className="flex-1 py-2.5 px-4 bg-[#2E7D32] hover:bg-[#236327] text-white text-xs font-semibold rounded-md transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Memeriksa...' : 'Periksa Status Akses'}
          </button>
          <button
            type="button"
            onClick={logout}
            className="py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-md transition-colors flex items-center justify-center gap-2"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>

        <p className="mt-5 text-[11px] text-center text-slate-400">
          Administrator dapat membuka akses di menu <span className="font-medium text-slate-600">Pengaturan &rarr; User &amp; Akun Tim</span>.
        </p>
      </div>
    </div>
  );
}
