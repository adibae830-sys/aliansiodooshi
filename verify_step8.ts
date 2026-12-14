import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { NextFunction, Response } from 'express';
import { createApiApp } from './src/server/createApp.ts';
import {
  requireAdmin,
  requireAnyPermission,
  requireCompanyContext,
  type AuthRequest,
} from './src/middleware/auth.ts';
import type { CompanyAccessInfo } from './src/db/companies.ts';
import type { PublicDbUser } from './src/db/users.ts';
import { computeAccountingReportFromData } from './src/db/step7.ts';
import {
  computeCashFlowFromWorkspace,
  computeTrialBalanceFromWorkspace,
} from './src/lib/accountingLedger.ts';
import type { ErpWorkspace } from './src/types/erp.ts';

interface TestResult {
  id: string;
  name: string;
  status: 'PASS' | 'FAIL';
  detail: string;
}

const results: TestResult[] = [];

function formatErr(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const firstLine = msg.split('\n')[0] || msg;
  return firstLine.length > 240 ? `${firstLine.slice(0, 240)}...` : firstLine;
}

function record(id: string, name: string, fn: () => void) {
  try {
    fn();
    results.push({ id, name, status: 'PASS', detail: 'Verified' });
  } catch (err) {
    results.push({ id, name, status: 'FAIL', detail: formatErr(err) });
  }
}

async function recordAsync(id: string, name: string, fn: () => Promise<void>) {
  try {
    await fn();
    results.push({ id, name, status: 'PASS', detail: 'Verified' });
  } catch (err) {
    results.push({ id, name, status: 'FAIL', detail: formatErr(err) });
  }
}

function readText(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function extractBlock(content: string, marker: string, maxLen = 65000): string {
  const idx = content.indexOf(marker);
  assert.notEqual(idx, -1, `Marker not found: ${marker}`);
  const rest = content.slice(idx);
  const nextExport = rest.slice(marker.length).search(/\nexport\s+(async\s+)?function\s+/);
  if (nextExport === -1) return rest.slice(0, maxLen);
  return rest.slice(0, Math.min(maxLen, marker.length + nextExport));
}

async function runExpressMw(
  middlewares: Array<(req: AuthRequest, res: Response, next: NextFunction) => unknown>,
  reqOverrides: Partial<AuthRequest>
): Promise<{ status: number; body: unknown; nextCalled: boolean }> {
  return new Promise((resolve) => {
    let statusCode = 200;
    let resolved = false;
    const req: Partial<AuthRequest> = {
      headers: {},
      body: {},
      params: {},
      query: {},
      ...reqOverrides,
    };

    const mockRes = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        if (!resolved) {
          resolved = true;
          resolve({ status: statusCode, body: payload, nextCalled: false });
        }
        return this;
      },
    } as unknown as Response;

    let idx = 0;
    const next: NextFunction = (err?: unknown) => {
      if (err) {
        if (!resolved) {
          resolved = true;
          resolve({ status: 500, body: { error: String(err) }, nextCalled: false });
        }
        return;
      }
      idx += 1;
      if (idx >= middlewares.length) {
        if (!resolved) {
          resolved = true;
          resolve({ status: statusCode, body: null, nextCalled: true });
        }
        return;
      }
      Promise.resolve(middlewares[idx](req as AuthRequest, mockRes, next)).catch((e) => {
        if (!resolved) {
          resolved = true;
          resolve({ status: 500, body: { error: String(e) }, nextCalled: false });
        }
      });
    };

    Promise.resolve(middlewares[0](req as AuthRequest, mockRes, next)).catch((e) => {
      if (!resolved) {
        resolved = true;
        resolve({ status: 500, body: { error: String(e) }, nextCalled: false });
      }
    });
  });
}

function makeUser(overrides: Partial<PublicDbUser> = {}): PublicDbUser {
  return {
    id: 1,
    uid: 'uid-user-1',
    email: 'user@erp.local',
    displayName: 'User ERP',
    companyName: 'PT Sentra Herbal Internasional',
    role: 'user',
    approvalStatus: 'approved',
    department: 'Operasional',
    allowedModules: ['sales', 'inventory'],
    workspaceOwnerId: 1,
    sessionActiveCompanyId: 1,
    activeCompanyId: 1,
    ...overrides,
  };
}

function makeCompany(overrides: Partial<CompanyAccessInfo> = {}): CompanyAccessInfo {
  return {
    id: 1,
    code: 'SHI',
    legalName: 'PT Sentra Herbal Internasional',
    shortName: 'PT SHI',
    companyRole: 'manufacturer_maklon',
    npwp: null,
    phone: null,
    email: null,
    address: null,
    bpomFacilityCode: null,
    logoUrl: null,
    isActive: true,
    role: 'staff',
    department: 'Penjualan',
    approvalLevel: 1,
    allowedModules: ['sales'],
    allowedActions: {},
    canCrossCompanyFinance: false,
    isDefault: true,
    ...overrides,
  };
}

const migration011Sql = readText('src/db/migrations/011_step8_reporting_perf.sql');
const bootstrapTs = readText('src/db/bootstrap.ts');
const step8Ts = readText('src/db/step8.ts');
const step7Ts = readText('src/db/step7.ts');
const createAppTs = readText('src/server/createApp.ts');
const accountingViewTsx = readText('src/components/odoo/OdooAccountingView.tsx');
const executiveDashTsx = readText('src/components/odoo/OdooExecutiveDashboard.tsx');
const appSwitcherTsx = readText('src/components/odoo/OdooAppSwitcher.tsx');
const settingsViewTsx = readText('src/components/odoo/OdooSettingsView.tsx');
const exportModalTsx = readText('src/components/odoo/OdooExportModal.tsx');
const salesSubViewsTsx = readText('src/components/odoo/OdooSalesSubViews.tsx');
const salesViewTsx = readText('src/components/odoo/OdooSalesView.tsx');
const appTsx = readText('src/App.tsx');

// ============================================================================
// T1: Migration 011_step8_reporting_perf.sql & Bootstrap Sentinel Integrity
// ============================================================================
record('T1', 'Migration 011 non-destruktif (index-only) & bootstrap sentinel Tahap 1-7 utuh', () => {
  assert.doesNotMatch(migration011Sql, /DROP\s+TABLE|TRUNCATE|DELETE\s+FROM|ALTER\s+TABLE/i);
  const indexMatches = migration011Sql.match(/CREATE INDEX IF NOT EXISTS\s+idx_step8_/gi) || [];
  assert.ok(indexMatches.length >= 11, `Expected >= 11 step8 indexes, got ${indexMatches.length}`);

  for (const idxName of [
    'idx_step8_journal_entries_co_state_date',
    'idx_step8_invoices_co_state_move_scope_due',
    'idx_step8_payments_co_state_date',
    'idx_step8_sales_orders_co_state_status_date',
    'idx_step8_internal_dos_co_owner_status_val',
    'idx_step8_customer_dos_co_status_issued',
    'idx_step8_stock_lots_owner_phys_loc_status',
    'idx_step8_qc_inspections_co_decision_created',
    'idx_step8_reject_records_co_status',
    'idx_step8_mo_co_stage_sched',
    'idx_step8_po_buyer_state_date',
  ]) {
    assert.match(migration011Sql, new RegExp(idxName));
  }

  assert.match(bootstrapTs, /REQUIRED_SENTINEL_COLUMN_COUNT\s*=\s*21/);
  assert.match(bootstrapTs, /STEP7_SENTINEL_COLUMN_COUNT\s*=\s*4/);
  assert.match(bootstrapTs, /applyStep8ReportingIndexesIfNeeded/);
  assert.match(bootstrapTs, /011_step8_reporting_perf\.sql/);
  assert.match(bootstrapTs, /step8_perf_ready/);
});

// ============================================================================
// T2: Role-Aware Executive Dashboard Summary (SHI vs Trading) & Financial Guard
// ============================================================================
record('T2', 'getDashboardSummary role-aware (SHI vs Trading), isolasi company & redaksi keuangan untuk non-finance', () => {
  const dashBlock = extractBlock(step8Ts, 'export async function getDashboardSummary');
  // Strict company scoping on SO, PO, MO, QC, Inventory, Journal
  assert.match(dashBlock, /FROM sales_orders\s+WHERE company_id = \$\{companyId\}/);
  assert.match(dashBlock, /p\.ownership <> 'client_consigned'/);
  assert.match(dashBlock, /sl\.owner_company_id = \$\{companyId\}/);
  assert.match(dashBlock, /canViewFinancials = Boolean\(\s*ctx\.isAdmin \|\| allowedMods\.has\('invoicing'\) \|\| ctx\.canCrossCompanyFinance\s*\)/);
  assert.match(dashBlock, /if \(canViewFinancials\)/);
  assert.match(dashBlock, /financials,/);
  // Ensure SHI vs Trading Ready-to-Invoice DO logic uses company role distinction
  assert.match(dashBlock, /CASE WHEN \$\{isTrading\} THEN/);
  assert.match(dashBlock, /invoice_scope = 'shi_maklon_service'/);
  // Ensure SHI & Trading executive KPI differentiation in UI
  assert.match(executiveDashTsx, /isTrading = activeCompany\?\.companyRole === 'trading'/);
  assert.match(executiveDashTsx, /manufacturing_summary/);
  assert.match(executiveDashTsx, /delivery_summary/);
});

// ============================================================================
// T3: Operational Reports (6 Types) & Zero Client-Consigned Valuation
// ============================================================================
record('T3', 'getOperationalReport mendukung 6 laporan operasional & valuasi mengecualikan client_consigned', () => {
  const opBlock = extractBlock(step8Ts, 'export async function getOperationalReport');
  for (const repType of [
    'sales_summary',
    'purchase_summary',
    'manufacturing_summary',
    'inventory_valuation',
    'qc_summary',
    'delivery_summary',
  ]) {
    assert.match(opBlock, new RegExp(`reportType === '${repType}'|reportType: '${repType}'`));
  }
  assert.match(opBlock, /CASE WHEN pr\.ownership = 'client_consigned' THEN 0/);
  assert.match(opBlock, /stock_impact AS customer_do_stock_impact/);
  assert.match(opBlock, /CROSS JOIN LATERAL/);
});

// ============================================================================
// T4: Intercompany 2-Layer Trace & Cross-Company Redaction Enforcement
// ============================================================================
record('T4', 'getIntercompanyReport melacak rantai DO 2-layer + invoice terpisah & menjaga redaksi cross-company', () => {
  const icBlock = extractBlock(step8Ts, 'export async function getIntercompanyReport');
  assert.match(icBlock, /canSeeCounterparty = Boolean\(ctx\.isAdmin \|\| ctx\.canCrossCompanyFinance\)/);
  assert.match(icBlock, /const traceRows = canSeeCounterparty\s*\?\s*await execRawRows/);
  assert.match(icBlock, /:\s*await execRows/);
  assert.match(icBlock, /invoice_scope = 'shi_maklon_service'/);
  assert.match(icBlock, /invoice_scope = 'trading_customer_sales'/);
  assert.match(icBlock, /counterpartyRedacted: !canSeeCounterparty/);
  assert.match(executiveDashTsx, /crossCompanyAuthorized/);
});

// ============================================================================
// T5: Server Accounting Reports + Cash Flow Reconciliation Parity
// ============================================================================
record('T5', 'Laporan Akuntansi Server (TB, P&L, Balance Sheet, Aging, Cash Flow, GL) & konsistensi Cash Flow', () => {
  const accounts = [
    { id: 1, companyId: 1, userId: 1, code: '11120004', name: 'Bank Operasional SHI', accountType: 'Kas dan Bank', allowReconcile: false, createdAt: new Date() },
    { id: 2, companyId: 1, userId: 1, code: '11210015', name: 'Piutang Intercompany Jasa Maklon', accountType: 'Piutang', allowReconcile: true, createdAt: new Date() },
    { id: 3, companyId: 1, userId: 1, code: '41100010', name: 'Penjualan Jasa Maklon', accountType: 'Pendapatan', allowReconcile: false, createdAt: new Date() },
    { id: 4, companyId: 1, userId: 1, code: '61100010', name: 'Beban Operasional', accountType: 'Beban', allowReconcile: false, createdAt: new Date() },
    // Trading entity isolation check
    { id: 21, companyId: 2, userId: 1, code: '11120004', name: 'Bank Trading', accountType: 'Kas dan Bank', allowReconcile: false, createdAt: new Date() },
    { id: 22, companyId: 2, userId: 1, code: '41100020', name: 'Penjualan Produk Jadi', accountType: 'Pendapatan', allowReconcile: false, createdAt: new Date() },
  ];

  const entries = [
    // Opening cash prior to range: 2026-01-15 -> Bank +5.000.000 vs Capital/Maklon Rev
    { id: 1, companyId: 1, journalId: 1, entryNumber: 'SHI/JRN/2026/0001', entryDate: '2026-01-15', ref: 'OPEN-REV', state: 'posted', sourceDocType: 'manual_journal', sourceDocId: null, totalDebit: 5000000, totalCredit: 5000000, reversalOfId: null, intercompanyTxId: null, fiscalPeriodId: null, notes: null, createdByUserId: 1, postedByUserId: 1, postedAt: new Date(), createdAt: new Date() },
    // Period cash inflow: 2026-04-05 -> +3.000.000
    { id: 2, companyId: 1, journalId: 1, entryNumber: 'SHI/JRN/2026/0002', entryDate: '2026-04-05', ref: 'PAY-IN-1', state: 'posted', sourceDocType: 'payment', sourceDocId: 1, totalDebit: 3000000, totalCredit: 3000000, reversalOfId: null, intercompanyTxId: null, fiscalPeriodId: null, notes: null, createdByUserId: 1, postedByUserId: 1, postedAt: new Date(), createdAt: new Date() },
    // Period cash outflow: 2026-04-10 -> -1.200.000
    { id: 3, companyId: 1, journalId: 1, entryNumber: 'SHI/JRN/2026/0003', entryDate: '2026-04-10', ref: 'EXP-1', state: 'posted', sourceDocType: 'manual_journal', sourceDocId: null, totalDebit: 1200000, totalCredit: 1200000, reversalOfId: null, intercompanyTxId: null, fiscalPeriodId: null, notes: null, createdByUserId: 1, postedByUserId: 1, postedAt: new Date(), createdAt: new Date() },
    // Foreign Trading entry must never leak into SHI
    { id: 4, companyId: 2, journalId: 2, entryNumber: 'TRD/JRN/2026/0001', entryDate: '2026-04-06', ref: 'TRD-ONLY', state: 'posted', sourceDocType: 'manual_journal', sourceDocId: null, totalDebit: 99000000, totalCredit: 99000000, reversalOfId: null, intercompanyTxId: null, fiscalPeriodId: null, notes: null, createdByUserId: 1, postedByUserId: 1, postedAt: new Date(), createdAt: new Date() },
  ];

  const items = [
    { id: 1, companyId: 1, journalEntryId: 1, accountId: 1, partnerId: null, label: 'Saldo Awal Bank', debit: 5000000, credit: 0, reconciled: false, entryDate: '2026-01-15', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    { id: 2, companyId: 1, journalEntryId: 1, accountId: 3, partnerId: null, label: 'Pendapatan Awal', debit: 0, credit: 5000000, reconciled: false, entryDate: '2026-01-15', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    { id: 3, companyId: 1, journalEntryId: 2, accountId: 1, partnerId: 2, label: 'Terima Pembayaran Maklon', debit: 3000000, credit: 0, reconciled: true, entryDate: '2026-04-05', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    { id: 4, companyId: 1, journalEntryId: 2, accountId: 2, partnerId: 2, label: 'Pelunasan AR Intercompany', debit: 0, credit: 3000000, reconciled: true, entryDate: '2026-04-05', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    { id: 5, companyId: 1, journalEntryId: 3, accountId: 4, partnerId: null, label: 'Biaya Operasional', debit: 1200000, credit: 0, reconciled: false, entryDate: '2026-04-10', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    { id: 6, companyId: 1, journalEntryId: 3, accountId: 1, partnerId: null, label: 'Keluar Bank', debit: 0, credit: 1200000, reconciled: false, entryDate: '2026-04-10', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    // Trading items
    { id: 7, companyId: 2, journalEntryId: 4, accountId: 21, partnerId: null, label: 'Kas Trading', debit: 99000000, credit: 0, reconciled: false, entryDate: '2026-04-06', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    { id: 8, companyId: 2, journalEntryId: 4, accountId: 22, partnerId: null, label: 'Revenue Trading', debit: 0, credit: 99000000, reconciled: false, entryDate: '2026-04-06', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
  ];

  const cf = computeAccountingReportFromData(
    { companyId: 1, accounts, entries, items, invoices: [], partners: [] },
    'cash_flow',
    { dateFrom: '2026-04-01', dateTo: '2026-04-30' }
  ) as {
    openingCash: number;
    totalInflow: number;
    totalOutflow: number;
    netCashChange: number;
    endingCash: number;
    rows: unknown[];
  };

  assert.equal(cf.openingCash, 5000000);
  assert.equal(cf.totalInflow, 3000000);
  assert.equal(cf.totalOutflow, 1200000);
  assert.equal(cf.netCashChange, 1800000);
  assert.equal(cf.endingCash, 6800000);
  assert.equal(cf.rows.length, 2);

  // Client-side accountingLedger parity check
  const ws = {
    activeCompany: { id: 1, code: 'SHI', shortName: 'PT SHI', companyRole: 'manufacturer_maklon' },
    accounts,
    journalEntries: entries,
    journalItems: items,
    invoices: [],
    payments: [],
    partners: [],
  } as unknown as ErpWorkspace;

  const clientCf = computeCashFlowFromWorkspace(ws, '2026-04-01', '2026-04-30');
  assert.equal(clientCf.openingCash, cf.openingCash);
  assert.equal(clientCf.endingCash, cf.endingCash);

  const shiTb = computeTrialBalanceFromWorkspace(ws, '2026-01-01', '2026-04-30');
  assert.equal(shiTb.isBalanced, true);
  assert.equal(shiTb.rows.find((r) => r.code === '11120004')?.endingDebit, 6800000);
});

// ============================================================================
// T6: >300 Row Scale Integrity (Server Ledger Report vs Workspace 300-row cap)
// ============================================================================
record('T6', 'Server /api/accounting/reports akurat memproses >300 entri jurnal tanpa terpotong limit workspace', () => {
  const accounts = [
    { id: 1, companyId: 1, userId: 1, code: '11120004', name: 'Bank SHI', accountType: 'Kas dan Bank', allowReconcile: false, createdAt: new Date() },
    { id: 2, companyId: 1, userId: 1, code: '41100010', name: 'Jasa Maklon', accountType: 'Pendapatan', allowReconcile: false, createdAt: new Date() },
  ];

  const count = 350;
  const entries = [];
  const items = [];
  for (let idx = 1; idx <= count; idx += 1) {
    const day = String(((idx - 1) % 28) + 1).padStart(2, '0');
    const dateStr = `2026-04-${day}`;
    entries.push({
      id: idx,
      companyId: 1,
      journalId: 1,
      entryNumber: `SHI/JRN/2026/${String(idx).padStart(4, '0')}`,
      entryDate: dateStr,
      ref: `BATCH-${idx}`,
      state: 'posted',
      sourceDocType: 'manual_journal',
      sourceDocId: null,
      totalDebit: 10000,
      totalCredit: 10000,
      reversalOfId: null,
      intercompanyTxId: null,
      fiscalPeriodId: null,
      notes: null,
      createdByUserId: 1,
      postedByUserId: 1,
      postedAt: new Date(),
      createdAt: new Date(),
    });
    items.push(
      {
        id: idx * 2 - 1,
        companyId: 1,
        journalEntryId: idx,
        accountId: 1,
        partnerId: null,
        label: `Cash In #${idx}`,
        debit: 10000,
        credit: 0,
        reconciled: false,
        entryDate: dateStr,
        currency: 'IDR',
        reconcileRef: null,
        createdAt: new Date(),
      },
      {
        id: idx * 2,
        companyId: 1,
        journalEntryId: idx,
        accountId: 2,
        partnerId: null,
        label: `Rev #${idx}`,
        debit: 0,
        credit: 10000,
        reconciled: false,
        entryDate: dateStr,
        currency: 'IDR',
        reconcileRef: null,
        createdAt: new Date(),
      }
    );
  }

  const gl = computeAccountingReportFromData(
    { companyId: 1, accounts, entries, items, invoices: [], partners: [] },
    'general_ledger',
    { dateFrom: '2026-04-01', dateTo: '2026-04-30' }
  ) as { rows: unknown[]; totalDebit: number; totalCredit: number };
  assert.equal(gl.rows.length, 700, 'Must preserve all 700 journal lines from 350 entries');
  assert.equal(gl.totalDebit, 3500000);
  assert.equal(gl.totalCredit, 3500000);

  const tb = computeAccountingReportFromData(
    { companyId: 1, accounts, entries, items, invoices: [], partners: [] },
    'trial_balance',
    { dateFrom: '2026-04-01', dateTo: '2026-04-30' }
  ) as { isBalanced: boolean; totals: { endingDebit: number; endingCredit: number } };
  assert.equal(tb.isBalanced, true);
  assert.equal(tb.totals.endingDebit, 3500000);
  assert.equal(tb.totals.endingCredit, 3500000);

  // Confirm step7 generateAccountingReport fetches full table without 300-row workspace cap
  const genBlock = extractBlock(step7Ts, 'export async function generateAccountingReport');
  assert.doesNotMatch(genBlock, /\.limit\(300\)/);
});

// ============================================================================
// T7: Data Integrity Audit Checks Coverage
// ============================================================================
record('T7', 'runDataIntegrityCheck mencakup 7 audit konsistensi SO, DO 2-layer, stok, faktur & jurnal', () => {
  const checkBlock = extractBlock(step8Ts, 'export async function runDataIntegrityCheck');
  for (const key of [
    'unjournaled_invoices',
    'unjournaled_payments',
    'invoice_residual_mismatch',
    'unbalanced_journals',
    'so_delivery_invoice_sync',
    'stock_lot_anomalies',
    'delivery_layer_integrity',
  ]) {
    assert.match(checkBlock, new RegExp(`key:\\s*'${key}'`));
  }
  assert.match(checkBlock, /stock_impact <> 'none'/);
  assert.match(checkBlock, /stock_deducted = false/);
  assert.match(checkBlock, /qty_reserved > qty_on_hand \+ 0\.001/);
});

// ============================================================================
// T8: Non-Destructive Data Integrity Repair Guarantees
// ============================================================================
record('T8', 'repairDataIntegrity hanya sinkronisasi non-destruktif (tanpa hapus stok/jurnal) & menulis audit log', () => {
  const repairBlock = extractBlock(step8Ts, 'export async function repairDataIntegrity');
  assert.doesNotMatch(repairBlock, /DELETE\s+FROM|TRUNCATE|DROP/i);
  assert.doesNotMatch(repairBlock, /UPDATE\s+stock_lots/i);
  assert.match(repairBlock, /UPDATE invoices\s+SET residual_amount/);
  assert.match(repairBlock, /backfillMissingJournalsForCompany\(userId, ctx\)/);
  assert.match(repairBlock, /recomputeSoDeliveredAndSyncStatus\(tx, so\.id\)/);
  assert.match(repairBlock, /recomputeSoInvoicedAndSyncStatus\(tx, so\.id\)/);
  assert.match(repairBlock, /action: 'repair_data_integrity'/);
  assert.match(repairBlock, /beforeTotalIssues: before\.totalIssues/);
  assert.match(repairBlock, /afterTotalIssues: after\.totalIssues/);
});

// ============================================================================
// T9: API Routes, Auth 401 & RBAC 403 Enforcement
// ============================================================================
await recordAsync('T9', 'Semua route Step 8 terpasang + proteksi 401 unauthenticated & 403 RBAC', async () => {
  const app = createApiApp();
  const internalApp = app as unknown as {
    _router?: { stack?: Array<{ route?: { path?: string; methods?: Record<string, boolean> } }> };
    router?: { stack?: Array<{ route?: { path?: string; methods?: Record<string, boolean> } }> };
  };
  const routerStack = internalApp._router?.stack || internalApp.router?.stack || [];
  const routeKeys = new Set(
    routerStack
      .filter((layer) => layer.route?.path)
      .flatMap((layer) =>
        Object.keys(layer.route?.methods || {}).map((m) => `${m.toUpperCase()} ${layer.route!.path}`)
      )
  );

  for (const expectedRoute of [
    'GET /api/dashboard/summary',
    'GET /api/reports/operational',
    'GET /api/reports/intercompany',
    'GET /api/admin/integrity-check',
    'POST /api/admin/integrity-check/repair',
    'GET /api/accounting/reports',
  ]) {
    assert.ok(routeKeys.has(expectedRoute), `Missing route: ${expectedRoute}`);
  }

  // Real HTTP unauthenticated requests return 401
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    for (const ep of [
      { method: 'GET', url: '/api/dashboard/summary' },
      { method: 'GET', url: '/api/reports/operational?type=sales_summary' },
      { method: 'GET', url: '/api/reports/intercompany' },
      { method: 'GET', url: '/api/admin/integrity-check' },
      { method: 'POST', url: '/api/admin/integrity-check/repair' },
    ]) {
      const resp = await fetch(`${baseUrl}${ep.url}`, { method: ep.method });
      assert.equal(resp.status, 401, `${ep.method} ${ep.url} should return 401 without auth`);
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  // RBAC checks via middleware
  const nonAdminStaff = makeUser({ id: 25, role: 'user', allowedModules: ['sales'] });
  const salesOnlyCo = makeCompany({
    id: 1,
    role: 'sales',
    allowedModules: ['sales'],
    allowedActions: { sales: ['view'] },
  });

  // Non-admin denied on /api/admin/integrity-check
  const adminDenied = await runExpressMw([requireCompanyContext(), requireAdmin], {
    dbUser: nonAdminStaff,
    activeCompany: salesOnlyCo,
    activeCompanyId: 1,
    allowedCompanyIds: [1],
    allowedCompanies: [salesOnlyCo],
  });
  assert.equal(adminDenied.status, 403);

  // Warehouse staff denied on /api/reports/intercompany (requires invoicing or sales)
  const warehouseOnlyCo = makeCompany({
    id: 1,
    role: 'warehouse',
    allowedModules: ['inventory'],
    allowedActions: { inventory: ['view'] },
  });
  const icDenied = await runExpressMw(
    [
      requireCompanyContext(),
      requireAnyPermission([
        { module: 'invoicing', action: 'view' },
        { module: 'sales', action: 'view' },
      ]),
    ],
    {
      dbUser: nonAdminStaff,
      activeCompany: warehouseOnlyCo,
      activeCompanyId: 1,
      allowedCompanyIds: [1],
      allowedCompanies: [warehouseOnlyCo],
    }
  );
  assert.equal(icDenied.status, 403);

  // Operational report module check verified in createApp
  assert.match(createAppTs, /if \(!ctx\.isAdmin && !reqMods\.some\(\(m\) => ctx\.allowedModules\.includes\(m\)\)\)/);
  assert.match(createAppTs, /'cash_flow'/);
});

// ============================================================================
// T10: UI Report Sync, Executive Dashboard, Hardcode Removal & Step 6-7 Regression
// ============================================================================
record('T10', 'Sinkronisasi UI Accounting, Dashboard Home, pembersihan hardcode & kompatibilitas Step 1-7', () => {
  // 1) OdooAccountingView server report sync + Cash Flow / Executive Summary / Invoice Analysis + Export/Print
  assert.match(appTsx, /\/api\/accounting\/reports/);
  assert.match(accountingViewTsx, /onFetchAccountingReport/);
  assert.match(accountingViewTsx, /serverReportState/);
  assert.match(accountingViewTsx, /effectiveTrialBalance/);
  assert.match(accountingViewTsx, /effectiveProfitAndLoss/);
  assert.match(accountingViewTsx, /effectiveBalanceSheet/);
  assert.match(accountingViewTsx, /effectiveCashFlow/);
  assert.match(accountingViewTsx, /handleExportCurrentAccountingCsv/);
  assert.match(accountingViewTsx, /window\.print\(\)/);
  assert.match(accountingViewTsx, /executive_summary/);
  assert.match(accountingViewTsx, /invoice_analysis/);

  // 2) Clean Odoo-style Home (App Launcher + Dashboard icon) & dedicated Dashboard module + Settings integrity panel
  assert.doesNotMatch(appSwitcherTsx, /<OdooExecutiveDashboard/);
  assert.match(appSwitcherTsx, /key:\s*'dashboard'/);
  assert.match(settingsViewTsx, /Audit Integritas Data ERP/);
  assert.match(appTsx, /activeApp === 'dashboard'/);
  assert.match(appTsx, /<OdooExecutiveDashboard/);
  assert.match(appTsx, /onFetchDashboardSummary/);
  assert.match(appTsx, /\/api\/dashboard\/summary/);
  assert.match(appTsx, /\/api\/reports\/operational/);
  assert.match(appTsx, /\/api\/reports\/intercompany/);
  assert.match(appTsx, /\/api\/admin\/integrity-check/);
  assert.match(appTsx, /\/api\/admin\/integrity-check\/repair/);

  // 3) Hardcodes removed from OdooExportModal & OdooSalesSubViews + Sales reports enhanced
  assert.doesNotMatch(exportModalTsx, /return 'Tim Maklon B2B & OEM'/);
  assert.doesNotMatch(exportModalTsx, /return 'Gudang Pabrik SHI \(WH\)'/);
  assert.doesNotMatch(exportModalTsx, /return 'Daftar Harga Maklon IDR'/);
  assert.doesNotMatch(exportModalTsx, /\|\| 'Cikarang'/);

  assert.doesNotMatch(salesSubViewsTsx, /totalRevenue \* 0\.15/);
  assert.doesNotMatch(salesSubViewsTsx, /Tim Registrasi BPOM & Sampel R&D/);

  assert.match(salesViewTsx, /customerGroups/);
  assert.match(salesViewTsx, /productGroups/);
  assert.match(salesViewTsx, /teamGroups/);
  assert.match(salesViewTsx, /exportSalesReportCsv/);

  // 4) No prohibited window.alert/open or empty stubs
  for (const ui of [accountingViewTsx, executiveDashTsx, appSwitcherTsx, exportModalTsx, salesSubViewsTsx, salesViewTsx]) {
    assert.doesNotMatch(ui, /window\.alert\(|window\.open\(/);
  }
});

async function main() {
  console.log('\n=== STEP 8 VERIFICATION RESULTS (T1 - T10) ===');
  let passCount = 0;
  for (const r of results) {
    if (r.status === 'PASS') passCount += 1;
    console.log(`[${r.status}] ${r.id} - ${r.name}: ${r.detail}`);
  }
  console.log(`\nSummary: ${passCount}/${results.length} PASSED`);
  if (passCount !== results.length) {
    process.exitCode = 1;
  }
}

void main();
