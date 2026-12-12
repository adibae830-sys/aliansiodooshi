import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Response } from 'express';
import { PgDialect } from 'drizzle-orm/pg-core';
import { createApiApp } from './src/server/createApp.ts';
import {
  requireCompanyContext,
  requirePermission,
  type AuthRequest,
} from './src/middleware/auth.ts';
import type { CompanyAccessInfo } from './src/db/companies.ts';
import type { PublicDbUser } from './src/db/users.ts';
import { setMultiCompanySchemaReady } from './src/db/bootstrap.ts';
import { ensureCompanyAccountingDefaults } from './src/db/coa.ts';
import {
  assertOpenFiscalPeriod,
  computeAccountingReportFromData,
  createAndPostJournalEntryInTx,
  createPaymentJournalInTx,
  generateJournalForInvoiceInTx,
  type DbTx,
} from './src/db/step7.ts';
import {
  auditLogs,
  bankAccounts,
  chartOfAccounts,
  companies,
  companyAccountingConfigs,
  companySequences,
  fiscalPeriods,
  invoices,
  journalEntries,
  journalItems,
  journals,
  payments,
  taxConfigurations,
} from './src/db/schema.ts';
import {
  computeAgingFromWorkspace,
  computeBalanceSheetFromWorkspace,
  computeLedgerCashAndLiquidity,
  computeProfitAndLossFromWorkspace,
  computeTaxSummaryFromLedger,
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

function extractBlock(content: string, marker: string, maxLen = 50000): string {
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
    uid: 'uid-staff-1',
    email: 'staff@erp.local',
    displayName: 'Staff ERP',
    companyName: 'PT Sentra Herbal Internasional',
    role: 'user',
    approvalStatus: 'approved',
    department: 'Akuntansi',
    allowedModules: ['invoicing', 'sales', 'purchase', 'contacts'],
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
    role: 'accounting',
    department: 'Akuntansi & Keuangan',
    approvalLevel: 3,
    allowedModules: ['invoicing', 'sales', 'purchase', 'contacts'],
    allowedActions: {},
    canCrossCompanyFinance: false,
    isDefault: true,
    ...overrides,
  };
}

// ============================================================================
// In-Memory Drizzle Mock Tx for Step 7 Ledger Engine Behavioral Tests
// ============================================================================
function createStep7MockTx() {
  const dialect = new PgDialect();
  type Row = Record<string, unknown>;
  const store = new Map<unknown, Row[]>();
  const seqCounters = new Map<unknown, number>();

  const tables = [
    companies,
    companySequences,
    chartOfAccounts,
    journals,
    taxConfigurations,
    fiscalPeriods,
    bankAccounts,
    companyAccountingConfigs,
    invoices,
    journalEntries,
    journalItems,
    payments,
    auditLogs,
  ];
  for (const t of tables) {
    store.set(t, []);
    seqCounters.set(t, 100);
  }

  const camelCaseColMap: Record<string, string> = {
    company_id: 'companyId',
    user_id: 'userId',
    account_id: 'accountId',
    journal_id: 'journalId',
    journal_entry_id: 'journalEntryId',
    source_doc_type: 'sourceDocType',
    source_doc_id: 'sourceDocId',
    reversal_of_id: 'reversalOfId',
    doc_type: 'docType',
    fiscal_year: 'fiscalYear',
    next_number: 'nextNumber',
    invoice_id: 'invoiceId',
    entry_date: 'entryDate',
    payment_date: 'paymentDate',
  };

  const evaluatePredicate = (row: Row, sqlStr: string, params: unknown[]): boolean => {
    // Parse Drizzle SQL WHERE expression tokens in parameter order
    // Strategy: find column comparisons `"table"."col" = $k`, `"col" != $k`, `"col" <> $k`, `"col" is null`, `"col" in ($a, $b, ...)`
    const tokens: Array<{ col: string; op: string; paramIdx?: number; inIndices?: number[] }> = [];
    const regex =
      /"([a-z0-9_]+)"\."([a-z0-9_]+)"\s*(=|!=|<>|in|is null)\s*(?:\(([^)]+)\)|\$(\d+))?/gi;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(sqlStr)) !== null) {
      const colSnake = match[2];
      const op = match[3].toLowerCase();
      const inList = match[4];
      const pIdx = match[5] ? Number(match[5]) - 1 : undefined;
      const inIndices = inList
        ? Array.from(inList.matchAll(/\$(\d+)/g)).map((m) => Number(m[1]) - 1)
        : undefined;
      tokens.push({ col: camelCaseColMap[colSnake] || colSnake, op, paramIdx: pIdx, inIndices });
    }

    for (const tk of tokens) {
      const val = row[tk.col];
      if (tk.op === '=') {
        if (tk.paramIdx !== undefined && val !== params[tk.paramIdx]) return false;
      } else if (tk.op === '!=' || tk.op === '<>') {
        if (tk.paramIdx !== undefined && val === params[tk.paramIdx]) return false;
      } else if (tk.op === 'is null') {
        if (val !== null && val !== undefined) return false;
      } else if (tk.op === 'in') {
        const allowed = (tk.inIndices || []).map((idx) => params[idx]);
        if (!allowed.includes(val)) return false;
      }
    }
    return true;
  };

  const nextId = (tbl: unknown) => {
    const cur = (seqCounters.get(tbl) || 100) + 1;
    seqCounters.set(tbl, cur);
    return cur;
  };

  const tx = {
    select() {
      let targetTable: unknown = null;
      let whereExpr: unknown = null;
      let maxRows: number | null = null;
      const exec = (): Row[] => {
        const rows = store.get(targetTable) || [];
        let out = rows;
        if (whereExpr) {
          const q = dialect.sqlToQuery(whereExpr as Parameters<typeof dialect.sqlToQuery>[0]);
          out = rows.filter((r) => evaluatePredicate(r, q.sql, q.params));
        }
        if (maxRows !== null) out = out.slice(0, maxRows);
        return out.map((r) => ({ ...r }));
      };
      const chain: Record<string, unknown> = {
        from(tbl: unknown) {
          targetTable = tbl;
          return chain;
        },
        where(expr: unknown) {
          whereExpr = expr;
          return chain;
        },
        orderBy() {
          return chain;
        },
        limit(n: number) {
          maxRows = n;
          return chain;
        },
        for() {
          return chain;
        },
        then(resolve: (v: Row[]) => void, reject?: (e: unknown) => void) {
          return Promise.resolve(exec()).then(resolve, reject);
        },
      };
      return chain;
    },
    insert(tbl: unknown) {
      let valuesToInsert: Row[] = [];
      const exec = (): Row[] => {
        const rows = store.get(tbl) || [];
        const inserted: Row[] = [];
        for (const v of valuesToInsert) {
          const newRow: Row = {
            id: v.id ?? nextId(tbl),
            createdAt: new Date(),
            ...v,
          };
          rows.push(newRow);
          inserted.push({ ...newRow });
        }
        return inserted;
      };
      return {
        values(vals: Row | Row[]) {
          valuesToInsert = Array.isArray(vals) ? vals : [vals];
          return {
            returning() {
              return Promise.resolve(exec());
            },
            then(resolve: (v: Row[]) => void, reject?: (e: unknown) => void) {
              return Promise.resolve(exec()).then(resolve, reject);
            },
          };
        },
      };
    },
    update(tbl: unknown) {
      let patch: Row = {};
      return {
        set(values: Row) {
          patch = values;
          return {
            where(expr: unknown) {
              const exec = (): Row[] => {
                const q = dialect.sqlToQuery(expr as Parameters<typeof dialect.sqlToQuery>[0]);
                const rows = store.get(tbl) || [];
                const updated: Row[] = [];
                for (const row of rows) {
                  if (evaluatePredicate(row, q.sql, q.params)) {
                    for (const [k, val] of Object.entries(patch)) {
                      if (
                        k === 'nextNumber' &&
                        val !== null &&
                        typeof val === 'object'
                      ) {
                        row[k] = Number(row[k] || 1) + 1;
                      } else {
                        row[k] = val;
                      }
                    }
                    updated.push({ ...row });
                  }
                }
                return updated;
              };
              return {
                returning() {
                  return Promise.resolve(exec());
                },
                then(resolve: (v: Row[]) => void, reject?: (e: unknown) => void) {
                  return Promise.resolve(exec()).then(resolve, reject);
                },
              };
            },
          };
        },
      };
    },
  };

  return { tx: tx as unknown as DbTx, store };
}

const migrationSql = readText('src/db/migrations/010_step7_accounting.sql');
const schemaTs = readText('src/db/schema.ts');
const bootstrapTs = readText('src/db/bootstrap.ts');
const coaTs = readText('src/db/coa.ts');
const companiesTs = readText('src/db/companies.ts');
const step7Ts = readText('src/db/step7.ts');
const step6Ts = readText('src/db/step6.ts');
const erpTs = readText('src/db/erp.ts');
const createAppTs = readText('src/server/createApp.ts');
const accountingViewTsx = readText('src/components/odoo/OdooAccountingView.tsx');
const appTsx = readText('src/App.tsx');

setMultiCompanySchemaReady(true);

// ============================================================================
// T1: Migration 010_step7_accounting.sql, DB Triggers, Schema & Bootstrap Sync
// ============================================================================
record('T1', 'Migration 010 non-destruktif, trigger balanced GL, company_accounting_configs & bootstrap sentinel utuh', () => {
  assert.doesNotMatch(migrationSql, /DROP TABLE|TRUNCATE|DELETE FROM/i);
  assert.match(migrationSql, /CREATE TABLE IF NOT EXISTS company_accounting_configs/i);
  assert.match(migrationSql, /rls_company_accounting_configs/i);
  assert.match(migrationSql, /fn_enforce_balanced_posted_journal_entry/i);
  assert.match(migrationSql, /trg_journal_entry_balanced/i);
  assert.match(migrationSql, /idx_je_company_source/i);
  assert.match(migrationSql, /idx_payments_company_inv/i);

  assert.match(schemaTs, /export const companyAccountingConfigs = pgTable\('company_accounting_configs'/);
  assert.match(schemaTs, /arIntercompanyAccountId:/);
  assert.match(schemaTs, /apIntercompanyAccountId:/);
  assert.match(schemaTs, /inventoryClearingAccountId:/);
  assert.match(schemaTs, /paymentMethod:/);

  assert.match(bootstrapTs, /REQUIRED_SENTINEL_COLUMN_COUNT\s*=\s*21/);
  assert.match(bootstrapTs, /STEP7_SENTINEL_COLUMN_COUNT\s*=\s*4/);
  assert.match(bootstrapTs, /010_step7_accounting\.sql/);
  assert.match(bootstrapTs, /'company_accounting_configs'/);
});

// ============================================================================
// T2: Per-Company COA, Journals, Tax, Fiscal Periods, Bank & Config Isolation
// ============================================================================
await recordAsync('T2', 'Seed COA/jurnal/pajak/periode/bank & company_accounting_configs terisolasi ketat per company', async () => {
  assert.match(coaTs, /'11210015'.*Piutang Intercompany Jasa Maklon/);
  assert.match(coaTs, /'21110025'.*Utang Intercompany Jasa Maklon/);
  assert.match(coaTs, /'11300210'.*Persediaan Dalam Perjalanan \/ Clearing Pembelian/);
  assert.match(coaTs, /eq\(chartOfAccounts\.companyId,\s*companyId\)/);
  assert.match(companiesTs, /ensureCompanyAccountingDefaults\(tx,\s*workspaceOwnerId,\s*co\.id,\s*co\.code,\s*co\.companyRole\)/);

  const { tx, store } = createStep7MockTx();
  (store.get(companies) || []).push(
    { id: 1, code: 'SHI', companyRole: 'manufacturer_maklon', legalName: 'PT Sentra Herbal Internasional' },
    { id: 2, code: 'TRD', companyRole: 'trading', legalName: 'PT Herbal Nusantara Trading' }
  );

  const shiInit = await ensureCompanyAccountingDefaults(tx as never, 1, 1, 'SHI', 'manufacturer_maklon');
  const trdInit = await ensureCompanyAccountingDefaults(tx as never, 1, 2, 'TRD', 'trading');

  assert.ok(shiInit.accounts.length >= 60, 'SHI should have full Indonesian COA');
  assert.ok(trdInit.accounts.length >= 60, 'TRD should have full Indonesian COA');
  assert.ok(shiInit.accounts.every((a) => a.companyId === 1));
  assert.ok(trdInit.accounts.every((a) => a.companyId === 2));

  // Ensure completely distinct account IDs between SHI and TRD
  const shiIds = new Set(shiInit.accounts.map((a) => a.id));
  assert.ok(trdInit.accounts.every((a) => !shiIds.has(a.id)), 'COA IDs must not overlap across companies');

  assert.equal(shiInit.journals.length, 6);
  assert.equal(trdInit.journals.length, 6);
  assert.notEqual(shiInit.config.arAccountId, trdInit.config.arAccountId);
  assert.notEqual(shiInit.config.arIntercompanyAccountId, trdInit.config.arIntercompanyAccountId);

  const taxRows = store.get(taxConfigurations) || [];
  assert.equal(taxRows.filter((t) => t.companyId === 1).length, 3);
  assert.equal(taxRows.filter((t) => t.companyId === 2).length, 3);

  const periodRows = store.get(fiscalPeriods) || [];
  assert.equal(periodRows.filter((p) => p.companyId === 1).length, 12);
  assert.equal(periodRows.filter((p) => p.companyId === 2).length, 12);

  const bankRows = store.get(bankAccounts) || [];
  assert.equal(bankRows.filter((b) => b.companyId === 1).length, 1);
  assert.equal(bankRows.filter((b) => b.companyId === 2).length, 1);
});

// ============================================================================
// T3: Auto-Journal Vendor Bill (Trading) + Idempotensi
// ============================================================================
await recordAsync('T3', 'Auto-Journal Vendor Bill (Trading): Debit Clearing + PPN Masukan vs Credit AP, idempoten tanpa duplikasi', async () => {
  const { tx, store } = createStep7MockTx();
  (store.get(companies) || []).push(
    { id: 1, code: 'SHI', companyRole: 'manufacturer_maklon' },
    { id: 2, code: 'TRD', companyRole: 'trading' }
  );
  const trdDefaults = await ensureCompanyAccountingDefaults(tx as never, 1, 2, 'TRD', 'trading');

  (store.get(invoices) || []).push({
    id: 501,
    userId: 1,
    companyId: 2,
    invoiceNumber: 'TRD/BILL/2026/0001',
    invoiceScope: 'trading_vendor_bill',
    moveType: 'in_bill',
    partnerId: 30,
    purchaseOrderId: 90,
    salesOrderId: null,
    tradingPoRef: 'TRD/PO/2026/0010',
    description: 'Vendor Bill Bahan Kemasan',
    amount: 11100000,
    taxAmount: 1100000,
    amountPaid: 0,
    residualAmount: 11100000,
    state: 'posted',
    dueDate: '2026-04-30',
    postedAt: new Date('2026-04-01T08:00:00Z'),
    journalEntryId: null,
    journalId: null,
    intercompanyTxId: null,
  });

  const ctx = { companyId: 2, companyCode: 'TRD', companyRole: 'trading', actorUserId: 1 };
  const first = await generateJournalForInvoiceInTx(tx, 1, 501, ctx);
  assert.ok(first, 'Journal result must be created');
  assert.equal(first.entry.companyId, 2);
  assert.equal(first.entry.state, 'posted');
  assert.equal(first.entry.totalDebit, 11100000);
  assert.equal(first.entry.totalCredit, 11100000);
  assert.equal(first.items.length, 3);

  const clrItem = first.items.find((i) => i.accountId === trdDefaults.config.inventoryClearingAccountId);
  const ppnItem = first.items.find((i) => i.accountId === trdDefaults.config.ppnInAccountId);
  const apItem = first.items.find((i) => i.accountId === trdDefaults.config.apAccountId);
  assert.equal(clrItem?.debit, 10000000);
  assert.equal(ppnItem?.debit, 1100000);
  assert.equal(apItem?.credit, 11100000);

  // Idempotency: second call returns existing entry and creates NO extra entries
  const second = await generateJournalForInvoiceInTx(tx, 1, 501, ctx);
  assert.equal(second?.entry.id, first.entry.id);
  assert.equal((store.get(journalEntries) || []).length, 1);
  assert.equal((store.get(journalEntries) || []).filter((j) => j.companyId === 1).length, 0);
});

// ============================================================================
// T4: Auto-Journal Trading Sales Invoice (Customer AR & Sales Revenue)
// ============================================================================
await recordAsync('T4', 'Auto-Journal Trading Sales Invoice: Debit Piutang Dagang vs Credit Pendapatan Produk + PPN Keluaran', async () => {
  const { tx, store } = createStep7MockTx();
  (store.get(companies) || []).push({ id: 2, code: 'TRD', companyRole: 'trading' });
  const trdDefaults = await ensureCompanyAccountingDefaults(tx as never, 1, 2, 'TRD', 'trading');

  (store.get(invoices) || []).push({
    id: 502,
    userId: 1,
    companyId: 2,
    invoiceNumber: 'TRD/INV/2026/0002',
    invoiceScope: 'trading_customer_sales',
    moveType: 'out_invoice',
    partnerId: 40,
    purchaseOrderId: null,
    salesOrderId: 102,
    description: 'Faktur Penjualan Produk Jadi Herbal',
    amount: 22200000,
    taxAmount: 2200000,
    amountPaid: 0,
    residualAmount: 22200000,
    state: 'posted',
    dueDate: '2026-04-30',
    postedAt: new Date('2026-04-05T08:00:00Z'),
    journalEntryId: null,
    journalId: null,
  });

  const res = await generateJournalForInvoiceInTx(tx, 1, 502, {
    companyId: 2,
    companyCode: 'TRD',
    companyRole: 'trading',
    actorUserId: 1,
  });
  assert.ok(res);
  assert.equal(res.entry.companyId, 2);
  assert.equal(res.entry.totalDebit, 22200000);
  assert.equal(res.entry.totalCredit, 22200000);

  const arLine = res.items.find((i) => i.accountId === trdDefaults.config.arAccountId);
  const revLine = res.items.find((i) => i.accountId === trdDefaults.config.salesRevenueAccountId);
  const taxLine = res.items.find((i) => i.accountId === trdDefaults.config.ppnOutAccountId);
  assert.equal(arLine?.debit, 22200000);
  assert.equal(revLine?.credit, 20000000);
  assert.equal(taxLine?.credit, 2200000);
});

// ============================================================================
// T5: Auto-Journal SHI Service Invoice (Intercompany Maklon AR & Revenue)
// ============================================================================
await recordAsync('T5', 'Auto-Journal SHI Service Invoice (shi_maklon_service): Debit 11210015 Piutang Intercompany & isolasi ketat dari Trading', async () => {
  const { tx, store } = createStep7MockTx();
  (store.get(companies) || []).push(
    { id: 1, code: 'SHI', companyRole: 'manufacturer_maklon' },
    { id: 2, code: 'TRD', companyRole: 'trading' }
  );
  const shiDefaults = await ensureCompanyAccountingDefaults(tx as never, 1, 1, 'SHI', 'manufacturer_maklon');
  await ensureCompanyAccountingDefaults(tx as never, 1, 2, 'TRD', 'trading');

  (store.get(invoices) || []).push({
    id: 601,
    userId: 1,
    companyId: 1,
    invoiceNumber: 'SHI/INV/2026/0003',
    invoiceScope: 'shi_maklon_service',
    moveType: 'out_invoice',
    partnerId: 20,
    purchaseOrderId: 88,
    salesOrderId: 101,
    tradingPoRef: 'TRD/PO/2026/0005',
    intercompanyTxId: 77,
    description: 'Tagihan Jasa Maklon Batch #1',
    amount: 5550000,
    taxAmount: 550000,
    amountPaid: 0,
    residualAmount: 5550000,
    state: 'posted',
    dueDate: '2026-04-20',
    postedAt: new Date('2026-04-06T08:00:00Z'),
    journalEntryId: null,
    journalId: null,
  });

  const res = await generateJournalForInvoiceInTx(tx, 1, 601, {
    companyId: 1,
    companyCode: 'SHI',
    companyRole: 'manufacturer_maklon',
    actorUserId: 1,
  });
  assert.ok(res);
  assert.equal(res.entry.companyId, 1);
  assert.equal(res.entry.intercompanyTxId, 77);
  assert.equal(res.entry.totalDebit, 5550000);
  assert.equal(res.entry.totalCredit, 5550000);

  const icArLine = res.items.find((i) => i.accountId === shiDefaults.config.arIntercompanyAccountId);
  const maklonRevLine = res.items.find((i) => i.accountId === shiDefaults.config.maklonRevenueAccountId);
  const ppnOutLine = res.items.find((i) => i.accountId === shiDefaults.config.ppnOutAccountId);
  assert.equal(icArLine?.debit, 5550000, 'Must debit Intercompany Maklon AR 11210015');
  assert.equal(maklonRevLine?.credit, 5000000, 'Must credit Jasa Maklon Revenue 41100010');
  assert.equal(ppnOutLine?.credit, 550000);

  // Verify ZERO rows in Trading GL
  assert.equal((store.get(journalEntries) || []).filter((e) => e.companyId === 2).length, 0);
  assert.equal((store.get(journalItems) || []).filter((i) => i.companyId === 2).length, 0);
});

// ============================================================================
// T6: Payment Journal & Partial -> Full Settlement Mechanics
// ============================================================================
await recordAsync('T6', 'Payment Journal (inbound AR Bank & outbound AP Cash) + validasi pembayaran parsial/lunas', async () => {
  const { tx, store } = createStep7MockTx();
  (store.get(companies) || []).push({ id: 2, code: 'TRD', companyRole: 'trading' });
  const trdDefaults = await ensureCompanyAccountingDefaults(tx as never, 1, 2, 'TRD', 'trading');

  const invRow = {
    id: 701,
    userId: 1,
    companyId: 2,
    invoiceNumber: 'TRD/INV/2026/0010',
    invoiceScope: 'trading_customer_sales',
    moveType: 'out_invoice',
    partnerId: 40,
    amount: 10000000,
    taxAmount: 0,
    amountPaid: 0,
    residualAmount: 10000000,
    state: 'posted',
    dueDate: '2026-04-30',
  };
  const billRow = {
    id: 702,
    userId: 1,
    companyId: 2,
    invoiceNumber: 'TRD/BILL/2026/0010',
    invoiceScope: 'trading_vendor_bill',
    moveType: 'in_bill',
    partnerId: 30,
    amount: 4000000,
    taxAmount: 0,
    amountPaid: 0,
    residualAmount: 4000000,
    state: 'posted',
    dueDate: '2026-04-30',
  };

  const payIn = await createPaymentJournalInTx(
    tx,
    1,
    {
      invoice: invRow as never,
      paymentId: 901,
      paymentNumber: 'TRD/PAY/2026/0001',
      payAmount: 6000000,
      paymentDate: '2026-04-08',
      paymentMethod: 'bank',
    },
    { companyId: 2, companyCode: 'TRD', companyRole: 'trading', actorUserId: 1 }
  );

  assert.equal(payIn.entry.totalDebit, 6000000);
  assert.equal(payIn.entry.totalCredit, 6000000);
  assert.equal(
    payIn.items.find((i) => i.accountId === trdDefaults.config.bankDefaultAccountId)?.debit,
    6000000
  );
  assert.equal(
    payIn.items.find((i) => i.accountId === trdDefaults.config.arAccountId)?.credit,
    6000000
  );

  const payOut = await createPaymentJournalInTx(
    tx,
    1,
    {
      invoice: billRow as never,
      paymentId: 902,
      paymentNumber: 'TRD/PAY/2026/0002',
      payAmount: 4000000,
      paymentDate: '2026-04-09',
      paymentMethod: 'cash',
    },
    { companyId: 2, companyCode: 'TRD', companyRole: 'trading', actorUserId: 1 }
  );

  assert.equal(payOut.entry.totalDebit, 4000000);
  assert.equal(
    payOut.items.find((i) => i.accountId === trdDefaults.config.apAccountId)?.debit,
    4000000
  );
  assert.equal(
    payOut.items.find((i) => i.accountId === trdDefaults.config.cashDefaultAccountId)?.credit,
    4000000
  );

  // Verify registerInvoicePayment & Step 6 / erp wiring handles partial -> paid + anti-overpay
  const regPayBlock = extractBlock(step7Ts, 'export async function registerInvoicePayment');
  assert.match(regPayBlock, /if \(payAmount > residual\)/);
  assert.match(regPayBlock, /const isFullyPaid = nextResidual === 0/);
  assert.match(regPayBlock, /state: isFullyPaid \? 'paid' : 'posted'/);
  assert.match(regPayBlock, /reconciled: true/);
  assert.match(step6Ts, /createPaymentJournalInTx\(/);
  assert.match(erpTs, /registerInvoicePayment\(userId,\s*invoiceId/);
  assert.match(erpTs, /postInvoiceWithJournal\(userId,\s*invoiceId/);
});

// ============================================================================
// T7: Balanced Check, Locked Fiscal Period Rejection & Reversal
// ============================================================================
await recordAsync('T7', 'Validasi jurnal tidak seimbang ditolak, periode fiskal locked ditolak & pembalikan (reversal) membalik Debit/Credit', async () => {
  const { tx, store } = createStep7MockTx();
  (store.get(companies) || []).push({ id: 1, code: 'SHI', companyRole: 'manufacturer_maklon' });
  const shiDefaults = await ensureCompanyAccountingDefaults(tx as never, 1, 1, 'SHI', 'manufacturer_maklon');
  const bankId = shiDefaults.config.bankDefaultAccountId!;
  const cashId = shiDefaults.config.cashDefaultAccountId!;
  const miscJournal = shiDefaults.journals.find((j) => j.code === 'MISC')!;

  // 1) Reject unbalanced journal
  await assert.rejects(
    () =>
      createAndPostJournalEntryInTx(tx, {
        companyId: 1,
        journalId: miscJournal.id,
        entryDate: '2026-04-10',
        ref: 'UNBALANCED',
        lines: [
          { accountId: bankId, label: 'Debit Bank', debit: 1000000, credit: 0 },
          { accountId: cashId, label: 'Credit Kas Salah', debit: 0, credit: 900000 },
        ],
      }),
    /Jurnal tidak seimbang/
  );

  // 2) Reject cross-company COA account
  await assert.rejects(
    () =>
      createAndPostJournalEntryInTx(tx, {
        companyId: 1,
        journalId: miscJournal.id,
        entryDate: '2026-04-10',
        ref: 'CROSS-COA',
        lines: [
          { accountId: bankId, label: 'Debit Bank', debit: 500000, credit: 0 },
          { accountId: 999999, label: 'Foreign COA', debit: 0, credit: 500000 },
        ],
      }),
    /Isolasi GL ditolak/
  );

  // 3) Lock a fiscal period and assert rejection
  const periods = store.get(fiscalPeriods) || [];
  const febPeriod = periods.find((p) => p.companyId === 1 && p.month === 2);
  assert.ok(febPeriod);
  febPeriod.status = 'locked';

  await assert.rejects(
    () => assertOpenFiscalPeriod(tx, 1, String(febPeriod.startDate)),
    /Periode fiskal .* berstatus "locked"/
  );

  // 4) Valid balanced journal succeeds + verify reverseJournalEntry swaps debit/credit
  const yr = new Date().getFullYear();
  const valid = await createAndPostJournalEntryInTx(tx, {
    companyId: 1,
    journalId: miscJournal.id,
    entryDate: `${yr}-01-15`,
    ref: 'PINDAH-KAS',
    lines: [
      { accountId: bankId, label: 'Setor Tunai ke Bank', debit: 2500000, credit: 0 },
      { accountId: cashId, label: 'Keluar Kas Tunai', debit: 0, credit: 2500000 },
    ],
  });
  assert.equal(valid.entry.state, 'posted');
  assert.equal(valid.entry.totalDebit, 2500000);

  const revBlock = extractBlock(step7Ts, 'export async function reverseJournalEntry');
  assert.match(revBlock, /debit:\s*it\.credit/);
  assert.match(revBlock, /credit:\s*it\.debit/);
  assert.match(revBlock, /state:\s*'reversed'/);
});

// ============================================================================
// T8: Real Ledger Reports (Trial Balance, P&L, Balance Sheet, AR/AP Aging, GL)
// ============================================================================
record('T8', 'Laporan keuangan (TB, P&L, Balance Sheet, AR/AP Aging, GL) akurat & terpisah SHI vs Trading', () => {
  const accounts = [
    { id: 1, companyId: 1, userId: 1, code: '11120004', name: 'Bank SHI', accountType: 'Bank dan Tunai', allowReconcile: false, createdAt: new Date() },
    { id: 2, companyId: 1, userId: 1, code: '11210015', name: 'Piutang Intercompany Jasa Maklon', accountType: 'Piutang', allowReconcile: true, createdAt: new Date() },
    { id: 3, companyId: 1, userId: 1, code: '21210010', name: 'PPN Keluaran', accountType: 'Kewajiban Lancar', allowReconcile: false, createdAt: new Date() },
    { id: 4, companyId: 1, userId: 1, code: '41100010', name: 'Penjualan Jasa Maklon Herbal', accountType: 'Pendapatan', allowReconcile: false, createdAt: new Date() },
    { id: 5, companyId: 1, userId: 1, code: '61600010', name: 'Beban Perlengkapan', accountType: 'Beban', allowReconcile: false, createdAt: new Date() },
    // Trading accounts
    { id: 11, companyId: 2, userId: 1, code: '11120004', name: 'Bank Trading', accountType: 'Bank dan Tunai', allowReconcile: false, createdAt: new Date() },
    { id: 12, companyId: 2, userId: 1, code: '11210010', name: 'Piutang Dagang', accountType: 'Piutang', allowReconcile: true, createdAt: new Date() },
    { id: 13, companyId: 2, userId: 1, code: '11300210', name: 'Clearing Pembelian', accountType: 'Aktiva Lancar', allowReconcile: false, createdAt: new Date() },
    { id: 14, companyId: 2, userId: 1, code: '21110010', name: 'Utang Usaha', accountType: 'Utang', allowReconcile: true, createdAt: new Date() },
    { id: 15, companyId: 2, userId: 1, code: '41100020', name: 'Penjualan Produk Jadi Herbal', accountType: 'Pendapatan', allowReconcile: false, createdAt: new Date() },
  ];

  const entries = [
    // SHI: Maklon Invoice 5.550.000 (Rev 5.000.000 + PPN 550.000) & Expense 1.000.000 paid via Bank
    { id: 100, companyId: 1, journalId: 1, entryNumber: 'SHI/JRN/2026/0001', entryDate: '2026-04-05', ref: 'SHI/INV/2026/0001', state: 'posted', sourceDocType: 'invoice', sourceDocId: 1, totalDebit: 5550000, totalCredit: 5550000, reversalOfId: null, intercompanyTxId: 77, fiscalPeriodId: null, notes: null, createdByUserId: 1, postedByUserId: 1, postedAt: new Date(), createdAt: new Date() },
    { id: 101, companyId: 1, journalId: 1, entryNumber: 'SHI/JRN/2026/0002', entryDate: '2026-04-06', ref: 'BIAYA-LAB', state: 'posted', sourceDocType: 'manual_journal', sourceDocId: null, totalDebit: 1000000, totalCredit: 1000000, reversalOfId: null, intercompanyTxId: null, fiscalPeriodId: null, notes: null, createdByUserId: 1, postedByUserId: 1, postedAt: new Date(), createdAt: new Date() },
    // TRD: Sales Invoice 10.000.000 (no tax for clean arithmetic) + Vendor Bill 3.000.000 + Customer Pay 4.000.000
    { id: 200, companyId: 2, journalId: 2, entryNumber: 'TRD/JRN/2026/0001', entryDate: '2026-04-05', ref: 'TRD/INV/2026/0001', state: 'posted', sourceDocType: 'invoice', sourceDocId: 2, totalDebit: 10000000, totalCredit: 10000000, reversalOfId: null, intercompanyTxId: null, fiscalPeriodId: null, notes: null, createdByUserId: 1, postedByUserId: 1, postedAt: new Date(), createdAt: new Date() },
    { id: 201, companyId: 2, journalId: 2, entryNumber: 'TRD/JRN/2026/0002', entryDate: '2026-04-06', ref: 'TRD/BILL/2026/0001', state: 'posted', sourceDocType: 'invoice', sourceDocId: 3, totalDebit: 3000000, totalCredit: 3000000, reversalOfId: null, intercompanyTxId: null, fiscalPeriodId: null, notes: null, createdByUserId: 1, postedByUserId: 1, postedAt: new Date(), createdAt: new Date() },
    { id: 202, companyId: 2, journalId: 2, entryNumber: 'TRD/JRN/2026/0003', entryDate: '2026-04-07', ref: 'TRD/PAY/2026/0001', state: 'posted', sourceDocType: 'payment', sourceDocId: 1, totalDebit: 4000000, totalCredit: 4000000, reversalOfId: null, intercompanyTxId: null, fiscalPeriodId: null, notes: null, createdByUserId: 1, postedByUserId: 1, postedAt: new Date(), createdAt: new Date() },
  ];

  const items = [
    // SHI items
    { id: 1, companyId: 1, journalEntryId: 100, accountId: 2, partnerId: 2, label: 'AR Maklon', debit: 5550000, credit: 0, reconciled: false, entryDate: '2026-04-05', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    { id: 2, companyId: 1, journalEntryId: 100, accountId: 4, partnerId: 2, label: 'Rev Maklon', debit: 0, credit: 5000000, reconciled: false, entryDate: '2026-04-05', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    { id: 3, companyId: 1, journalEntryId: 100, accountId: 3, partnerId: 2, label: 'PPN Out', debit: 0, credit: 550000, reconciled: false, entryDate: '2026-04-05', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    { id: 4, companyId: 1, journalEntryId: 101, accountId: 5, partnerId: null, label: 'Beban Lab', debit: 1000000, credit: 0, reconciled: false, entryDate: '2026-04-06', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    { id: 5, companyId: 1, journalEntryId: 101, accountId: 1, partnerId: null, label: 'Bank Out', debit: 0, credit: 1000000, reconciled: false, entryDate: '2026-04-06', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    // Trading items
    { id: 11, companyId: 2, journalEntryId: 200, accountId: 12, partnerId: 10, label: 'AR Cust', debit: 10000000, credit: 0, reconciled: false, entryDate: '2026-04-05', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    { id: 12, companyId: 2, journalEntryId: 200, accountId: 15, partnerId: 10, label: 'Rev Sales', debit: 0, credit: 10000000, reconciled: false, entryDate: '2026-04-05', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    { id: 13, companyId: 2, journalEntryId: 201, accountId: 13, partnerId: 11, label: 'Clearing', debit: 3000000, credit: 0, reconciled: false, entryDate: '2026-04-06', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    { id: 14, companyId: 2, journalEntryId: 201, accountId: 14, partnerId: 11, label: 'AP Vendor', debit: 0, credit: 3000000, reconciled: false, entryDate: '2026-04-06', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    { id: 15, companyId: 2, journalEntryId: 202, accountId: 11, partnerId: 10, label: 'Bank In', debit: 4000000, credit: 0, reconciled: false, entryDate: '2026-04-07', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
    { id: 16, companyId: 2, journalEntryId: 202, accountId: 12, partnerId: 10, label: 'AR Settle', debit: 0, credit: 4000000, reconciled: false, entryDate: '2026-04-07', currency: 'IDR', reconcileRef: null, createdAt: new Date() },
  ];

  const invData = [
    { id: 1, companyId: 1, invoiceNumber: 'SHI/INV/2026/0001', invoiceScope: 'shi_maklon_service', moveType: 'out_invoice', partnerId: 2, amount: 5550000, taxAmount: 550000, amountPaid: 0, residualAmount: 5550000, state: 'posted', dueDate: '2026-03-15', tradingPoRef: 'TRD/PO/2026/0001' },
    { id: 2, companyId: 2, invoiceNumber: 'TRD/INV/2026/0001', invoiceScope: 'trading_customer_sales', moveType: 'out_invoice', partnerId: 10, amount: 10000000, taxAmount: 0, amountPaid: 4000000, residualAmount: 6000000, state: 'posted', dueDate: '2026-04-20' },
    { id: 3, companyId: 2, invoiceNumber: 'TRD/BILL/2026/0001', invoiceScope: 'trading_vendor_bill', moveType: 'in_bill', partnerId: 11, amount: 3000000, taxAmount: 0, amountPaid: 0, residualAmount: 3000000, state: 'posted', dueDate: '2026-03-01' },
  ];
  const partnerList = [
    { id: 2, name: 'PT Herbal Nusantara Trading' },
    { id: 10, name: 'Apotek Sehat Jaya' },
    { id: 11, name: 'CV Supplier Ekstrak' },
  ];

  // Backend report engine: SHI
  const shiTb = computeAccountingReportFromData(
    { companyId: 1, accounts: accounts.filter((a) => a.companyId === 1), entries, items, invoices: invData, partners: partnerList },
    'trial_balance',
    { dateFrom: '2026-01-01', dateTo: '2026-04-10' }
  ) as { isBalanced: boolean; totals: { endingDebit: number; endingCredit: number } };
  assert.equal(shiTb.isBalanced, true);
  assert.equal(shiTb.totals.endingDebit, shiTb.totals.endingCredit);

  const shiPl = computeAccountingReportFromData(
    { companyId: 1, accounts: accounts.filter((a) => a.companyId === 1), entries, items, invoices: invData, partners: partnerList },
    'profit_loss',
    { dateFrom: '2026-01-01', dateTo: '2026-04-10' }
  ) as { totalRevenue: number; totalOperatingExpense: number; netProfit: number };
  assert.equal(shiPl.totalRevenue, 5000000);
  assert.equal(shiPl.totalOperatingExpense, 1000000);
  assert.equal(shiPl.netProfit, 4000000);

  const shiBs = computeAccountingReportFromData(
    { companyId: 1, accounts: accounts.filter((a) => a.companyId === 1), entries, items, invoices: invData, partners: partnerList },
    'balance_sheet',
    { dateFrom: '2026-01-01', dateTo: '2026-04-10' }
  ) as { totalAssets: number; totalLiabilitiesAndEquity: number; isBalanced: boolean };
  assert.equal(shiBs.isBalanced, true);
  assert.equal(shiBs.totalAssets, 4550000); // 5.550.000 AR - 1.000.000 Bank
  assert.equal(shiBs.totalLiabilitiesAndEquity, 4550000); // 550.000 PPN + 4.000.000 Net Profit

  const shiAr = computeAccountingReportFromData(
    { companyId: 1, accounts: accounts.filter((a) => a.companyId === 1), entries, items, invoices: invData, partners: partnerList },
    'ar_aging',
    { dateTo: '2026-04-10' }
  ) as { rows: Array<{ total: number; documents: Array<{ isIntercompany: boolean }> }>; totals: { days1_30: number; total: number } };
  assert.equal(shiAr.totals.total, 5550000);
  assert.equal(shiAr.totals.days1_30, 5550000);
  assert.equal(shiAr.rows[0].documents[0].isIntercompany, true);

  // Backend report engine: Trading (completely isolated)
  const trdPl = computeAccountingReportFromData(
    { companyId: 2, accounts: accounts.filter((a) => a.companyId === 2), entries, items, invoices: invData, partners: partnerList },
    'profit_loss',
    { dateFrom: '2026-01-01', dateTo: '2026-04-10' }
  ) as { totalRevenue: number; netProfit: number };
  assert.equal(trdPl.totalRevenue, 10000000);
  assert.equal(trdPl.netProfit, 10000000);

  const trdAp = computeAccountingReportFromData(
    { companyId: 2, accounts: accounts.filter((a) => a.companyId === 2), entries, items, invoices: invData, partners: partnerList },
    'ap_aging',
    { dateTo: '2026-04-10' }
  ) as { totals: { days31_60: number; total: number } };
  assert.equal(trdAp.totals.total, 3000000);
  assert.equal(trdAp.totals.days31_60, 3000000);

  const trdGl = computeAccountingReportFromData(
    { companyId: 2, accounts: accounts.filter((a) => a.companyId === 2), entries, items, invoices: invData, partners: partnerList },
    'general_ledger',
    { dateFrom: '2026-01-01', dateTo: '2026-04-10', accountId: 12 }
  ) as { rows: Array<{ debit: number; credit: number }>; totalDebit: number; totalCredit: number };
  assert.equal(trdGl.rows.length, 2);
  assert.equal(trdGl.totalDebit, 10000000);
  assert.equal(trdGl.totalCredit, 4000000);

  // Client-side accountingLedger helpers parity check
  const wsShi = {
    activeCompany: { id: 1, code: 'SHI', shortName: 'PT SHI', companyRole: 'manufacturer_maklon' },
    accounts,
    journalEntries: entries,
    journalItems: items,
    invoices: invData,
    payments: [],
    partners: partnerList,
  } as unknown as ErpWorkspace;

  assert.equal(computeLedgerCashAndLiquidity(wsShi).balance, -1000000);
  assert.equal(computeTaxSummaryFromLedger(wsShi).ppnKeluaran, 550000);
  assert.equal(computeTrialBalanceFromWorkspace(wsShi, '2026-01-01', '2026-04-10').isBalanced, true);
  assert.equal(computeProfitAndLossFromWorkspace(wsShi, '2026-01-01', '2026-04-10').netProfit, 4000000);
  assert.equal(computeBalanceSheetFromWorkspace(wsShi, '2026-04-10').isBalanced, true);
  assert.equal(computeAgingFromWorkspace(wsShi, 'ar_aging', '2026-04-10').totals.total, 5550000);
});

// ============================================================================
// T9: RBAC, Cross-Company Guard, API Routes & Real-Ledger UI Wiring
// ============================================================================
await recordAsync('T9', 'RBAC akuntansi & cross-company guard, 9 endpoint Step 7 & UI OdooAccountingView pakai ledger nyata', async () => {
  setMultiCompanySchemaReady(false);
  const warehouseUser = makeUser({ id: 11, email: 'gudang@shi.local', activeCompanyId: 1 });
  const shiFinanceUser = makeUser({ id: 12, email: 'finance@shi.local', activeCompanyId: 2 });

  const shiWarehouseNoInv = makeCompany({
    id: 1,
    code: 'SHI',
    companyRole: 'manufacturer_maklon',
    allowedModules: ['inventory'],
    allowedActions: { inventory: ['view'] },
  });
  const trdCrossBlocked = makeCompany({
    id: 2,
    code: 'TRD',
    companyRole: 'trading',
    isDefault: false,
    canCrossCompanyFinance: false,
    allowedModules: ['invoicing'],
    allowedActions: { invoicing: ['view', 'post_invoice', 'register_payment', 'manage_coa', 'close_period'] },
  });
  const trdCrossAllowed = makeCompany({
    ...trdCrossBlocked,
    canCrossCompanyFinance: true,
  });

  // 1) Non-finance user denied 403
  const r1 = await runExpressMw(
    [requireCompanyContext(), requirePermission('invoicing', 'register_payment', 0, { requireCrossCompanyFinanceIfHomeShi: true })],
    { dbUser: warehouseUser, activeCompany: shiWarehouseNoInv, activeCompanyId: 1, allowedCompanyIds: [1], allowedCompanies: [shiWarehouseNoInv] }
  );
  assert.equal(r1.status, 403);

  // 2) SHI Finance without cross-company flag denied 403 when operating inside Trading
  const r2 = await runExpressMw(
    [requireCompanyContext(), requirePermission('invoicing', 'manage_coa', 0, { requireCrossCompanyFinanceIfHomeShi: true })],
    {
      dbUser: shiFinanceUser,
      activeCompany: trdCrossBlocked,
      activeCompanyId: 2,
      allowedCompanyIds: [1, 2],
      allowedCompanies: [makeCompany({ id: 1, code: 'SHI' }), trdCrossBlocked],
    }
  );
  assert.equal(r2.status, 403);

  // 3) SHI Finance with cross-company flag allowed
  const r3 = await runExpressMw(
    [requireCompanyContext(), requirePermission('invoicing', 'close_period', 0, { requireCrossCompanyFinanceIfHomeShi: true })],
    {
      dbUser: shiFinanceUser,
      activeCompany: trdCrossAllowed,
      activeCompanyId: 2,
      allowedCompanyIds: [1, 2],
      allowedCompanies: [makeCompany({ id: 1, code: 'SHI' }), trdCrossAllowed],
    }
  );
  assert.equal(r3.nextCalled, true);

  // 4) Express app mounts all Step 7 endpoints
  const app = createApiApp() as unknown as {
    _router?: { stack?: Array<{ route?: { path?: string; methods?: Record<string, boolean> } }> };
    router?: { stack?: Array<{ route?: { path?: string; methods?: Record<string, boolean> } }> };
  };
  const routerStack = app._router?.stack || app.router?.stack || [];
  const routeKeys = new Set(
    routerStack
      .filter((layer) => layer.route?.path)
      .flatMap((layer) =>
        Object.keys(layer.route?.methods || {}).map((m) => `${m.toUpperCase()} ${layer.route!.path}`)
      )
  );
  for (const expectedRoute of [
    'GET /api/accounting/config',
    'PUT /api/accounting/config',
    'PATCH /api/accounting/fiscal-periods/:id',
    'GET /api/accounting/journal-entries',
    'POST /api/accounting/journal-entries',
    'POST /api/accounting/journal-entries/:id/post',
    'POST /api/accounting/journal-entries/:id/reverse',
    'POST /api/accounting/backfill-journals',
    'GET /api/accounting/reports',
    'POST /api/invoices/:id/post',
    'POST /api/invoices/:id/pay',
  ]) {
    assert.ok(routeKeys.has(expectedRoute), `Missing route: ${expectedRoute}`);
  }

  // 5) Check App.tsx MODULE_FIELDS.invoicing & OdooAccountingView real-ledger wiring
  for (const field of ['journals', 'taxConfigurations', 'fiscalPeriods', 'bankAccounts', 'accountingConfig', 'journalEntries', 'journalItems', 'payments']) {
    assert.match(appTsx, new RegExp(`'${field}'`));
  }
  for (const sym of ['trialBalance', 'profitAndLoss', 'balanceSheet', 'arAging', 'apAging', 'companyPayments', 'companyJournalEntries', 'companyFiscalPeriods']) {
    assert.match(accountingViewTsx, new RegExp(sym));
  }
  // Ensure Step 6 & Tahap 1 regression strings remain present
  for (const legacyAnchor of ['tradingReadyForCustomerInvoice', 'shiReadyForServiceInvoice', 'Faktur Penjualan Customer', 'Invoice Jasa Maklon', 'Buat Vendor Bill', 'Tujuan Ship-To']) {
    assert.match(accountingViewTsx, new RegExp(legacyAnchor));
  }
  assert.match(createAppTs, /backfillMissingJournalsForCompany/);
});

async function main() {
  console.log('\n=== STEP 7 VERIFICATION RESULTS (T1 - T9) ===');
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
