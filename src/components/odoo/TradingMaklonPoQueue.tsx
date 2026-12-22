import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Building2,
  CheckCircle2,
  ChevronRight,
  Factory,
  History,
  Inbox,
  Loader2,
  X,
} from 'lucide-react';
import type {
  CompanyProfile,
  Product,
  PurchaseOrder,
  PurchaseOrderLine,
  SalesOrder,
} from '../../types/erp';
import { formatIDR, formatQty, getStateLabel, SO_STATE_LABEL } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { findLinkedSoForPo } from '../../lib/tradingMaklonPos';
import { UI_CONTRAST } from '../../lib/uiContrastTokens';

export type MaklonDrawerTab = 'unprocessed' | 'history';

export interface TradingMaklonPoQueueProps {
  /** Daftar PO belum diproses (hasil single source of truth `getUnprocessedTradingPOs`). */
  unprocessedPos: PurchaseOrder[];
  /** Daftar PO yang sudah diproses / selesai (untuk tab sekunder "Riwayat PO Maklon"). */
  processedPos: PurchaseOrder[];
  purchaseOrderLines: PurchaseOrderLine[];
  salesOrders: SalesOrder[];
  companyMap: Map<number, Pick<CompanyProfile, 'id' | 'code' | 'legalName' | 'shortName'>>;
  productMap: Map<number, Pick<Product, 'id' | 'name'>>;
  accentColor: string;
  busyId: string | null;
  /** Kontrol state drawer dari parent agar badge toolbar/KPI bisa ikut membuka drawer. */
  drawerOpen: boolean;
  onDrawerOpenChange: (open: boolean) => void;
  activeTab: MaklonDrawerTab;
  onActiveTabChange: (tab: MaklonDrawerTab) => void;
  /** Status dismiss banner selama sesi aktif. */
  dismissed: boolean;
  onDismiss: () => void;
  /** Tampilkan badge "Baru" jika terdapat item yang belum ditinjau. */
  hasNewItems?: boolean;
  onOpenPurchaseOrder?: (poId: number) => void;
  onCreateShiSoFromPo?: (poId: number) => Promise<number | void> | void;
  onOpenSalesOrder?: (so: SalesOrder) => void;
  /** Callback saat satu PO berhasil dibuatkan Draft SO agar parent langsung menghapus optimistik dari antrean. */
  onPoProcessed?: (poId: number) => void;
}

function summarizePoItems(
  po: PurchaseOrder,
  purchaseOrderLines: PurchaseOrderLine[],
  productMap: Map<number, Pick<Product, 'id' | 'name'>>,
  serviceFallback: string
): string {
  const poLines = purchaseOrderLines.filter((l) => l.purchaseOrderId === po.id);
  if (poLines.length > 0) {
    return poLines
      .map((l) => `${l.description} (${formatQty(Number(l.qtyOrdered))} ${l.uom})`)
      .join(', ');
  }
  return `${productMap.get(po.productId ?? 0)?.name || serviceFallback} (${formatQty(Number(po.qty))})`;
}

export function TradingMaklonPoQueue({
  unprocessedPos,
  processedPos,
  purchaseOrderLines,
  salesOrders,
  companyMap,
  productMap,
  accentColor,
  busyId,
  drawerOpen,
  onDrawerOpenChange,
  activeTab,
  onActiveTabChange,
  dismissed,
  onDismiss,
  hasNewItems = false,
  onOpenPurchaseOrder,
  onCreateShiSoFromPo,
  onOpenSalesOrder,
  onPoProcessed,
}: TradingMaklonPoQueueProps) {
  const { t, language } = useI18n();
  const [processingPoId, setProcessingPoId] = useState<number | null>(null);
  const serviceFallback = t('sales.maklon.serviceFallback');
  const unprocessedCount = unprocessedPos.length;
  const processedCount = processedPos.length;

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDrawerOpenChange(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, onDrawerOpenChange]);

  const handleProcessPo = async (poId: number) => {
    if (!onCreateShiSoFromPo) return;
    setProcessingPoId(poId);
    try {
      const createdId = await onCreateShiSoFromPo(poId);
      if (typeof createdId === 'number' && createdId > 0) {
        onPoProcessed?.(poId);
      }
    } finally {
      setProcessingPoId((prev) => (prev === poId ? null : prev));
    }
  };

  const handlePrimaryBannerAction = () => {
    if (unprocessedCount === 1 && onCreateShiSoFromPo) {
      void handleProcessPo(unprocessedPos[0].id);
      return;
    }
    onActiveTabChange('unprocessed');
    onDrawerOpenChange(true);
  };

  const shouldShowBanner = unprocessedCount > 0 && !dismissed;

  const drawerPortal =
    drawerOpen && typeof document !== 'undefined'
      ? createPortal(
          <div className="fixed inset-0 z-50 flex justify-end">
            {/* Backdrop */}
            <div
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px] transition-opacity"
              onClick={() => onDrawerOpenChange(false)}
              aria-hidden="true"
            />

            {/* Slide-over Drawer Panel */}
            <aside
              role="dialog"
              aria-modal="true"
              aria-label={t('sales.maklon.drawerAria')}
              className="relative z-10 w-full max-w-xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-700 shadow-2xl h-full flex flex-col text-xs"
            >
              {/* Drawer Header */}
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/90 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-8 h-8 rounded-md flex items-center justify-center shrink-0 text-white"
                    style={{ backgroundColor: accentColor }}
                  >
                    <Factory className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {t('sales.maklon.title')}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-300 truncate">
                      {unprocessedCount > 0
                        ? t('sales.maklon.subtitlePending', { n: unprocessedCount })
                        : t('sales.maklon.subtitleAllDone')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDrawerOpenChange(false)}
                  aria-label={t('sales.maklon.closePanelAria')}
                  className="p-1.5 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer Secondary Tab Bar */}
              <div className="px-4 pt-2 border-b border-slate-200 bg-white flex items-center gap-4 shrink-0">
                <button
                  type="button"
                  onClick={() => onActiveTabChange('unprocessed')}
                  className={`pb-2.5 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors ${
                    activeTab === 'unprocessed'
                      ? 'border-teal-600 text-teal-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Inbox className="w-3.5 h-3.5" />
                  <span>{t('sales.maklon.tabUnprocessed')}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                      unprocessedCount > 0
                        ? 'bg-teal-100 text-teal-800'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {unprocessedCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onActiveTabChange('history')}
                  className={`pb-2.5 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors ${
                    activeTab === 'history'
                      ? 'border-teal-600 text-teal-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>{t('sales.maklon.tabHistory')}</span>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums bg-slate-100 text-slate-600">
                    {processedCount}
                  </span>
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-slate-50/40">
                {activeTab === 'unprocessed' ? (
                  unprocessedPos.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-md p-8 text-center space-y-2.5">
                      <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                      <div className="text-sm font-semibold text-slate-900">
                        {t('sales.maklon.emptyTitle')}
                      </div>
                      <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                        {t('sales.maklon.emptyDesc')}
                      </p>
                      {processedCount > 0 && (
                        <button
                          type="button"
                          onClick={() => onActiveTabChange('history')}
                          className="mt-1 px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-medium inline-flex items-center gap-1.5"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>{t('sales.maklon.viewHistoryBtn', { n: processedCount })}</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    unprocessedPos.map((po) => {
                      const buyerCo = po.buyerCompanyId
                        ? companyMap.get(po.buyerCompanyId)
                        : undefined;
                      const itemSummary = summarizePoItems(
                        po,
                        purchaseOrderLines,
                        productMap,
                        serviceFallback
                      );
                      const isBusy =
                        processingPoId === po.id || busyId === `shi-so-from-po-${po.id}`;

                      return (
                        <div
                          key={po.id}
                          className="bg-white border border-slate-200 rounded-md p-3.5 space-y-2.5 hover:border-teal-300 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="px-1.5 py-0.5 rounded bg-teal-700 text-white text-[10px] font-bold uppercase inline-flex items-center gap-1">
                                  <Building2 className="w-2.5 h-2.5" />
                                  {buyerCo?.code || 'TRD'}
                                </span>
                                <span className={UI_CONTRAST.docLink.tealBadge}>
                                  {po.poNumber}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/35 text-[10px] font-semibold">
                                  {t('sales.maklon.badgeUnprocessed')}
                                </span>
                              </div>
                              <div className="text-[11px] font-medium text-slate-700 truncate">
                                {buyerCo?.legalName || buyerCo?.shortName || 'Trading Company'}
                              </div>
                            </div>
                          </div>

                          <div className="text-[11px] text-slate-700 leading-relaxed">
                            {itemSummary}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                              {t('sales.maklon.targetLabel')}: {po.expectedDate || '-'} · {formatIDR(po.totalCost)}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {onOpenPurchaseOrder && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDrawerOpenChange(false);
                                    onOpenPurchaseOrder(po.id);
                                  }}
                                  className="px-2.5 py-1.5 text-[11px] font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded"
                                >
                                  {t('sales.maklon.viewPo')}
                                </button>
                              )}
                              {onCreateShiSoFromPo && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleProcessPo(po.id)}
                                  className="px-3 py-1.5 text-[11px] font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
                                  style={{ backgroundColor: accentColor }}
                                >
                                  {isBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                                  <span>
                                    {isBusy
                                      ? t('sales.maklon.creatingDraft')
                                      : t('sales.maklon.openCreateDraft')}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )
                ) : processedPos.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-md p-8 text-center text-slate-500">
                    {t('sales.maklon.historyEmpty')}
                  </div>
                ) : (
                  processedPos.map((po) => {
                    const buyerCo = po.buyerCompanyId
                      ? companyMap.get(po.buyerCompanyId)
                      : undefined;
                    const itemSummary = summarizePoItems(
                      po,
                      purchaseOrderLines,
                      productMap,
                      serviceFallback
                    );
                    const linkedSo = findLinkedSoForPo(po.id, salesOrders);
                    const soMeta = linkedSo
                      ? getStateLabel(SO_STATE_LABEL, linkedSo.state, language)
                      : null;

                    return (
                      <div
                        key={po.id}
                        className="bg-white border border-slate-200 rounded-md p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                              {buyerCo?.code || 'TRD'}
                            </span>
                            <span className="font-mono font-semibold text-slate-800">
                              {po.poNumber}
                            </span>
                          </div>
                          {soMeta ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-semibold">
                              {soMeta.label}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold capitalize">
                              {po.state}
                            </span>
                          )}
                        </div>

                        <div className="text-[11px] text-slate-600 truncate">
                          {buyerCo?.legalName || buyerCo?.shortName || 'Trading Company'} ·{' '}
                          {itemSummary}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {t('sales.maklon.targetLabel')}: {po.expectedDate || '-'} · {formatIDR(po.totalCost)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {onOpenPurchaseOrder && (
                              <button
                                type="button"
                                onClick={() => {
                                  onDrawerOpenChange(false);
                                  onOpenPurchaseOrder(po.id);
                                }}
                                className="px-2.5 py-1 text-[11px] font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded"
                              >
                                {t('sales.maklon.viewPo')}
                              </button>
                            )}
                            {linkedSo && onOpenSalesOrder && (
                              <button
                                type="button"
                                onClick={() => {
                                  onDrawerOpenChange(false);
                                  onOpenSalesOrder(linkedSo);
                                }}
                                className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100 rounded inline-flex items-center gap-1"
                              >
                                <span>{t('sales.maklon.openSo', { doc: linkedSo.orderNumber })}</span>
                                <ChevronRight className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </aside>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      {shouldShowBanner && (
        <div
          role="region"
          aria-label={t('sales.maklon.drawerAria')}
          className="mx-4 mb-2.5 bg-teal-50/90 border border-teal-200/90 dark:bg-emerald-950/60 dark:border-emerald-500/40 rounded-md px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Factory className="w-4 h-4 text-[#017E84] dark:text-emerald-300 shrink-0" />
            <span className="font-semibold text-slate-900 dark:text-emerald-100 truncate">
              {t('sales.maklon.bannerTitle', { n: unprocessedCount })}
            </span>
            {hasNewItems && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wide shrink-0">
                {t('sales.maklon.badgeNew')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            {onCreateShiSoFromPo && (
              <button
                type="button"
                disabled={
                  unprocessedCount === 1 &&
                  (processingPoId === unprocessedPos[0].id ||
                    busyId === `shi-so-from-po-${unprocessedPos[0].id}`)
                }
                onClick={handlePrimaryBannerAction}
                className="px-2.5 py-1 text-[11px] font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap transition-opacity hover:opacity-95"
                style={{ backgroundColor: accentColor }}
              >
                {unprocessedCount === 1 &&
                  (processingPoId === unprocessedPos[0].id ||
                    busyId === `shi-so-from-po-${unprocessedPos[0].id}`) && (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  )}
                <span>{t('sales.maklon.bannerAction')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onActiveTabChange('unprocessed');
                onDrawerOpenChange(!drawerOpen);
              }}
              className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 rounded whitespace-nowrap"
            >
              {t('sales.maklon.reviewPos', { n: unprocessedCount })}
            </button>

            <button
              type="button"
              onClick={onDismiss}
              title={t('sales.maklon.hideSession')}
              aria-label={t('sales.maklon.hideBannerAria')}
              className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {drawerPortal}
    </>
  );
}
