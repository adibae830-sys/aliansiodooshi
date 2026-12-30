import { Fragment, useMemo, useState } from 'react';
import {
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  LayoutGrid,
  List,
  MoreVertical,
  SlidersHorizontal,
} from 'lucide-react';
import { ErpWorkspace, Product } from '../../types/erp';
import { formatQty } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { CustomFilterRule, OdooSearchBar } from './OdooSearchBar';

interface OdooProductMovesSubViewProps {
  data: ErpWorkspace;
  product: Product;
  onBackToProduct: () => void;
  onBackToList: () => void;
}

interface StockMoveRow {
  id: string;
  date: string;
  isToday?: boolean;
  reference: string;
  productName: string;
  fromLoc: string;
  toLoc: string;
  isOutgoingCustomer?: boolean;
  qty: number;
  state: 'done' | 'waiting';
}

export function OdooProductMovesSubView({
  data,
  product,
  onBackToProduct,
  onBackToList,
}: OdooProductMovesSubViewProps) {
  const { t } = useI18n();
  const [activeFilters, setActiveFilters] = useState<string[]>(['done']);
  const [customFilters, setCustomFilters] = useState<CustomFilterRule[]>([]);
  const [groupBy, setGroupBy] = useState('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'kanban' | 'pivot'>('list');

  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const todayIso = new Date().toISOString().slice(0, 10);
  const monthPrefix = todayIso.slice(0, 7);
  const userName = data.user.displayName || data.user.email.split('@')[0] || 'User';
  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const moMap = new Map(data.manufacturingOrders.map((m) => [m.id, m]));

  const moves = useMemo(() => {
    const list: StockMoveRow[] = [];

    // 0. Real Multi-Company Stock Moves Ledger (Step 4)
    (data.stockMoves || [])
      .filter((sm) => sm.productId === product.id)
      .forEach((sm) => {
        list.push({
          id: `sm-${sm.id}`,
          date: sm.createdAt ? sm.createdAt.slice(0, 10) : todayIso,
          reference: sm.sourceDocNumber || `${sm.sourceDocType} #${sm.sourceDocId || sm.id}`,
          productName: product.name,
          fromLoc: sm.fromLocation,
          toLoc: sm.toLocation,
          qty: Number(sm.qty || 0),
          state: 'done',
        });
      });

    // 1. Stock Lots / Inventory Adjustments
    data.stockLots
      .filter((l) => l.productId === product.id)
      .forEach((lot) => {
        list.push({
          id: `lot-${lot.id}`,
          date: t('inventory.moves.today'),
          isToday: true,
          reference: t('inventory.moves.qtyUpdatedRef', { user: userName, lot: lot.lotNumber }),
          productName: product.name,
          fromLoc: t('inventory.moves.invAdjustmentLoc'),
          toLoc: lot.warehouseLocation,
          qty: Number(lot.qtyOnHand || 0),
          state: 'done',
        });
      });

    // 2. Purchase Orders (Incoming)
    data.purchaseOrders
      .filter((po) => po.productId === product.id && po.state !== 'cancelled')
      .forEach((po) => {
        list.push({
          id: `po-${po.id}`,
          date: po.expectedDate,
          reference: `${po.poNumber} (${partnerMap.get(po.supplierId)?.name || t('inventory.moves.vendorFallback')})`,
          productName: product.name,
          fromLoc: t('inventory.moves.vendorLoc'),
          toLoc: 'WH/Stock/Factory',
          qty: Number(po.qty || 0),
          state: po.state === 'received' ? 'done' : 'waiting',
        });
      });

    // 3. Client Consigned Material Receipts
    data.clientMaterialReceipts
      .filter((c) => c.productId === product.id)
      .forEach((cmr) => {
        list.push({
          id: `cmr-${cmr.id}`,
          date: cmr.expiryDate || t('inventory.moves.clientSchedule'),
          reference: `${cmr.receiptNumber} (${partnerMap.get(cmr.clientId)?.name || t('inventory.moves.clientFallback')})`,
          productName: product.name,
          fromLoc: t('inventory.moves.consignedLoc'),
          toLoc: 'WH/Stock/Client-Consigned',
          qty: Number(cmr.state === 'received' ? cmr.qtyReceived : cmr.qtyExpected),
          state: cmr.state === 'received' ? 'done' : 'waiting',
        });
      });

    // 4. MO Component Consumptions
    data.moMaterialMoves
      .filter((mv) => mv.componentId === product.id)
      .forEach((mv) => {
        const mo = moMap.get(mv.moId);
        list.push({
          id: `mv-${mv.id}`,
          date: mo?.scheduledDate || '-',
          reference: `${mo?.moNumber || `MO #${mv.moId}`} (${mo?.batchLotNumber || ''})`,
          productName: product.name,
          fromLoc:
            mv.supplySource === 'client_provided'
              ? 'WH/Stock/Client-Consigned'
              : 'WH/Stock/Factory',
          toLoc: 'Production',
          qty: Number(mv.status === 'consumed' ? mv.qtyConsumed : mv.qtyRequired),
          state: mv.status === 'consumed' ? 'done' : 'waiting',
        });
      });

    // 5. Sales Order Deliveries
    data.salesOrders
      .filter((so) => so.productId === product.id && so.state !== 'cancelled')
      .forEach((so) => {
        list.push({
          id: `so-${so.id}`,
          date: so.commitmentDate,
          reference: `${so.orderNumber} (${partnerMap.get(so.clientId)?.name || t('inventory.moves.customerFallback')})`,
          productName: product.name,
          fromLoc: 'WH/Finished-Goods',
          toLoc: t('inventory.moves.customerLoc'),
          isOutgoingCustomer: true,
          qty: Number(so.qtyDelivered || so.qtyOrdered || 0),
          state: ['delivered', 'delivered_unlocked', 'invoiced', 'invoiced_unlocked'].includes(
            so.state
          )
            ? 'done'
            : 'waiting',
        });
      });

    return list.filter((row) => {
      for (const fk of activeFilters) {
        if (fk === 'done' && row.state !== 'done') return false;
        if (fk === 'waiting' && row.state !== 'waiting') return false;
        if (
          fk === 'incoming' &&
          !row.toLoc.startsWith('WH/Stock') &&
          !row.toLoc.startsWith('WH/Finished') &&
          !row.toLoc.startsWith('WH-SHI/RM') &&
          !row.toLoc.startsWith('WH-SHI/FG')
        ) {
          return false;
        }
        if (
          fk === 'outgoing' &&
          row.toLoc !== 'Production' &&
          !row.toLoc.includes('Production') &&
          !row.toLoc.includes('Consumed') &&
          !row.toLoc.includes('Scrap') &&
          !row.isOutgoingCustomer
        ) {
          return false;
        }
        if (fk === 'today' && !row.isToday && row.date !== todayIso) return false;
        if (fk === 'this_month' && !row.isToday && !row.date.startsWith(monthPrefix)) {
          return false;
        }
      }
      for (const cf of customFilters) {
        const needle = cf.value.trim().toLowerCase();
        if (!needle) continue;
        const target =
          cf.field === 'fromLoc'
            ? row.fromLoc
            : cf.field === 'toLoc'
              ? row.toLoc
              : row.reference;
        if (!target.toLowerCase().includes(needle)) return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        row.reference.toLowerCase().includes(q) ||
        row.fromLoc.toLowerCase().includes(q) ||
        row.toLoc.toLowerCase().includes(q)
      );
    });
  }, [data, product, activeFilters, customFilters, search, userName, todayIso, monthPrefix, t]);

  const groupedMoves = useMemo(() => {
    if (!groupBy) return [{ label: '', rows: moves }];
    const map = new Map<string, StockMoveRow[]>();
    moves.forEach((mv) => {
      const label =
        groupBy === 'fromLoc'
          ? mv.fromLoc
          : groupBy === 'toLoc'
            ? mv.toLoc
            : groupBy === 'state'
              ? mv.state === 'done'
                ? t('inventory.moves.stateDone')
                : t('inventory.moves.stateWaiting')
              : mv.date;
      const list = map.get(label) || [];
      list.push(mv);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [moves, groupBy, t]);

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      {/* Control Panel matching screenshot 5 (image_ba14b8e6.png) */}
      <div className="bg-white/92 backdrop-blur-xs border-b border-[#2E7D32]/15 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="leading-tight">
          <div className="flex items-center gap-1 text-[11px]">
            <button
              type="button"
              onClick={onBackToList}
              className="text-[#017E84] hover:underline font-medium"
            >
              ...
            </button>
            <span className="text-slate-400">/</span>
            <button
              type="button"
              onClick={onBackToProduct}
              className="text-[#017E84] hover:underline font-medium uppercase"
            >
              {product.name}
            </button>
          </div>
          <div className="flex items-center gap-1 text-xs font-medium text-slate-800">
            <span>{t('inventory.moves.title')}</span>
            <MoreVertical className="w-3.5 h-3.5 text-slate-400" />
          </div>
        </div>

        {/* Centered 3-Column Odoo Search Bar with default 'Selesai' chip */}
        <OdooSearchBar
          storageKey={`herbamaklon_product_moves_${product.id}`}
          accentColor={accentColor}
          search={search}
          onSearchChange={setSearch}
          filterSections={[
            [
              { key: 'done', label: t('inventory.moves.stateDone') },
              { key: 'waiting', label: t('inventory.moves.filterWaiting') },
            ],
            [
              { key: 'incoming', label: t('inventory.moves.filterIncoming') },
              { key: 'outgoing', label: t('inventory.moves.filterOutgoing') },
            ],
            [
              {
                key: 'move_date',
                label: t('inventory.moves.filterMoveDate'),
                children: [
                  { key: 'today', label: t('inventory.moves.today') },
                  { key: 'this_month', label: t('inventory.moves.thisMonth') },
                ],
              },
            ],
          ]}
          activeFilters={activeFilters}
          onToggleFilter={(k) =>
            setActiveFilters((prev) =>
              prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]
            )
          }
          customFilterFields={[
            { key: 'reference', label: t('inventory.moves.fieldRef') },
            { key: 'fromLoc', label: t('inventory.moves.fieldFromLoc') },
            { key: 'toLoc', label: t('inventory.moves.fieldToLoc') },
          ]}
          customFilters={customFilters}
          onAddCustomFilter={(rule) =>
            setCustomFilters((prev) => [...prev, { id: `cf-${Date.now()}`, ...rule }])
          }
          onRemoveCustomFilter={(id) =>
            setCustomFilters((prev) => prev.filter((item) => item.id !== id))
          }
          groupOptions={[
            { key: 'fromLoc', label: t('inventory.moves.groupFromLoc') },
            { key: 'toLoc', label: t('inventory.moves.groupToLoc') },
            { key: 'state', label: t('common.status') },
            { key: 'date', label: t('common.date') },
          ]}
          groupBy={groupBy}
          onChangeGroupBy={setGroupBy}
          onApplyAll={({ filters, groupBy: g, query }) => {
            setActiveFilters(filters);
            setGroupBy(g);
            setSearch(query);
          }}
        />

        {/* Pager & View Switcher */}
        <div className="flex items-center gap-2 text-xs text-slate-600 shrink-0">
          <span className="font-mono tabular-nums">
            {moves.length > 0 ? `1-${moves.length} / ${moves.length}` : '0 / 0'}
          </span>
          <div className="flex items-center border border-slate-200 rounded overflow-hidden">
            <button type="button" className="p-1.5 hover:bg-slate-50">
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button type="button" className="p-1.5 border-l border-slate-200 hover:bg-slate-50">
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center border border-slate-200 rounded overflow-hidden">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`p-1.5 ${viewMode === 'list' ? 'bg-slate-100 text-[#017E84]' : ''}`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`p-1.5 border-l border-slate-200 ${
                viewMode === 'kanban' ? 'bg-slate-100 text-[#017E84]' : ''
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('pivot')}
              className={`p-1.5 border-l border-slate-200 ${
                viewMode === 'pivot' ? 'bg-slate-100 text-[#017E84]' : ''
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Table matching screenshot 5 */}
      <div className="flex-1 bg-white">
        {viewMode === 'list' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-800 font-semibold">
                  <th className="py-2.5 px-4 w-10">
                    <input type="checkbox" className="rounded" />
                  </th>
                  <th className="py-2.5 px-4">
                    <span className="inline-flex items-center gap-1">
                      {t('common.date')} <ArrowDown className="w-3 h-3 text-slate-500" />
                    </span>
                  </th>
                  <th className="py-2.5 px-4">{t('inventory.moves.fieldRef')}</th>
                  <th className="py-2.5 px-4">{t('inventory.moves.colProduct')}</th>
                  <th className="py-2.5 px-4">{t('inventory.moves.colFrom')}</th>
                  <th className="py-2.5 px-4">{t('common.to')}</th>
                  <th className="py-2.5 px-4 text-right">{t('inventory.moves.colQty')}</th>
                  <th className="py-2.5 px-4">{t('common.status')}</th>
                  <th className="py-2.5 px-4 text-right w-10">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 inline" />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {moves.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      {t('inventory.moves.empty')}
                    </td>
                  </tr>
                ) : (
                  groupedMoves.map((grp) => (
                    <Fragment key={grp.label || 'all'}>
                      {groupBy && (
                        <tr className="bg-slate-50/90 font-semibold text-slate-800">
                          <td colSpan={9} className="py-2 px-4">
                            {grp.label} ({grp.rows.length})
                          </td>
                        </tr>
                      )}
                      {grp.rows.map((mv) => (
                        <tr key={mv.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4">
                            <input type="checkbox" className="rounded" />
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                            {mv.date}
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-[#8B6300]">
                            {mv.reference}
                          </td>
                          <td className="py-2.5 px-4 text-slate-900 uppercase">{mv.productName}</td>
                          <td className="py-2.5 px-4 text-slate-500">{mv.fromLoc}</td>
                          <td className="py-2.5 px-4 font-mono text-slate-700">{mv.toLoc}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                            {formatQty(mv.qty)}
                          </td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                mv.state === 'done'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {mv.state === 'done' ? t('inventory.moves.stateDone') : t('inventory.moves.stateWaiting')}
                            </span>
                          </td>
                          <td />
                        </tr>
                      ))}
                    </Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {viewMode !== 'list' && (
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            {moves.map((mv) => (
              <div key={mv.id} className="border border-slate-200 rounded p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-slate-500">{mv.date}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      mv.state === 'done'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {mv.state === 'done' ? t('inventory.moves.stateDone') : t('inventory.moves.stateWaiting')}
                  </span>
                </div>
                <div className="font-semibold text-[#8B6300]">{mv.reference}</div>
                <div className="text-slate-600">
                  {mv.fromLoc} → <span className="font-mono text-slate-900">{mv.toLoc}</span>
                </div>
                <div className="font-mono tabular-nums font-bold text-emerald-700">
                  {formatQty(mv.qty)} {product.uom}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
