import React from 'react';
import { useI18n } from '../../lib/i18n';

const BAR_WIDTHS = ['w-3/4', 'w-1/2', 'w-5/6', 'w-2/3', 'w-3/5', 'w-4/5'];

function barWidth(rowIdx: number, colIdx: number): string {
  return BAR_WIDTHS[(rowIdx * 3 + colIdx) % BAR_WIDTHS.length];
}

export interface SkeletonTableProps {
  rows?: number;
  cols?: number;
  headers?: string[];
  className?: string;
  /**
   * When true, renders only <tr> skeleton rows so it can be placed directly
   * inside an existing <tbody> while keeping the real <thead> intact.
   */
  bodyOnly?: boolean;
}

export function SkeletonTable({
  rows = 6,
  cols,
  headers,
  className = '',
  bodyOnly = false,
}: SkeletonTableProps) {
  const { t } = useI18n();
  const columnCount = cols ?? headers?.length ?? 5;

  const skeletonRows = Array.from({ length: rows }, (_, rowIdx) => (
    <tr
      key={`skel-row-${rowIdx}`}
      className="border-b border-slate-100 last:border-b-0"
      aria-hidden="true"
    >
      {Array.from({ length: columnCount }, (_, colIdx) => (
        <td key={`skel-cell-${rowIdx}-${colIdx}`} className="px-3.5 py-2.5">
          <div
            className={`h-3.5 rounded bg-slate-200 animate-pulse motion-reduce:animate-none ${barWidth(
              rowIdx,
              colIdx
            )}`}
          />
        </td>
      ))}
    </tr>
  ));

  if (bodyOnly) {
    return <>{skeletonRows}</>;
  }

  return (
    <div
      className={`overflow-x-auto bg-white border border-slate-200 rounded-md ${className}`}
      role="status"
      aria-busy="true"
      aria-label={t('skeleton.tableLabel')}
    >
      <table className="w-full text-xs">
        {headers && headers.length > 0 && (
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              {headers.map((header, idx) => (
                <th key={`${header}-${idx}`} className="px-3.5 py-2 text-left font-semibold whitespace-nowrap">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>{skeletonRows}</tbody>
      </table>
      <span className="sr-only">{t('common.loading')}</span>
    </div>
  );
}

export interface SkeletonCardsProps {
  count?: number;
  columnsClassName?: string;
  className?: string;
}

export function SkeletonCards({
  count = 6,
  columnsClassName = 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
  className = '',
}: SkeletonCardsProps) {
  const { t } = useI18n();
  return (
    <div
      className={`grid ${columnsClassName} gap-3 ${className}`}
      role="status"
      aria-busy="true"
      aria-label={t('skeleton.cardsLabel')}
    >
      {Array.from({ length: count }, (_, idx) => (
        <div
          key={`skel-card-${idx}`}
          className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
          aria-hidden="true"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5 flex-1">
              <div className="h-3.5 w-2/3 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
              <div className="h-3 w-1/2 rounded bg-slate-100 animate-pulse motion-reduce:animate-none" />
            </div>
            <div className="h-5 w-16 rounded-full bg-slate-200 animate-pulse motion-reduce:animate-none shrink-0" />
          </div>
          <div className="space-y-2 pt-1">
            <div className="h-3 w-full rounded bg-slate-100 animate-pulse motion-reduce:animate-none" />
            <div className="h-3 w-4/5 rounded bg-slate-100 animate-pulse motion-reduce:animate-none" />
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <div className="h-3 w-20 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
            <div className="h-6 w-16 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
      ))}
      <span className="sr-only">{t('common.loading')}</span>
    </div>
  );
}

export interface SkeletonStatProps {
  count?: number;
  className?: string;
}

export function SkeletonStat({ count = 4, className = '' }: SkeletonStatProps) {
  const { t } = useI18n();
  return (
    <div
      className={`grid grid-cols-2 lg:grid-cols-4 gap-3 ${className}`}
      role="status"
      aria-busy="true"
      aria-label={t('skeleton.statLabel')}
    >
      {Array.from({ length: count }, (_, idx) => (
        <div
          key={`skel-stat-${idx}`}
          className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5"
          aria-hidden="true"
        >
          <div className="h-3 w-1/2 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
          <div className="h-6 w-2/3 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
          <div className="h-2.5 w-1/3 rounded bg-slate-100 animate-pulse motion-reduce:animate-none" />
        </div>
      ))}
      <span className="sr-only">{t('skeleton.statSr')}</span>
    </div>
  );
}

export interface SkeletonFormProps {
  fields?: number;
  className?: string;
}

export function SkeletonForm({ fields = 6, className = '' }: SkeletonFormProps) {
  const { t } = useI18n();
  return (
    <div
      className={`bg-white border border-slate-200 rounded-lg p-5 space-y-5 ${className}`}
      role="status"
      aria-busy="true"
      aria-label={t('skeleton.formLabel')}
    >
      <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100" aria-hidden="true">
        <div className="space-y-1.5 flex-1">
          <div className="h-5 w-48 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
          <div className="h-3 w-72 max-w-full rounded bg-slate-100 animate-pulse motion-reduce:animate-none" />
        </div>
        <div className="flex gap-2">
          <div className="h-7 w-20 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
          <div className="h-7 w-24 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-hidden="true">
        {Array.from({ length: fields }, (_, idx) => (
          <div key={`skel-field-${idx}`} className="space-y-1.5">
            <div className="h-3 w-28 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
            <div className="h-8 w-full rounded border border-slate-200 bg-slate-100 animate-pulse motion-reduce:animate-none" />
          </div>
        ))}
      </div>
      <span className="sr-only">{t('skeleton.formSr')}</span>
    </div>
  );
}

export function SkeletonAppShell({ message }: { message?: string }) {
  const { t } = useI18n();
  return (
    <div
      className="min-h-screen shi-canvas-bg flex flex-col"
      role="status"
      aria-busy="true"
      aria-label={message || t('skeleton.appLabel')}
    >
      <header className="h-12 px-4 bg-white/90 border-b border-slate-200 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3" aria-hidden="true">
          <div className="h-7 w-7 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
          <div className="h-4 w-28 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
          <div className="hidden md:flex items-center gap-2 ml-4">
            <div className="h-3.5 w-16 rounded bg-slate-100 animate-pulse motion-reduce:animate-none" />
            <div className="h-3.5 w-20 rounded bg-slate-100 animate-pulse motion-reduce:animate-none" />
            <div className="h-3.5 w-16 rounded bg-slate-100 animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
        <div className="flex items-center gap-2" aria-hidden="true">
          <div className="h-6 w-24 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
          <div className="h-7 w-7 rounded-full bg-slate-200 animate-pulse motion-reduce:animate-none" />
        </div>
      </header>
      <main className="flex-1 p-5 space-y-4 max-w-[1400px] w-full mx-auto">
        <div className="flex items-center justify-between gap-3" aria-hidden="true">
          <div className="h-6 w-44 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
          <div className="h-8 w-64 max-w-[45%] rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
        </div>
        <SkeletonStat count={4} />
        <SkeletonTable rows={6} cols={5} />
      </main>
      <span className="sr-only">{message || t('skeleton.appSr')}</span>
    </div>
  );
}
