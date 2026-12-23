import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { ErpWorkspace } from '../../types/erp';
import { formatQty, getStateLabel, MO_MATERIAL_LABEL } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { OdooAppKey } from './OdooAppSwitcher';
import { OdooSearchBar, OdooSearchEmptyState } from './OdooSearchBar';
import { SkeletonCards } from '../ui/Skeleton';

export type ShopFloorSubMenu =
  | 'all'
  | 'weighing_mixing'
  | 'filling_packaging'
  | 'qc_passed';

interface OdooShopFloorViewProps {
  data: ErpWorkspace;
  subMenu: ShopFloorSubMenu;
  busyId: string | null;
  isLoading?: boolean;
  onAdvanceStage: (moId: number, nextStage: string, qcNotes?: string) => Promise<void>;
  onJumpToApp: (app: OdooAppKey) => void;
}

const FLOOR_STAGES = [
  {
    key: 'material_check',
    labelKey: 'shopfloor.stage.material_check',
    next: 'weighing_mixing',
    btnKey: 'shopfloor.btn.material_check',
  },
  {
    key: 'weighing_mixing',
    labelKey: 'shopfloor.stage.weighing_mixing',
    next: 'filling_packaging',
    btnKey: 'shopfloor.btn.weighing_mixing',
  },
  {
    key: 'filling_packaging',
    labelKey: 'shopfloor.stage.filling_packaging',
    next: 'qc_passed',
    btnKey: 'shopfloor.btn.filling_packaging',
  },
  {
    key: 'qc_passed',
    labelKey: 'shopfloor.stage.qc_passed',
    next: '',
    btnKey: 'shopfloor.btn.qc_passed',
  },
];

export function OdooShopFloorView({
  data,
  subMenu,
  busyId,
  isLoading = false,
  onAdvanceStage,
  onJumpToApp,
}: OdooShopFloorViewProps) {
  const { t, language } = useI18n();
  const [search, setSearch] = useState('');
  const isTradingCompany = data.activeCompany?.companyRole === 'trading';
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const q = search.trim().toLowerCase();

  const activeMos = data.manufacturingOrders.filter((m) => {
    if (m.stage === 'done' || m.stage === 'cancelled') return false;
    if (subMenu !== 'all' && m.stage !== subMenu) return false;
    if (q) {
      const prod = productMap.get(m.productId);
      const client = partnerMap.get(m.clientId);
      const hay = `${m.moNumber} ${prod?.name || ''} ${prod?.sku || ''} ${client?.name || ''} ${m.batchLotNumber || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      <div className="erp-sticky-controlbar border-b border-[#2E7D32]/15 dark:border-slate-700 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-semibold text-slate-800 whitespace-nowrap">
          {t('shopfloor.title')}
        </div>
        <OdooSearchBar
          search={search}
          onSearchChange={setSearch}
          accentColor={accentColor}
          placeholder={t('shopfloor.searchPlaceholder')}
          showFilters={false}
          showGroupBy={false}
          showFavorites={false}
          maxWidthClass="max-w-md"
          className="sm:ml-auto"
        />
      </div>
      {isTradingCompany && (
        <div className="mx-4 sm:mx-6 mt-4 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded text-xs text-amber-900 font-medium">
          {t('shopfloor.tradingBanner')}
        </div>
      )}
      {isLoading ? (
        <div className="p-4 sm:p-6">
          <SkeletonCards count={6} columnsClassName="grid-cols-1 md:grid-cols-2 lg:grid-cols-3" />
        </div>
      ) : (
      <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {activeMos.map((mo) => {
          const prod = productMap.get(mo.productId);
          const client = partnerMap.get(mo.clientId);
          const floorInfo = FLOOR_STAGES.find((s) => s.key === mo.stage);
          const pickings = (data.componentPickingRequests || []).filter(
            (p) => p.moId === mo.id && p.status !== 'cancelled'
          );
          const hasConfirmedPicking = pickings.some(
            (p) => p.status === 'received_by_production' || p.status === 'done'
          );
          const hasPendingPicking = pickings.some(
            (p) =>
              p.status === 'waiting_warehouse' ||
              p.status === 'partially_picked' ||
              p.status === 'picked_by_warehouse'
          );
          const moves = data.moMaterialMoves.filter((mv) => mv.moId === mo.id);
          const hasShortage = moves.some(
            (mv) =>
              mv.status === 'shortage_pr' ||
              mv.status === 'shortage_po' ||
              mv.status === 'shortage_client'
          );
          const blocked =
            mo.stage === 'material_check' &&
            (hasShortage ||
              (moves.length > 0 && (!hasConfirmedPicking || hasPendingPicking)));
          const matInfo = getStateLabel(MO_MATERIAL_LABEL, mo.materialStatus, language);
          const isBusy = busyId === `advance-mo-${mo.id}`;

          return (
            <div
              key={mo.id}
              className="bg-white border border-slate-200 rounded-md p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-[#017E84]">{mo.moNumber}</span>
                  <span className="font-mono text-slate-500">{mo.batchLotNumber}</span>
                </div>

                <h3 className="mt-2 text-base font-semibold text-slate-900">{prod?.name}</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {client?.name} ·{' '}
                  <span className="font-mono tabular-nums font-medium text-slate-800">
                    {formatQty(mo.qtyToProduce)} {prod?.uom}
                  </span>
                </p>

                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-600">{floorInfo ? t(floorInfo.labelKey) : ''}</span>
                  <span className={`font-medium ${matInfo.tone}`}>{matInfo.label}</span>
                </div>

                <div className="mt-3 space-y-1.5 text-xs">
                  {moves.map((mv) => {
                    const comp = productMap.get(mv.componentId);
                    return (
                      <div
                        key={mv.id}
                        className="flex items-center justify-between text-slate-700"
                      >
                        <span className="truncate pr-2">
                          {comp?.name}{' '}
                          <span className="text-[11px] text-slate-400">
                            (
                            {mv.supplySource === 'client_provided'
                              ? t('shopfloor.supply.client')
                              : mv.supplySource === 'trading_owned'
                                ? t('shopfloor.supply.trading')
                                : t('shopfloor.supply.factory')}
                            )
                          </span>
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {formatQty(mv.qtyRequired)} {comp?.uom}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100">
                {isTradingCompany ? (
                  <div className="text-center text-[11px] text-slate-500 py-1.5 bg-slate-50 rounded">
                    {t('shopfloor.readOnlyBadge')}
                  </div>
                ) : blocked ? (
                  <button
                    onClick={() =>
                      onJumpToApp(hasShortage ? 'purchase' : 'manufacturing')
                    }
                    className="w-full py-2 text-xs font-semibold bg-[#017E84] text-white rounded hover:bg-[#01666b]"
                  >
                    {hasShortage
                      ? t('shopfloor.btnCheckShortage')
                      : t('shopfloor.btnConfirmPicking')}
                  </button>
                ) : mo.stage === 'filling_packaging' ? (
                  <button
                    onClick={() => onJumpToApp('manufacturing')}
                    className="w-full py-2 text-xs font-semibold bg-[#2E7D32] text-white rounded hover:bg-[#236327]"
                  >
                    {t('shopfloor.btnInputOutput')}
                  </button>
                ) : mo.stage === 'qc_passed' ? (
                  <button
                    onClick={() => onJumpToApp('inventory')}
                    className="w-full py-2 text-xs font-semibold bg-emerald-600 text-white rounded hover:bg-emerald-700"
                  >
                    {t('shopfloor.btnReceiveFg')}
                  </button>
                ) : floorInfo && floorInfo.next ? (
                  <button
                    disabled={isBusy}
                    onClick={() => onAdvanceStage(mo.id, floorInfo.next)}
                    className="w-full py-2 text-xs font-semibold bg-[#714B67] text-white rounded hover:bg-[#5d3d54] inline-flex items-center justify-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                  >
                    {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isBusy ? t('common.processing') : t(floorInfo.btnKey)}</span>
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}

        {activeMos.length === 0 && (
          <div className="col-span-full bg-white border border-slate-200 rounded">
            <OdooSearchEmptyState
              hasActiveFilter={Boolean(q)}
              title={
                q
                  ? t('shopfloor.emptyMatch')
                  : t('shopfloor.emptyActive')
              }
              onReset={() => setSearch('')}
              resetLabel={t('shopfloor.resetSearch')}
            />
          </div>
        )}
      </div>
      )}
    </div>
  );
}
