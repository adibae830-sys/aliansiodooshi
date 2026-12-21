/**
 * Token warna kontras Dark Mode (WCAG AA) yang dipakai bersama untuk KPI Card,
 * Summary Chip, Badge Referensi Dokumen, Link Dokumen, dan Total Footer Tabel.
 * Bekerja seragam di Light Mode maupun Dark Mode (`html[data-resolved-theme="dark"]`).
 */
export const UI_CONTRAST = {
  kpiCard: {
    base: 'px-6 py-2 rounded border text-center transition-colors',
    amber: {
      idle: 'bg-[#FDECE2] border-orange-200/80 hover:border-orange-300 dark:bg-slate-800/90 dark:border-slate-700 dark:hover:border-amber-500/50',
      active: 'bg-orange-100 border-orange-400 dark:bg-amber-500/20 dark:border-amber-400/70',
      value: 'text-sm font-bold font-mono tabular-nums text-amber-900 dark:text-amber-300',
      label: 'text-[11px] font-medium text-amber-950 dark:text-amber-200/90',
    },
    indigo: {
      idle: 'bg-[#EFEAFB] border-violet-200/80 hover:border-violet-300 dark:bg-slate-800/90 dark:border-slate-700 dark:hover:border-indigo-400/50',
      active: 'bg-violet-100 border-violet-400 dark:bg-indigo-500/20 dark:border-indigo-400/70',
      value: 'text-sm font-bold font-mono tabular-nums text-violet-900 dark:text-indigo-300',
      label: 'text-[11px] font-medium text-violet-950 dark:text-slate-200',
    },
    emerald: {
      idle: 'bg-[#DDF2F5] border-cyan-200/80 hover:border-cyan-300 dark:bg-slate-800/90 dark:border-slate-700 dark:hover:border-emerald-400/50',
      active: 'bg-cyan-100 border-cyan-400 dark:bg-emerald-500/20 dark:border-emerald-400/70',
      value: 'text-sm font-bold font-mono tabular-nums text-[#017E84] dark:text-emerald-300',
      label: 'text-[11px] font-medium text-teal-950 dark:text-emerald-200/90',
    },
    neutral: {
      surface: 'bg-white border border-slate-200 dark:bg-slate-800/90 dark:border-slate-700',
      value: 'font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100',
      label: 'text-[11px] font-medium text-slate-500 dark:text-slate-300',
    },
  },
  summaryChip: {
    emerald: {
      container:
        'px-2.5 py-1.5 rounded-md bg-teal-50 border border-teal-200 hover:bg-teal-100 dark:bg-emerald-950/60 dark:border-emerald-500/40 dark:hover:bg-emerald-900/60 transition-colors text-left',
      title: 'text-[10px] font-semibold uppercase tracking-wide text-teal-700 dark:text-emerald-300',
      value: 'font-mono tabular-nums font-bold text-teal-900 dark:text-emerald-200',
    },
  },
  docLink: {
    primary: 'font-mono font-semibold text-emerald-700 dark:text-emerald-300',
    tealBadge:
      'px-1.5 py-0.5 rounded border border-teal-200/80 bg-teal-50 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200 dark:border-teal-400/40 text-[10px] font-medium',
  },
  tableFooter: {
    row: 'border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/60 text-xs',
    totalCell:
      'py-2.5 px-3.5 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap',
  },
} as const;
