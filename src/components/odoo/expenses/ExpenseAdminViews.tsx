import { useMemo, useState } from 'react';
import { Loader2, Pencil, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import type { ChartAccount, TaxConfiguration } from '../../../types/erp';
import { useI18n } from '../../../lib/i18n';
import {
  ODOO_LIST_ROW_HOVER_CLASS,
  ODOO_LIST_TBODY_CLASS,
  ODOO_LIST_THEAD_ROW_CLASS,
  OdooListPage,
} from '../OdooListPage';
import { OdooSearchBar } from '../OdooSearchBar';
import { SkeletonTable } from '../../ui/Skeleton';
import type { ExpenseApproverMember, ExpenseCategoryRow } from './expenseTypes';

/* ---------------- Categories View ---------------- */
export function ExpenseCategoriesView({
  categories,
  accounts,
  taxes,
  loading,
  busy,
  accentColor,
  onSaveCategory,
  onDeleteCategory,
}: {
  categories: ExpenseCategoryRow[];
  accounts: ChartAccount[];
  taxes: TaxConfiguration[];
  loading: boolean;
  busy: boolean;
  accentColor: string;
  onSaveCategory: (
    editingId: number | null,
    payload: {
      name: string;
      expenseAccountId: number;
      defaultTaxId: number | null;
      isActive: boolean;
    }
  ) => Promise<boolean>;
  onDeleteCategory: (id: number) => Promise<void>;
}) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseCategoryRow | null>(null);
  const [name, setName] = useState('');
  const [accountId, setAccountId] = useState('');
  const [taxId, setTaxId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [pendingDelete, setPendingDelete] = useState<ExpenseCategoryRow | null>(null);

  const expenseAccounts = useMemo(() => {
    const filtered = accounts.filter((a) => {
      const tp = (a.accountType || '').toLowerCase();
      return tp.includes('beban') || tp.includes('expense') || tp.includes('hpp') || a.code.startsWith('5') || a.code.startsWith('6') || a.code.startsWith('7');
    });
    return filtered.length > 0 ? filtered : accounts;
  }, [accounts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.expenseAccount?.code || '').toLowerCase().includes(q) ||
        (c.expenseAccount?.name || '').toLowerCase().includes(q)
    );
  }, [categories, search]);

  const openNew = () => {
    setEditing(null);
    setName('');
    const defaultAcc =
      expenseAccounts.find((a) => a.code === '61700010') ?? expenseAccounts[0];
    setAccountId(defaultAcc ? String(defaultAcc.id) : '');
    setTaxId('');
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (row: ExpenseCategoryRow) => {
    setEditing(row);
    setName(row.name);
    setAccountId(String(row.expenseAccountId));
    setTaxId(row.defaultTaxId ? String(row.defaultTaxId) : '');
    setIsActive(row.isActive);
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    const clean = name.trim();
    const accNum = Number(accountId);
    if (!clean || !accNum) return;
    const ok = await onSaveCategory(editing?.id ?? null, {
      name: clean,
      expenseAccountId: accNum,
      defaultTaxId: taxId ? Number(taxId) : null,
      isActive,
    });
    if (ok) setModalOpen(false);
  };

  return (
    <OdooListPage
      toolbar={{
        leftContent: (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openNew}
              className="px-3 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 shadow-xs"
              style={{ backgroundColor: accentColor }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('expenses.btn.addCategory')}</span>
            </button>
            <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {t('expenses.title.categories')}
            </h1>
          </div>
        ),
        searchBar: (
          <OdooSearchBar
            search={search}
            onSearchChange={setSearch}
            placeholder={t('expenses.cat.searchPh')}
            showFilters={false}
            showGroupBy={false}
            showFavorites={false}
            accentColor={accentColor}
          />
        ),
        rightContent: (
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
            {filtered.length > 0 ? `1-${filtered.length} / ${filtered.length}` : '0 / 0'}
          </span>
        ),
      }}
      banner={
        pendingDelete ? (
          <div className="px-4 py-2 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-500/40 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900 dark:text-rose-200">
            <span>{t('expenses.cat.deleteConfirm', { name: pendingDelete.name })}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const id = pendingDelete.id;
                  setPendingDelete(null);
                  void onDeleteCategory(id);
                }}
                className="px-3 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold"
              >
                {t('expenses.btn.delete')}
              </button>
            </div>
          </div>
        ) : undefined
      }
      afterTable={
        modalOpen ? (
          <div
            className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setModalOpen(false)}
          >
            <div
              className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {editing ? t('expenses.cat.modalEdit') : t('expenses.cat.modalNew')}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label={t('common.close')}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.cat.colName')} *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('expenses.cat.namePh')}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.cat.colAccount')} *
                  </label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
                  >
                    <option value="">{t('expenses.cat.selectAccount')}</option>
                    {expenseAccounts.map((a) => (
                      <option key={a.id} value={String(a.id)}>
                        {a.code} — {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.cat.colTax')}
                  </label>
                  <select
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
                  >
                    <option value="">{t('expenses.form.noTax')}</option>
                    {taxes.map((tx) => (
                      <option key={tx.id} value={String(tx.id)}>
                        {tx.code} — {tx.name} ({tx.rate}%)
                      </option>
                    ))}
                  </select>
                </div>
                <label className="inline-flex items-center gap-2 pt-1 cursor-pointer text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600 accent-emerald-600"
                  />
                  <span>{t('expenses.cat.activeToggle')}</span>
                </label>
              </div>
              <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 rounded"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  disabled={busy || !name.trim() || !accountId}
                  onClick={() => void handleSubmit()}
                  className="px-4 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
                  style={{ backgroundColor: accentColor }}
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{t('expenses.btn.save')}</span>
                </button>
              </div>
            </div>
          </div>
        ) : undefined
      }
    >
      <table className="w-full text-left border-collapse">
        <thead className="sticky top-0 z-10">
          <tr className={ODOO_LIST_THEAD_ROW_CLASS}>
            <th className="py-2.5 px-3.5">{t('expenses.cat.colName')}</th>
            <th className="py-2.5 px-3.5">{t('expenses.cat.colAccount')}</th>
            <th className="py-2.5 px-3.5">{t('expenses.cat.colTax')}</th>
            <th className="py-2.5 px-3.5">{t('expenses.cat.colStatus')}</th>
            <th className="py-2.5 px-3.5 text-right">{t('expenses.cat.colActions')}</th>
          </tr>
        </thead>
        <tbody className={ODOO_LIST_TBODY_CLASS}>
          {loading ? (
            <SkeletonTable bodyOnly rows={5} cols={5} />
          ) : filtered.length === 0 ? (
            <tr>
              <td
                colSpan={5}
                className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400"
              >
                {t('expenses.cat.empty')}
              </td>
            </tr>
          ) : (
            filtered.map((cat) => (
              <tr key={cat.id} className={ODOO_LIST_ROW_HOVER_CLASS}>
                <td className="py-2.5 px-3.5 font-medium text-slate-900 dark:text-slate-100">
                  {cat.name}
                </td>
                <td className="py-2.5 px-3.5 font-mono text-slate-700 dark:text-slate-300">
                  {cat.expenseAccount
                    ? `${cat.expenseAccount.code} — ${cat.expenseAccount.name}`
                    : `#${cat.expenseAccountId}`}
                </td>
                <td className="py-2.5 px-3.5 text-slate-600 dark:text-slate-300">
                  {cat.defaultTax
                    ? `${cat.defaultTax.code} (${cat.defaultTax.rate}%)`
                    : '-'}
                </td>
                <td className="py-2.5 px-3.5">
                  <span
                    className={`px-2 py-0.5 text-[11px] font-medium rounded border ${
                      cat.isActive
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-500/40'
                        : 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-600'
                    }`}
                  >
                    {cat.isActive ? t('expenses.cat.active') : t('expenses.cat.inactive')}
                  </span>
                </td>
                <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => openEdit(cat)}
                    className="p-1.5 rounded text-slate-500 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title={t('expenses.cat.modalEdit')}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(cat)}
                    className="p-1.5 rounded text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 ml-1"
                    title={t('expenses.btn.delete')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </OdooListPage>
  );
}

/* ---------------- Approvers Configuration View ---------------- */
export function ExpenseApproversView({
  members,
  loading,
  savingUserId,
  accentColor,
  onUpdateApprover,
}: {
  members: ExpenseApproverMember[];
  loading: boolean;
  savingUserId: number | null;
  accentColor: string;
  onUpdateApprover: (userId: number, approverUserId: number | null) => Promise<void>;
}) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.role || '').toLowerCase().includes(q) ||
        (m.department || '').toLowerCase().includes(q)
    );
  }, [members, search]);

  return (
    <OdooListPage
      toolbar={{
        leftContent: (
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {t('expenses.title.config')}
            </h1>
          </div>
        ),
        searchBar: (
          <OdooSearchBar
            search={search}
            onSearchChange={setSearch}
            placeholder={t('expenses.cfg.searchPh')}
            showFilters={false}
            showGroupBy={false}
            showFavorites={false}
            accentColor={accentColor}
          />
        ),
        rightContent: (
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
            {filtered.length > 0 ? `1-${filtered.length} / ${filtered.length}` : '0 / 0'}
          </span>
        ),
      }}
      banner={
        <div className="px-4 py-2.5 bg-sky-50/80 dark:bg-sky-950/30 border-b border-sky-200 dark:border-sky-500/35 text-xs text-sky-900 dark:text-sky-200">
          {t('expenses.cfg.infoBanner')}
        </div>
      }
    >
      <table className="w-full text-left border-collapse">
        <thead className="sticky top-0 z-10">
          <tr className={ODOO_LIST_THEAD_ROW_CLASS}>
            <th className="py-2.5 px-3.5">{t('expenses.cfg.colEmployee')}</th>
            <th className="py-2.5 px-3.5">{t('expenses.cfg.colRole')}</th>
            <th className="py-2.5 px-3.5 w-[320px]">{t('expenses.cfg.colApprover')}</th>
          </tr>
        </thead>
        <tbody className={ODOO_LIST_TBODY_CLASS}>
          {loading ? (
            <SkeletonTable bodyOnly rows={5} cols={3} />
          ) : filtered.length === 0 ? (
            <tr>
              <td
                colSpan={3}
                className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400"
              >
                {t('expenses.cfg.empty')}
              </td>
            </tr>
          ) : (
            filtered.map((member) => {
              const isSaving = savingUserId === member.userId;
              return (
                <tr key={member.userId} className={ODOO_LIST_ROW_HOVER_CLASS}>
                  <td className="py-2.5 px-3.5">
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {member.displayName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {member.email}
                    </div>
                  </td>
                  <td className="py-2.5 px-3.5 text-slate-700 dark:text-slate-300">
                    <span className="font-medium">{member.role}</span>
                    {member.department && (
                      <span className="text-slate-400 dark:text-slate-500">
                        {' '}
                        · {member.department}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3.5">
                    <div className="flex items-center gap-2">
                      <select
                        disabled={isSaving}
                        value={
                          member.expenseApproverUserId
                            ? String(member.expenseApproverUserId)
                            : ''
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          void onUpdateApprover(
                            member.userId,
                            val ? Number(val) : null
                          );
                        }}
                        className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      >
                        <option value="">{t('expenses.cfg.autoApproveOpt')}</option>
                        {members
                          .filter((opt) => opt.userId !== member.userId)
                          .map((opt) => (
                            <option key={opt.userId} value={String(opt.userId)}>
                              {opt.displayName} ({opt.role})
                            </option>
                          ))}
                      </select>
                      {isSaving && (
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-600 shrink-0" />
                      )}
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </OdooListPage>
  );
}
