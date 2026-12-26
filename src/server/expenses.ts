import express, { type Request, type Response, Router } from 'express';
import { and, asc, desc, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { db, runDbTasks } from '../db/index.ts';
import {
  chartOfAccounts,
  companySequences,
  expenseAttachments,
  expenseCategories,
  expenseMessages,
  expenses,
  journalEntries,
  journalItems,
  partners,
  payments,
  taxConfigurations,
  userCompanies,
  users,
} from '../db/schema.ts';
import { ensureCompanyAccountingDefaults, ensureDefaultChartOfAccounts } from '../db/coa.ts';
import { getNextCompanySequence, writeAuditLog } from '../db/companies.ts';
import {
  assertOpenFiscalPeriod,
  createAndPostJournalEntryInTx,
  reverseJournalEntry,
  type BalancedJournalLineInput,
  type DbOrTx,
  type DbTx,
} from '../db/step7.ts';
import {
  type AuthRequest,
  hasCompanyPermission,
  requireAnyPermission,
  requireAuth,
  requireCompanyContext,
  requirePermission,
  withCompanyContext,
} from '../middleware/auth.ts';
import {
  createExpenseReceiptSignedUrl,
  deleteExpenseReceiptFromSupabase,
  StorageUploadError,
  uploadExpenseReceiptToSupabase,
} from '../lib/supabaseStorage.ts';
import { AppError, appError, sendErrorResponse } from './errors.ts';

export type ComputedExpenseState =
  | 'draft'
  | 'submitted'
  | 'approved'
  | 'posted'
  | 'paid'
  | 'refused';

export type ExpensePaymentMode = 'own_account' | 'company_account';

export interface ExpenseActor {
  userId: number;
  companyId: number;
  companyCode: string;
  companyRole: string;
  isAdmin: boolean;
  canViewOwn: boolean;
  canCreate: boolean;
  canCreateReport: boolean;
  canSubmit: boolean;
  canApproveTeam: boolean;
  canApproveAll: boolean;
  canPost: boolean;
  canPay: boolean;
  canConfigure: boolean;
}

export const EXPENSE_PAYABLE_COA_CODE = '21410030'; // Hutang ke Karyawan
export const DEFAULT_EXPENSE_COA_CODE = '61700010'; // Biaya Perjalanan/Operasional
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function parsePositiveInt(raw: unknown): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function buildActor(req: AuthRequest): ExpenseActor {
  const isAdmin = req.dbUser?.role === 'admin' || req.activeCompany?.role === 'admin';
  const has = (action: string) =>
    isAdmin || hasCompanyPermission(req, { module: 'expenses', action });
  return {
    userId: req.dbUser!.id,
    companyId: req.activeCompanyId!,
    companyCode: req.activeCompany?.code || 'CO',
    companyRole: req.activeCompany?.companyRole || 'trading',
    isAdmin,
    canViewOwn: has('view_own'),
    canCreate: has('create'),
    canCreateReport: has('create_report'),
    canSubmit: has('submit'),
    canApproveTeam: has('approve_team'),
    canApproveAll: has('approve_all'),
    canPost: has('post'),
    canPay: has('pay'),
    canConfigure: has('configure'),
  };
}

/**
 * Pure state derivation rule matching migration 025_expenses.sql.
 * Display state is intentionally NOT stored in the database.
 */
export function computeExpenseState(row: {
  approvalState: string;
  journalEntryId: number | null;
  reversalEntryId: number | null;
  paymentId: number | null;
}): ComputedExpenseState {
  if (row.approvalState === 'refused') return 'refused';
  if (row.paymentId && !row.reversalEntryId) return 'paid';
  if (row.journalEntryId && !row.reversalEntryId) return 'posted';
  if (row.approvalState === 'approved') return 'approved';
  if (row.approvalState === 'submitted') return 'submitted';
  return 'draft';
}

export function parseValidDate(raw: unknown, fallbackToday = false): string {
  const s = typeof raw === 'string' ? raw.trim().slice(0, 10) : '';
  if (!s && fallbackToday) return todayDate();
  if (!DATE_RE.test(s)) {
    throw appError(
      'err.expenses.invalidDate',
      undefined,
      'Format tanggal biaya tidak valid (gunakan YYYY-MM-DD).',
      { status: 400 }
    );
  }
  const dt = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== s) {
    throw appError(
      'err.expenses.invalidDate',
      undefined,
      'Format tanggal biaya tidak valid (gunakan YYYY-MM-DD).',
      { status: 400 }
    );
  }
  return s;
}

/**
 * Computes integer Rupiah amounts for an expense line.
 * When `priceInclude` is true (ONLY for taxes explicitly marked inclusive),
 * treats `quantity * unitAmount` as the final total and computes:
 *   untaxedAmount = round(totalAmount / (1 + rate/100))
 *   taxAmount     = totalAmount - untaxedAmount
 * so `untaxedAmount + taxAmount === totalAmount` always holds.
 */
export function computeLineAmounts(
  quantityRaw: number,
  unitAmountRaw: number,
  taxRatePercent: number,
  priceInclude = false
): { quantityStr: string; unitAmount: number; untaxedAmount: number; taxAmount: number; totalAmount: number } {
  if (!Number.isFinite(quantityRaw) || quantityRaw <= 0) {
    throw appError(
      'err.expenses.invalidQty',
      undefined,
      'Kuantitas biaya harus lebih besar dari 0.',
      { status: 400 }
    );
  }
  const unitAmount = Math.round(Number(unitAmountRaw));
  if (!Number.isFinite(unitAmount) || unitAmount <= 0) {
    throw appError(
      'err.expenses.invalidAmount',
      undefined,
      'Nominal biaya harus berupa bilangan rupiah yang valid (lebih dari 0).',
      { status: 400 }
    );
  }
  const gross = Math.round(quantityRaw * unitAmount);
  const safeTaxRate = Number.isFinite(taxRatePercent) && taxRatePercent > 0 ? taxRatePercent : 0;
  let untaxedAmount: number;
  let taxAmount: number;
  let totalAmount: number;

  if (priceInclude && safeTaxRate > 0) {
    totalAmount = gross;
    untaxedAmount = Math.round(totalAmount / (1 + safeTaxRate / 100));
    taxAmount = totalAmount - untaxedAmount;
  } else {
    untaxedAmount = gross;
    taxAmount = Math.round((untaxedAmount * safeTaxRate) / 100);
    totalAmount = untaxedAmount + taxAmount;
  }

  return {
    quantityStr: quantityRaw.toFixed(3),
    unitAmount,
    untaxedAmount,
    taxAmount,
    totalAmount,
  };
}

export async function assertFiscalPeriodOrAppError(
  txOrDb: DbOrTx,
  companyId: number,
  entryDate: string
): Promise<number | null> {
  try {
    return await assertOpenFiscalPeriod(txOrDb, companyId, entryDate);
  } catch (err) {
    throw appError(
      'err.expenses.fiscalPeriodClosed',
      { date: entryDate },
      `Periode fiskal untuk tanggal ${entryDate} sedang dikunci atau ditutup.`,
      { status: 400, cause: err }
    );
  }
}

export async function getNextExpenseNumber(
  tx: DbTx,
  companyId: number,
  expenseDate: string
): Promise<string> {
  const year = Number(expenseDate.slice(0, 4)) || new Date().getFullYear();
  const [existing] = await tx
    .select({ id: companySequences.id })
    .from(companySequences)
    .where(
      and(
        eq(companySequences.companyId, companyId),
        eq(companySequences.docType, 'EXP'),
        eq(companySequences.fiscalYear, year)
      )
    )
    .limit(1);

  if (!existing) {
    await tx.insert(companySequences).values({
      companyId,
      docType: 'EXP',
      prefix: 'EXP',
      fiscalYear: year,
      nextNumber: 1,
      padding: 4,
    });
  }

  // Advance past any externally imported expense numbers so sequences never collide
  for (let attempt = 0; attempt < 100; attempt++) {
    const candidate = await getNextCompanySequence(tx, companyId, 'EXP', year);
    const [clash] = await tx
      .select({ id: expenses.id })
      .from(expenses)
      .where(and(eq(expenses.companyId, companyId), eq(expenses.expenseNumber, candidate)))
      .limit(1);
    if (!clash) return candidate;
  }
  return getNextCompanySequence(tx, companyId, 'EXP', year);
}

async function logExpenseMessage(
  tx: DbTx,
  input: {
    companyId: number;
    expenseId: number;
    userId: number | null;
    type: 'message' | 'note' | 'activity' | 'tracking' | 'attachment';
    body: string;
    tracking?: Record<string, unknown>;
  }
) {
  await tx.insert(expenseMessages).values({
    companyId: input.companyId,
    expenseId: input.expenseId,
    userId: input.userId,
    type: input.type,
    body: input.body,
    trackingJson: input.tracking ? JSON.stringify(input.tracking) : null,
  });
}

export async function assertActiveCompanyMember(
  tx: DbOrTx,
  companyId: number,
  userId: number,
  errCode: 'err.expenses.employeeNotInCompany' | 'err.expenses.approverNotInCompany'
) {
  const [row] = await tx
    .select({
      userId: userCompanies.userId,
      expenseApproverUserId: userCompanies.expenseApproverUserId,
    })
    .from(userCompanies)
    .where(
      and(
        eq(userCompanies.companyId, companyId),
        eq(userCompanies.userId, userId),
        eq(userCompanies.isActive, true)
      )
    )
    .limit(1);
  if (!row) {
    throw appError(
      errCode,
      undefined,
      errCode === 'err.expenses.approverNotInCompany'
        ? 'Approver tidak terdaftar aktif pada perusahaan ini.'
        : 'Karyawan tidak terdaftar aktif pada perusahaan ini.',
      { status: 400 }
    );
  }
  return row;
}

export async function resolveCategoryAndTax(
  tx: DbOrTx,
  companyId: number,
  categoryId: number,
  explicitTaxId: number | null | undefined
) {
  const [category] = await tx
    .select()
    .from(expenseCategories)
    .where(
      and(eq(expenseCategories.id, categoryId), eq(expenseCategories.companyId, companyId))
    )
    .limit(1);
  if (!category) {
    throw appError(
      'err.expenses.categoryNotFound',
      undefined,
      'Kategori biaya tidak ditemukan pada perusahaan aktif.',
      { status: 404 }
    );
  }

  const effectiveTaxId =
    explicitTaxId === undefined ? category.defaultTaxId : explicitTaxId;
  let taxRow: typeof taxConfigurations.$inferSelect | null = null;
  if (effectiveTaxId !== null && effectiveTaxId !== undefined) {
    const [t] = await tx
      .select()
      .from(taxConfigurations)
      .where(
        and(eq(taxConfigurations.id, effectiveTaxId), eq(taxConfigurations.companyId, companyId))
      )
      .limit(1);
    if (!t) {
      throw appError(
        'err.expenses.categoryTaxInvalid',
        undefined,
        'Konfigurasi pajak tidak valid untuk perusahaan aktif.',
        { status: 400 }
      );
    }
    taxRow = t;
  }

  return { category, taxRow };
}

export async function findDuplicateExpenses(
  txOrDb: DbOrTx,
  companyId: number,
  candidate: {
    id?: number;
    employeeUserId: number;
    expenseDate: string;
    totalAmount: number;
  }
) {
  if (candidate.totalAmount <= 0) return [];
  const conds = [
    eq(expenses.companyId, companyId),
    eq(expenses.employeeUserId, candidate.employeeUserId),
    eq(expenses.expenseDate, candidate.expenseDate),
    eq(expenses.totalAmount, candidate.totalAmount),
    ne(expenses.approvalState, 'refused'),
  ];
  if (candidate.id) {
    conds.push(ne(expenses.id, candidate.id));
  }
  return txOrDb
    .select({
      id: expenses.id,
      expenseNumber: expenses.expenseNumber,
      description: expenses.description,
      expenseDate: expenses.expenseDate,
      totalAmount: expenses.totalAmount,
      approvalState: expenses.approvalState,
    })
    .from(expenses)
    .where(and(...conds))
    .orderBy(desc(expenses.id))
    .limit(10);
}

export async function resolveAssignedApproverId(
  txOrDb: DbOrTx,
  companyId: number,
  employeeUserId: number
): Promise<number | null> {
  const [uc] = await txOrDb
    .select({ expenseApproverUserId: userCompanies.expenseApproverUserId })
    .from(userCompanies)
    .where(
      and(
        eq(userCompanies.companyId, companyId),
        eq(userCompanies.userId, employeeUserId),
        eq(userCompanies.isActive, true)
      )
    )
    .limit(1);
  return uc?.expenseApproverUserId ?? null;
}

export async function ensureExpenseCoaAccounts(
  tx: DbTx,
  actorUserId: number,
  companyId: number,
  companyCode: string,
  companyRole: string
) {
  const defaults = await ensureCompanyAccountingDefaults(
    tx,
    actorUserId,
    companyId,
    companyCode,
    companyRole
  );
  await ensureDefaultChartOfAccounts(actorUserId, companyId, tx);
  const coaRows = await tx
    .select()
    .from(chartOfAccounts)
    .where(eq(chartOfAccounts.companyId, companyId));
  const byCode = new Map(coaRows.map((a) => [a.code, a]));
  return {
    config: defaults.config,
    journals: defaults.journals,
    accounts: coaRows,
    payableToEmployeeAccount: byCode.get(EXPENSE_PAYABLE_COA_CODE) ?? null,
    defaultExpenseAccount: byCode.get(DEFAULT_EXPENSE_COA_CODE) ?? null,
  };
}

export function canActorSeeAllExpenses(actor: ExpenseActor): boolean {
  return actor.isAdmin || actor.canApproveAll || actor.canPost || actor.canPay || actor.canConfigure;
}

export async function getTeamEmployeeIdsForApprover(
  txOrDb: DbOrTx,
  companyId: number,
  approverUserId: number
): Promise<number[]> {
  const rows = await txOrDb
    .select({ userId: userCompanies.userId })
    .from(userCompanies)
    .where(
      and(
        eq(userCompanies.companyId, companyId),
        eq(userCompanies.expenseApproverUserId, approverUserId),
        eq(userCompanies.isActive, true)
      )
    );
  return rows.map((r) => r.userId);
}

function assertRecordReadAccess(
  actor: ExpenseActor,
  row: typeof expenses.$inferSelect,
  teamEmployeeIds: Set<number>
) {
  if (canActorSeeAllExpenses(actor)) return;
  if (row.employeeUserId === actor.userId) return;
  if (
    actor.canApproveTeam &&
    (row.approverUserId === actor.userId || teamEmployeeIds.has(row.employeeUserId))
  ) {
    return;
  }
  throw appError(
    'err.expenses.forbiddenRecord',
    undefined,
    'Anda tidak memiliki akses ke klaim biaya ini.',
    { status: 403 }
  );
}

async function assertTeamOrAllApproverAccess(
  txOrDb: DbOrTx,
  actor: ExpenseActor,
  row: typeof expenses.$inferSelect
) {
  if (actor.isAdmin || actor.canApproveAll) return;
  if (!actor.canApproveTeam) {
    throw appError(
      'err.expenses.notTeamApprover',
      undefined,
      'Anda bukan approver yang ditugaskan untuk klaim biaya karyawan ini.',
      { status: 403 }
    );
  }
  const assignedApproverId =
    row.approverUserId ?? (await resolveAssignedApproverId(txOrDb, actor.companyId, row.employeeUserId));
  if (assignedApproverId !== actor.userId) {
    throw appError(
      'err.expenses.notTeamApprover',
      undefined,
      'Anda bukan approver yang ditugaskan untuk klaim biaya karyawan ini.',
      { status: 403 }
    );
  }
}

export async function createExpenseInTx(
  tx: DbTx,
  actor: ExpenseActor,
  input: {
    description: string;
    categoryId: number;
    employeeUserId?: number;
    expenseDate?: string;
    quantity?: number;
    unitAmount: number;
    taxId?: number | null;
    paymentMode?: ExpensePaymentMode;
    vendorPartnerId?: number | null;
    reference?: string | null;
    notes?: string | null;
  }
) {
  const description = String(input.description || '').trim().slice(0, 240);
  if (!description) {
    throw appError(
      'err.expenses.descriptionRequired',
      undefined,
      'Deskripsi biaya wajib diisi.',
      { status: 400 }
    );
  }

  const paymentMode: ExpensePaymentMode =
    input.paymentMode === undefined ? 'own_account' : input.paymentMode;
  if (paymentMode !== 'own_account' && paymentMode !== 'company_account') {
    throw appError(
      'err.expenses.invalidPaymentMode',
      undefined,
      'Metode pembayaran biaya harus "own_account" atau "company_account".',
      { status: 400 }
    );
  }

  const targetEmployeeId =
    input.employeeUserId && canActorSeeAllExpenses(actor)
      ? input.employeeUserId
      : actor.userId;

  const employeeMembership = await assertActiveCompanyMember(
    tx,
    actor.companyId,
    targetEmployeeId,
    'err.expenses.employeeNotInCompany'
  );

  const expenseDate = parseValidDate(input.expenseDate, true);
  const { category, taxRow } = await resolveCategoryAndTax(
    tx,
    actor.companyId,
    input.categoryId,
    input.taxId
  );

  let vendorPartnerId: number | null = null;
  if (input.vendorPartnerId) {
    const [p] = await tx
      .select({ id: partners.id })
      .from(partners)
      .where(
        and(
          eq(partners.id, input.vendorPartnerId),
          or(eq(partners.companyId, actor.companyId), eq(partners.isShared, true))
        )
      )
      .limit(1);
    vendorPartnerId = p?.id ?? null;
  }

  const qty = input.quantity === undefined ? 1 : Number(input.quantity);
  const amounts = computeLineAmounts(
    qty,
    Number(input.unitAmount),
    taxRow ? Number(taxRow.rate) : 0,
    Boolean(taxRow?.priceInclude)
  );
  const expenseNumber = await getNextExpenseNumber(tx, actor.companyId, expenseDate);

  const [created] = await tx
    .insert(expenses)
    .values({
      companyId: actor.companyId,
      expenseNumber,
      description,
      categoryId: category.id,
      employeeUserId: targetEmployeeId,
      expenseDate,
      quantity: amounts.quantityStr,
      unitAmount: amounts.unitAmount,
      taxId: taxRow?.id ?? null,
      taxAmount: amounts.taxAmount,
      totalAmount: amounts.totalAmount,
      paymentMode,
      vendorPartnerId,
      reference: input.reference ? String(input.reference).trim().slice(0, 120) : null,
      notes: input.notes ? String(input.notes).trim().slice(0, 2000) : null,
      approvalState: 'draft',
      approverUserId: employeeMembership.expenseApproverUserId ?? null,
      createdByUserId: actor.userId,
    })
    .returning();

  await logExpenseMessage(tx, {
    companyId: actor.companyId,
    expenseId: created.id,
    userId: actor.userId,
    type: 'tracking',
    body: created.expenseNumber,
    tracking: { code: 'exp.msg.created', number: created.expenseNumber, field: 'state', from: null, to: 'draft' },
  });

  await writeAuditLog(tx, {
    companyId: actor.companyId,
    userId: actor.userId,
    action: 'create_expense',
    entityType: 'expense',
    entityId: created.id,
    summary: `Membuat klaim biaya ${created.expenseNumber} (${created.totalAmount})`,
  });

  return created;
}

export async function submitExpenseInTx(
  tx: DbTx,
  actor: ExpenseActor,
  expenseId: number
) {
  const [row] = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.companyId, actor.companyId)))
    .for('update');
  if (!row) {
    throw appError('err.expenses.notFound', undefined, 'Data biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
  }
  if (row.employeeUserId !== actor.userId && !canActorSeeAllExpenses(actor)) {
    throw appError('err.expenses.forbiddenRecord', undefined, 'Anda tidak memiliki akses ke klaim biaya ini.', { status: 403 });
  }

  const currentState = computeExpenseState(row);
  if (currentState !== 'draft') {
    throw appError(
      'err.expenses.cannotSubmitState',
      { state: currentState },
      `Biaya berstatus "${currentState}" tidak dapat diajukan.`,
      { status: 400 }
    );
  }

  const assignedApproverId = await resolveAssignedApproverId(
    tx,
    actor.companyId,
    row.employeeUserId
  );
  const now = new Date();
  const shouldAutoApprove =
    !assignedApproverId || assignedApproverId === row.employeeUserId;

  const [updated] = await tx
    .update(expenses)
    .set({
      approvalState: shouldAutoApprove ? 'approved' : 'submitted',
      approverUserId: shouldAutoApprove ? row.employeeUserId : assignedApproverId,
      submittedAt: now,
      approvedAt: shouldAutoApprove ? now : null,
      updatedAt: now,
    })
    .where(eq(expenses.id, row.id))
    .returning();

  await logExpenseMessage(tx, {
    companyId: actor.companyId,
    expenseId: row.id,
    userId: actor.userId,
    type: 'tracking',
    body: shouldAutoApprove ? 'draft -> approved (auto)' : 'draft -> submitted',
    tracking: {
      code: shouldAutoApprove ? 'exp.msg.autoApproved' : 'exp.msg.stateChanged',
      field: 'state',
      from: 'draft',
      to: shouldAutoApprove ? 'approved' : 'submitted',
      autoApproved: shouldAutoApprove,
    },
  });

  return { expense: updated, state: computeExpenseState(updated), autoApproved: shouldAutoApprove };
}

export async function approveExpenseInTx(
  tx: DbTx,
  actor: ExpenseActor,
  expenseId: number,
  options?: { confirmDuplicate?: boolean }
) {
  const [row] = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.companyId, actor.companyId)))
    .for('update');
  if (!row) {
    throw appError('err.expenses.notFound', undefined, 'Data biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
  }

  const currentState = computeExpenseState(row);
  if (currentState !== 'submitted') {
    throw appError(
      'err.expenses.cannotApproveState',
      { state: currentState },
      `Biaya berstatus "${currentState}" tidak dapat disetujui.`,
      { status: 400 }
    );
  }

  if (row.employeeUserId === actor.userId && !actor.isAdmin) {
    throw appError(
      'err.expenses.cannotSelfApprove',
      undefined,
      'Anda tidak dapat menyetujui klaim biaya milik Anda sendiri.',
      { status: 403 }
    );
  }

  await assertTeamOrAllApproverAccess(tx, actor, row);

  const duplicates = await findDuplicateExpenses(tx, actor.companyId, row);
  if (duplicates.length > 0 && options?.confirmDuplicate !== true) {
    throw appError(
      'err.expenses.duplicateWarning',
      { count: duplicates.length },
      `Terdeteksi ${duplicates.length} klaim biaya serupa (karyawan, tanggal, dan nominal sama). Konfirmasi untuk melanjutkan persetujuan.`,
      { status: 409, meta: { duplicateWarning: true, duplicates } }
    );
  }

  const now = new Date();
  const [updated] = await tx
    .update(expenses)
    .set({
      approvalState: 'approved',
      approverUserId: actor.userId,
      approvedAt: now,
      refuseReason: null,
      refusedAt: null,
      updatedAt: now,
    })
    .where(eq(expenses.id, row.id))
    .returning();

  await logExpenseMessage(tx, {
    companyId: actor.companyId,
    expenseId: row.id,
    userId: actor.userId,
    type: 'tracking',
    body:
      duplicates.length > 0
        ? `submitted -> approved (duplicate:${duplicates.length})`
        : 'submitted -> approved',
    tracking: {
      code: duplicates.length > 0 ? 'exp.msg.approvedDuplicate' : 'exp.msg.stateChanged',
      count: duplicates.length,
      field: 'state',
      from: 'submitted',
      to: 'approved',
      confirmedDuplicateCount: duplicates.length,
    },
  });

  await writeAuditLog(tx, {
    companyId: actor.companyId,
    userId: actor.userId,
    action: 'approve_expense',
    entityType: 'expense',
    entityId: row.id,
    summary: `Menyetujui klaim biaya ${row.expenseNumber}`,
  });

  return { expense: updated, state: computeExpenseState(updated), duplicates };
}

export async function refuseExpenseInTx(
  tx: DbTx,
  actor: ExpenseActor,
  expenseId: number,
  reasonRaw: string
) {
  const reason = String(reasonRaw || '').trim().slice(0, 1000);
  if (!reason) {
    throw appError(
      'err.expenses.refuseReasonRequired',
      undefined,
      'Alasan penolakan wajib diisi.',
      { status: 400 }
    );
  }

  const [row] = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.companyId, actor.companyId)))
    .for('update');
  if (!row) {
    throw appError('err.expenses.notFound', undefined, 'Data biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
  }

  const currentState = computeExpenseState(row);
  if (currentState !== 'submitted' && currentState !== 'approved') {
    throw appError(
      'err.expenses.cannotRefuseState',
      { state: currentState },
      `Biaya berstatus "${currentState}" tidak dapat ditolak.`,
      { status: 400 }
    );
  }

  await assertTeamOrAllApproverAccess(tx, actor, row);

  const now = new Date();
  const [updated] = await tx
    .update(expenses)
    .set({
      approvalState: 'refused',
      approverUserId: actor.userId,
      refuseReason: reason,
      refusedAt: now,
      updatedAt: now,
    })
    .where(eq(expenses.id, row.id))
    .returning();

  await logExpenseMessage(tx, {
    companyId: actor.companyId,
    expenseId: row.id,
    userId: actor.userId,
    type: 'tracking',
    body: `${currentState} -> refused`,
    tracking: { code: 'exp.msg.refused', field: 'state', from: currentState, to: 'refused', reason },
  });

  await writeAuditLog(tx, {
    companyId: actor.companyId,
    userId: actor.userId,
    action: 'refuse_expense',
    entityType: 'expense',
    entityId: row.id,
    summary: `Menolak klaim biaya ${row.expenseNumber}: ${reason}`,
  });

  return { expense: updated, state: computeExpenseState(updated) };
}

export async function resetExpenseInTx(
  tx: DbTx,
  actor: ExpenseActor,
  expenseId: number,
  options?: { entryDate?: string; reason?: string }
) {
  const [row] = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.companyId, actor.companyId)))
    .for('update');
  if (!row) {
    throw appError('err.expenses.notFound', undefined, 'Data biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
  }

  const currentState = computeExpenseState(row);
  if (currentState === 'draft') {
    throw appError(
      'err.expenses.cannotResetState',
      { state: currentState },
      `Biaya berstatus "${currentState}" tidak dapat direset ke Draft.`,
      { status: 400 }
    );
  }

  const isFinancialReset = currentState === 'posted' || currentState === 'paid';
  if (isFinancialReset) {
    if (!actor.isAdmin && !actor.canPost && !actor.canPay) {
      throw appError(
        'err.expenses.forbiddenRecord',
        undefined,
        'Anda tidak memiliki akses untuk mereset biaya yang sudah diposting/dibayar.',
        { status: 403 }
      );
    }
  } else if (row.employeeUserId !== actor.userId && !canActorSeeAllExpenses(actor) && !actor.canApproveTeam) {
    throw appError('err.expenses.forbiddenRecord', undefined, 'Anda tidak memiliki akses ke klaim biaya ini.', { status: 403 });
  }

  const revDate = parseValidDate(options?.entryDate, true);
  const revReason =
    options?.reason?.trim() || `Reset klaim biaya ${row.expenseNumber} ke Draft`;

  const step7Ctx = {
    companyId: actor.companyId,
    companyCode: actor.companyCode,
    companyRole: actor.companyRole,
    actorUserId: actor.userId,
  };

  let primaryReversalEntryId: number | null = row.reversalEntryId ?? null;
  const reversedEntryIds: number[] = [];

  if (isFinancialReset) {
    await assertFiscalPeriodOrAppError(tx, actor.companyId, revDate);

    // Reverse payment journal if distinct from expense posting journal
    if (row.paymentId) {
      const [payRow] = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.id, row.paymentId), eq(payments.companyId, actor.companyId)))
        .limit(1);

      if (payRow && payRow.state !== 'reversed') {
        if (payRow.journalEntryId && payRow.journalEntryId !== row.journalEntryId) {
          const [payJe] = await tx
            .select({ id: journalEntries.id, state: journalEntries.state })
            .from(journalEntries)
            .where(and(eq(journalEntries.id, payRow.journalEntryId), eq(journalEntries.companyId, actor.companyId)))
            .limit(1);
          if (payJe && payJe.state === 'posted') {
            const revPay = await reverseJournalEntry(
              actor.userId,
              payJe.id,
              { entryDate: revDate, reason: revReason },
              step7Ctx
            );
            primaryReversalEntryId = revPay.reversalEntry.id;
            reversedEntryIds.push(revPay.reversalEntry.id);
          }
        }
        await tx
          .update(payments)
          .set({ state: 'reversed', reversedAt: new Date() })
          .where(eq(payments.id, payRow.id));
      }
    }

    // Reverse posting journal entry (also resets any sibling expenses sharing the grouped journal)
    if (row.journalEntryId && !row.reversalEntryId) {
      const [expJe] = await tx
        .select({ id: journalEntries.id, state: journalEntries.state })
        .from(journalEntries)
        .where(and(eq(journalEntries.id, row.journalEntryId), eq(journalEntries.companyId, actor.companyId)))
        .limit(1);
      if (expJe && expJe.state === 'posted') {
        const revExp = await reverseJournalEntry(
          actor.userId,
          expJe.id,
          { entryDate: revDate, reason: revReason },
          step7Ctx
        );
        primaryReversalEntryId = revExp.reversalEntry.id;
        reversedEntryIds.push(revExp.reversalEntry.id);

        // Find sibling expenses sharing the same grouped journal entry
        const siblings = await tx
          .select({ id: expenses.id, expenseNumber: expenses.expenseNumber })
          .from(expenses)
          .where(
            and(
              eq(expenses.companyId, actor.companyId),
              eq(expenses.journalEntryId, expJe.id),
              ne(expenses.id, row.id),
              isNull(expenses.reversalEntryId)
            )
          );
        if (siblings.length > 0) {
          const siblingIds = siblings.map((s) => s.id);
          await tx
            .update(expenses)
            .set({
              approvalState: 'draft',
              reversalEntryId: revExp.reversalEntry.id,
              submittedAt: null,
              approvedAt: null,
              refusedAt: null,
              refuseReason: null,
              updatedAt: new Date(),
            })
            .where(inArray(expenses.id, siblingIds));
          for (const sib of siblings) {
            await logExpenseMessage(tx, {
              companyId: actor.companyId,
              expenseId: sib.id,
              userId: actor.userId,
              type: 'tracking',
              body: `${currentState} -> draft (${row.expenseNumber})`,
              tracking: {
                code: 'exp.msg.resetSibling',
                ref: row.expenseNumber,
                field: 'state',
                from: currentState,
                to: 'draft',
                reversalEntryId: revExp.reversalEntry.id,
              },
            });
          }
        }
      }
    }
  }

  const [updated] = await tx
    .update(expenses)
    .set({
      approvalState: 'draft',
      refuseReason: null,
      submittedAt: null,
      approvedAt: null,
      refusedAt: null,
      reversalEntryId: isFinancialReset ? primaryReversalEntryId : row.reversalEntryId,
      updatedAt: new Date(),
    })
    .where(eq(expenses.id, row.id))
    .returning();

  await logExpenseMessage(tx, {
    companyId: actor.companyId,
    expenseId: row.id,
    userId: actor.userId,
    type: 'tracking',
    body:
      reversedEntryIds.length > 0
        ? `${currentState} -> draft (reversed)`
        : `${currentState} -> draft`,
    tracking: {
      code: reversedEntryIds.length > 0 ? 'exp.msg.resetReversed' : 'exp.msg.stateChanged',
      field: 'state',
      from: currentState,
      to: 'draft',
      reversalEntryIds: reversedEntryIds,
    },
  });

  return {
    expense: updated,
    state: computeExpenseState(updated),
    reversalEntryId: primaryReversalEntryId,
    reversalEntryIds: reversedEntryIds,
  };
}

export async function postExpensesBulkInTx(
  tx: DbTx,
  actor: ExpenseActor,
  input: {
    expenseIds: number[];
    entryDate?: string;
    paymentMethod?: 'bank' | 'cash' | 'transfer' | 'giro';
    journalId?: number | null;
  }
) {
  const uniqueIds = Array.from(
    new Set(input.expenseIds.filter((n) => Number.isInteger(n) && n > 0))
  );
  if (uniqueIds.length === 0) {
    throw appError('err.expenses.noExpensesSelected', undefined, 'Pilih minimal satu klaim biaya.', { status: 400 });
  }

  const entryDate = parseValidDate(input.entryDate, true);
  await assertFiscalPeriodOrAppError(tx, actor.companyId, entryDate);

  const rows = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.companyId, actor.companyId), inArray(expenses.id, uniqueIds)))
    .orderBy(asc(expenses.id))
    .for('update');

  if (rows.length !== uniqueIds.length) {
    throw appError('err.expenses.notFound', undefined, 'Data biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
  }

  for (const row of rows) {
    const st = computeExpenseState(row);
    if (st !== 'approved') {
      throw appError(
        'err.expenses.cannotPostState',
        { number: row.expenseNumber, state: st },
        `Biaya ${row.expenseNumber} berstatus "${st}" dan belum siap diposting (harus Disetujui).`,
        { status: 400 }
      );
    }
  }

  const { config, journals: companyJournals, payableToEmployeeAccount, defaultExpenseAccount } =
    await ensureExpenseCoaAccounts(tx, actor.userId, actor.companyId, actor.companyCode, actor.companyRole);

  if (!payableToEmployeeAccount) {
    throw appError(
      'err.expenses.missingCoaAccount',
      { code: EXPENSE_PAYABLE_COA_CODE },
      `Akun COA "${EXPENSE_PAYABLE_COA_CODE}" belum tersedia pada perusahaan aktif.`,
      { status: 400 }
    );
  }

  const categoryIds = Array.from(new Set(rows.map((r) => r.categoryId)));
  const catRows = await tx
    .select()
    .from(expenseCategories)
    .where(and(eq(expenseCategories.companyId, actor.companyId), inArray(expenseCategories.id, categoryIds)));
  const catMap = new Map(catRows.map((c) => [c.id, c]));

  const taxIds = Array.from(new Set(rows.map((r) => r.taxId).filter((id): id is number => id !== null)));
  const taxRows =
    taxIds.length > 0
      ? await tx
          .select()
          .from(taxConfigurations)
          .where(and(eq(taxConfigurations.companyId, actor.companyId), inArray(taxConfigurations.id, taxIds)))
      : [];
  const taxMap = new Map(taxRows.map((t) => [t.id, t]));

  const empIds = Array.from(new Set(rows.map((r) => r.employeeUserId)));
  const empRows = await tx
    .select({ id: users.id, displayName: users.displayName, email: users.email })
    .from(users)
    .where(inArray(users.id, empIds));
  const empMap = new Map(empRows.map((u) => [u.id, u.displayName || u.email]));

  const generalJournal =
    companyJournals.find((j) => j.code === 'PUR' || j.journalType === 'purchase') ||
    companyJournals.find((j) => j.code === 'MISC' || j.journalType === 'general') ||
    companyJournals[0];

  const payMethod = input.paymentMethod || 'bank';
  const liquidityJournal =
    (input.journalId ? companyJournals.find((j) => j.id === input.journalId) : undefined) ||
    (payMethod === 'cash'
      ? companyJournals.find((j) => j.code === 'CSH1' || j.journalType === 'cash')
      : companyJournals.find((j) => j.code === 'BNK1' || j.journalType === 'bank')) ||
    companyJournals.find((j) => j.journalType === 'bank' || j.journalType === 'cash') ||
    companyJournals[0];

  const liquidityCoaId =
    liquidityJournal?.defaultAccountId ||
    (liquidityJournal?.journalType === 'cash' || payMethod === 'cash'
      ? config.cashDefaultAccountId
      : config.bankDefaultAccountId);

  const ownRows = rows.filter((r) => r.paymentMode === 'own_account');
  const companyRows = rows.filter((r) => r.paymentMode === 'company_account');

  const createdEntries: Array<{ id: number; entryNumber: string; totalDebit: number; totalCredit: number; employeeUserId: number; expenseIds: number[] }> = [];
  const createdPayments: Array<{ id: number; paymentNumber: string; amount: number; expenseId: number }> = [];
  const updatedExpenses: Array<{ expense: typeof expenses.$inferSelect; state: ComputedExpenseState }> = [];

  // 1) own_account: group by employeeUserId -> 1 journal entry per employee
  const byEmployee = new Map<number, typeof ownRows>();
  for (const r of ownRows) {
    const list = byEmployee.get(r.employeeUserId) ?? [];
    list.push(r);
    byEmployee.set(r.employeeUserId, list);
  }

  for (const [employeeUserId, empExpenses] of byEmployee.entries()) {
    const empName = empMap.get(employeeUserId) || `User #${employeeUserId}`;
    const lines: BalancedJournalLineInput[] = [];
    let totalForEmployee = 0;

    for (const exp of empExpenses) {
      const cat = catMap.get(exp.categoryId);
      const expenseAccountId = cat?.expenseAccountId ?? defaultExpenseAccount?.id;
      if (!expenseAccountId) {
        throw appError(
          'err.expenses.missingCoaAccount',
          { code: DEFAULT_EXPENSE_COA_CODE },
          `Akun COA "${DEFAULT_EXPENSE_COA_CODE}" belum tersedia pada perusahaan aktif.`,
          { status: 400 }
        );
      }
      const total = Math.round(Number(exp.totalAmount || 0));
      const tax = Math.max(0, Math.min(total, Math.round(Number(exp.taxAmount || 0))));
      const untaxed = total - tax;
      totalForEmployee += total;

      if (untaxed > 0) {
        lines.push({
          accountId: expenseAccountId,
          partnerId: exp.vendorPartnerId ?? null,
          label: `${exp.expenseNumber} — ${exp.description}`,
          debit: untaxed,
          credit: 0,
        });
      }
      if (tax > 0) {
        const taxCfg = exp.taxId ? taxMap.get(exp.taxId) : null;
        const ppnInId = taxCfg?.taxAccountId ?? config.ppnInAccountId;
        if (!ppnInId) {
          throw appError(
            'err.expenses.missingCoaAccount',
            { code: '11210030' },
            'Akun COA "11210030" belum tersedia pada perusahaan aktif.',
            { status: 400 }
          );
        }
        lines.push({
          accountId: ppnInId,
          partnerId: exp.vendorPartnerId ?? null,
          label: `PPN Masukan — ${exp.expenseNumber}`,
          debit: tax,
          credit: 0,
        });
      }
    }

    lines.push({
      accountId: payableToEmployeeAccount.id,
      partnerId: null,
      label: `Hutang ke Karyawan (${empName}) — ${empExpenses.map((e) => e.expenseNumber).join(', ')}`,
      debit: 0,
      credit: totalForEmployee,
    });

    const jeRes = await createAndPostJournalEntryInTx(tx, {
      companyId: actor.companyId,
      journalId: generalJournal?.id ?? null,
      entryDate,
      ref: empExpenses.map((e) => e.expenseNumber).join(', ').slice(0, 120),
      sourceDocType: 'expense',
      sourceDocId: empExpenses[0].id,
      notes: `Posting klaim biaya karyawan ${empName} (${empExpenses.length} item)`,
      actorUserId: actor.userId,
      autoPost: true,
      lines,
    });

    createdEntries.push({
      id: jeRes.entry.id,
      entryNumber: jeRes.entry.entryNumber,
      totalDebit: jeRes.entry.totalDebit,
      totalCredit: jeRes.entry.totalCredit,
      employeeUserId,
      expenseIds: empExpenses.map((e) => e.id),
    });

    for (const exp of empExpenses) {
      const [upd] = await tx
        .update(expenses)
        .set({
          journalEntryId: jeRes.entry.id,
          reversalEntryId: null,
          updatedAt: new Date(),
        })
        .where(eq(expenses.id, exp.id))
        .returning();
      updatedExpenses.push({ expense: upd, state: computeExpenseState(upd) });

      await logExpenseMessage(tx, {
        companyId: actor.companyId,
        expenseId: exp.id,
        userId: actor.userId,
        type: 'tracking',
        body: `approved -> posted (${jeRes.entry.entryNumber})`,
        tracking: {
          code: 'exp.msg.stateChanged',
          ref: jeRes.entry.entryNumber,
          field: 'state',
          from: 'approved',
          to: 'posted',
          journalEntryId: jeRes.entry.id,
        },
      });
    }
  }

  // 2) company_account: direct outbound payment + journal -> immediately 'paid'
  for (const exp of companyRows) {
    if (!liquidityCoaId) {
      throw appError(
        'err.expenses.missingCoaAccount',
        { code: payMethod === 'cash' ? '11110001' : '11120004' },
        `Akun COA kas/bank belum tersedia pada perusahaan aktif.`,
        { status: 400 }
      );
    }

    const cat = catMap.get(exp.categoryId);
    const expenseAccountId = cat?.expenseAccountId ?? defaultExpenseAccount?.id;
    if (!expenseAccountId) {
      throw appError(
        'err.expenses.missingCoaAccount',
        { code: DEFAULT_EXPENSE_COA_CODE },
        `Akun COA "${DEFAULT_EXPENSE_COA_CODE}" belum tersedia pada perusahaan aktif.`,
        { status: 400 }
      );
    }

    const total = Math.round(Number(exp.totalAmount || 0));
    const tax = Math.max(0, Math.min(total, Math.round(Number(exp.taxAmount || 0))));
    const untaxed = total - tax;
    const payYear = Number(entryDate.slice(0, 4)) || new Date().getFullYear();
    const paymentNumber = await getNextCompanySequence(tx, actor.companyId, 'PAY', payYear);

    const [createdPay] = await tx
      .insert(payments)
      .values({
        companyId: actor.companyId,
        paymentNumber,
        paymentType: 'outbound',
        paymentMethod: payMethod,
        partnerId: exp.vendorPartnerId ?? null,
        journalId: liquidityJournal?.id ?? null,
        coaAccountId: liquidityCoaId,
        invoiceId: null,
        amount: total,
        paymentDate: entryDate,
        reference: exp.expenseNumber,
        notes: `Pembayaran langsung biaya perusahaan ${exp.expenseNumber}`,
        state: 'posted',
        createdByUserId: actor.userId,
      })
      .returning();

    const lines: BalancedJournalLineInput[] = [];
    if (untaxed > 0) {
      lines.push({
        accountId: expenseAccountId,
        partnerId: exp.vendorPartnerId ?? null,
        label: `${exp.expenseNumber} — ${exp.description}`,
        debit: untaxed,
        credit: 0,
      });
    }
    if (tax > 0) {
      const taxCfg = exp.taxId ? taxMap.get(exp.taxId) : null;
      const ppnInId = taxCfg?.taxAccountId ?? config.ppnInAccountId;
      if (!ppnInId) {
        throw appError(
          'err.expenses.missingCoaAccount',
          { code: '11210030' },
          'Akun COA "11210030" belum tersedia pada perusahaan aktif.',
          { status: 400 }
        );
      }
      lines.push({
        accountId: ppnInId,
        partnerId: exp.vendorPartnerId ?? null,
        label: `PPN Masukan — ${exp.expenseNumber}`,
        debit: tax,
        credit: 0,
      });
    }
    lines.push({
      accountId: liquidityCoaId,
      partnerId: exp.vendorPartnerId ?? null,
      label: `Pembayaran Langsung ${paymentNumber} (${exp.expenseNumber})`,
      debit: 0,
      credit: total,
    });

    const jeRes = await createAndPostJournalEntryInTx(tx, {
      companyId: actor.companyId,
      journalId: liquidityJournal?.id ?? null,
      entryDate,
      ref: `${paymentNumber} · ${exp.expenseNumber}`,
      sourceDocType: 'expense_payment',
      sourceDocId: exp.id,
      notes: `Pembayaran langsung biaya perusahaan ${exp.expenseNumber}`,
      actorUserId: actor.userId,
      autoPost: true,
      lines,
    });

    await tx
      .update(payments)
      .set({ journalEntryId: jeRes.entry.id })
      .where(eq(payments.id, createdPay.id));

    const [upd] = await tx
      .update(expenses)
      .set({
        journalEntryId: jeRes.entry.id,
        reversalEntryId: null,
        paymentId: createdPay.id,
        updatedAt: new Date(),
      })
      .where(eq(expenses.id, exp.id))
      .returning();

    createdEntries.push({
      id: jeRes.entry.id,
      entryNumber: jeRes.entry.entryNumber,
      totalDebit: jeRes.entry.totalDebit,
      totalCredit: jeRes.entry.totalCredit,
      employeeUserId: exp.employeeUserId,
      expenseIds: [exp.id],
    });
    createdPayments.push({
      id: createdPay.id,
      paymentNumber: createdPay.paymentNumber,
      amount: createdPay.amount,
      expenseId: exp.id,
    });
    updatedExpenses.push({ expense: upd, state: computeExpenseState(upd) });

    await logExpenseMessage(tx, {
      companyId: actor.companyId,
      expenseId: exp.id,
      userId: actor.userId,
      type: 'tracking',
      body: `approved -> paid (${paymentNumber} / ${jeRes.entry.entryNumber})`,
      tracking: {
        code: 'exp.msg.paidDirect',
        paymentNumber,
        journalNumber: jeRes.entry.entryNumber,
        field: 'state',
        from: 'approved',
        to: 'paid',
        paymentId: createdPay.id,
        journalEntryId: jeRes.entry.id,
      },
    });
  }

  await writeAuditLog(tx, {
    companyId: actor.companyId,
    userId: actor.userId,
    action: 'post_expenses_bulk',
    entityType: 'expense',
    entityId: rows[0].id,
    summary: `Posting ${rows.length} klaim biaya (${createdEntries.length} jurnal, ${createdPayments.length} pembayaran langsung)`,
  });

  return {
    expenses: updatedExpenses,
    journalEntries: createdEntries,
    payments: createdPayments,
  };
}

export async function payExpensesInTx(
  tx: DbTx,
  actor: ExpenseActor,
  input: {
    expenseIds: number[];
    paymentDate?: string;
    paymentMethod?: 'bank' | 'cash' | 'transfer' | 'giro';
    journalId?: number | null;
    reference?: string | null;
    notes?: string | null;
  }
) {
  const uniqueIds = Array.from(
    new Set(input.expenseIds.filter((n) => Number.isInteger(n) && n > 0))
  );
  if (uniqueIds.length === 0) {
    throw appError('err.expenses.noExpensesSelected', undefined, 'Pilih minimal satu klaim biaya.', { status: 400 });
  }

  const paymentDate = parseValidDate(input.paymentDate, true);
  await assertFiscalPeriodOrAppError(tx, actor.companyId, paymentDate);

  const rows = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.companyId, actor.companyId), inArray(expenses.id, uniqueIds)))
    .orderBy(asc(expenses.id))
    .for('update');

  if (rows.length !== uniqueIds.length) {
    throw appError('err.expenses.notFound', undefined, 'Data biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
  }

  for (const row of rows) {
    const st = computeExpenseState(row);
    if (row.paymentMode === 'company_account') {
      throw appError(
        'err.expenses.companyAccountPaidDirect',
        { number: row.expenseNumber },
        `Biaya ${row.expenseNumber} menggunakan rekening perusahaan dan sudah lunas saat posting.`,
        { status: 400 }
      );
    }
    if (st !== 'posted') {
      throw appError(
        'err.expenses.cannotPayState',
        { number: row.expenseNumber, state: st },
        `Biaya ${row.expenseNumber} berstatus "${st}". Hanya biaya Diposting yang dapat dibayar.`,
        { status: 400 }
      );
    }
  }

  const { config, journals: companyJournals, payableToEmployeeAccount } =
    await ensureExpenseCoaAccounts(tx, actor.userId, actor.companyId, actor.companyCode, actor.companyRole);

  if (!payableToEmployeeAccount) {
    throw appError(
      'err.expenses.missingCoaAccount',
      { code: EXPENSE_PAYABLE_COA_CODE },
      `Akun COA "${EXPENSE_PAYABLE_COA_CODE}" belum tersedia pada perusahaan aktif.`,
      { status: 400 }
    );
  }

  const payMethod = input.paymentMethod || 'bank';
  const liquidityJournal =
    (input.journalId ? companyJournals.find((j) => j.id === input.journalId) : undefined) ||
    (payMethod === 'cash'
      ? companyJournals.find((j) => j.code === 'CSH1' || j.journalType === 'cash')
      : companyJournals.find((j) => j.code === 'BNK1' || j.journalType === 'bank')) ||
    companyJournals.find((j) => j.journalType === 'bank' || j.journalType === 'cash') ||
    companyJournals[0];

  const liquidityCoaId =
    liquidityJournal?.defaultAccountId ||
    (liquidityJournal?.journalType === 'cash' || payMethod === 'cash'
      ? config.cashDefaultAccountId
      : config.bankDefaultAccountId);

  if (!liquidityCoaId) {
    throw appError(
      'err.expenses.missingCoaAccount',
      { code: payMethod === 'cash' ? '11110001' : '11120004' },
      'Akun COA kas/bank belum tersedia pada perusahaan aktif.',
      { status: 400 }
    );
  }

  const empIds = Array.from(new Set(rows.map((r) => r.employeeUserId)));
  const empRows = await tx
    .select({ id: users.id, displayName: users.displayName, email: users.email })
    .from(users)
    .where(inArray(users.id, empIds));
  const empMap = new Map(empRows.map((u) => [u.id, u.displayName || u.email]));

  const byEmployee = new Map<number, typeof rows>();
  for (const r of rows) {
    const list = byEmployee.get(r.employeeUserId) ?? [];
    list.push(r);
    byEmployee.set(r.employeeUserId, list);
  }

  const payYear = Number(paymentDate.slice(0, 4)) || new Date().getFullYear();
  const createdPayments: Array<{ id: number; paymentNumber: string; amount: number; journalEntryId: number; expenseIds: number[] }> = [];
  const createdEntries: Array<{ id: number; entryNumber: string; totalDebit: number; totalCredit: number }> = [];
  const updatedExpenses: Array<{ expense: typeof expenses.$inferSelect; state: ComputedExpenseState }> = [];

  for (const [employeeUserId, empExpenses] of byEmployee.entries()) {
    const empName = empMap.get(employeeUserId) || `User #${employeeUserId}`;
    const totalPay = empExpenses.reduce((sum, e) => sum + Math.round(Number(e.totalAmount || 0)), 0);
    if (totalPay <= 0) {
      throw appError('err.expenses.paymentAmountInvalid', undefined, 'Nominal pembayaran biaya tidak valid.', { status: 400 });
    }

    const paymentNumber = await getNextCompanySequence(tx, actor.companyId, 'PAY', payYear);
    const refText =
      input.reference?.trim() || empExpenses.map((e) => e.expenseNumber).join(', ').slice(0, 120);

    const [createdPay] = await tx
      .insert(payments)
      .values({
        companyId: actor.companyId,
        paymentNumber,
        paymentType: 'outbound',
        paymentMethod: payMethod,
        partnerId: null,
        journalId: liquidityJournal?.id ?? null,
        coaAccountId: liquidityCoaId,
        invoiceId: null,
        amount: totalPay,
        paymentDate,
        reference: refText,
        notes: input.notes?.trim() || `Reimbursement biaya karyawan ${empName}`,
        state: 'posted',
        createdByUserId: actor.userId,
      })
      .returning();

    const jeRes = await createAndPostJournalEntryInTx(tx, {
      companyId: actor.companyId,
      journalId: liquidityJournal?.id ?? null,
      entryDate: paymentDate,
      ref: `${paymentNumber} · ${refText}`,
      sourceDocType: 'expense_payment',
      sourceDocId: createdPay.id,
      notes: `Reimbursement biaya karyawan ${empName} (${empExpenses.length} item)`,
      actorUserId: actor.userId,
      autoPost: true,
      lines: [
        {
          accountId: payableToEmployeeAccount.id,
          partnerId: null,
          label: `Pelunasan Hutang ke Karyawan (${empName}) — ${paymentNumber}`,
          debit: totalPay,
          credit: 0,
        },
        {
          accountId: liquidityCoaId,
          partnerId: null,
          label: `Pengeluaran Reimbursement ${paymentNumber} (${empName})`,
          debit: 0,
          credit: totalPay,
        },
      ],
    });

    await tx
      .update(payments)
      .set({ journalEntryId: jeRes.entry.id })
      .where(eq(payments.id, createdPay.id));

    createdEntries.push({
      id: jeRes.entry.id,
      entryNumber: jeRes.entry.entryNumber,
      totalDebit: jeRes.entry.totalDebit,
      totalCredit: jeRes.entry.totalCredit,
    });
    createdPayments.push({
      id: createdPay.id,
      paymentNumber: createdPay.paymentNumber,
      amount: createdPay.amount,
      journalEntryId: jeRes.entry.id,
      expenseIds: empExpenses.map((e) => e.id),
    });

    for (const exp of empExpenses) {
      const [upd] = await tx
        .update(expenses)
        .set({
          paymentId: createdPay.id,
          updatedAt: new Date(),
        })
        .where(eq(expenses.id, exp.id))
        .returning();
      updatedExpenses.push({ expense: upd, state: computeExpenseState(upd) });

      await logExpenseMessage(tx, {
        companyId: actor.companyId,
        expenseId: exp.id,
        userId: actor.userId,
        type: 'tracking',
        body: `posted -> paid (${paymentNumber} / ${jeRes.entry.entryNumber})`,
        tracking: {
          code: 'exp.msg.paid',
          paymentNumber,
          journalNumber: jeRes.entry.entryNumber,
          field: 'state',
          from: 'posted',
          to: 'paid',
          paymentId: createdPay.id,
          journalEntryId: jeRes.entry.id,
        },
      });
    }
  }

  await writeAuditLog(tx, {
    companyId: actor.companyId,
    userId: actor.userId,
    action: 'pay_expenses',
    entityType: 'expense',
    entityId: rows[0].id,
    summary: `Pembayaran reimbursement ${rows.length} klaim biaya (${createdPayments.length} pembayaran)`,
  });

  return {
    expenses: updatedExpenses,
    payments: createdPayments,
    journalEntries: createdEntries,
  };
}

export async function splitExpenseInTx(
  tx: DbTx,
  actor: ExpenseActor,
  expenseId: number,
  lines: Array<{
    description: string;
    totalAmount?: number;
    unitAmount?: number;
    quantity?: number;
    categoryId?: number;
    expenseDate?: string;
    taxId?: number | null;
  }>
) {
  if (!Array.isArray(lines) || lines.length < 2) {
    throw appError(
      'err.expenses.splitMinLines',
      undefined,
      'Pemisahan biaya memerlukan minimal 2 baris.',
      { status: 400 }
    );
  }

  const [orig] = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.companyId, actor.companyId)))
    .for('update');
  if (!orig) {
    throw appError('err.expenses.notFound', undefined, 'Data biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
  }
  if (orig.employeeUserId !== actor.userId && !canActorSeeAllExpenses(actor) && !actor.canApproveTeam) {
    throw appError('err.expenses.forbiddenRecord', undefined, 'Anda tidak memiliki akses ke klaim biaya ini.', { status: 403 });
  }

  const currentState = computeExpenseState(orig);
  if (currentState !== 'draft' && currentState !== 'submitted') {
    throw appError(
      'err.expenses.splitOnlyEditableState',
      undefined,
      'Hanya biaya berstatus Draft atau Diajukan yang dapat dipisah.',
      { status: 400 }
    );
  }

  const prepared: Array<{
    description: string;
    categoryId: number;
    expenseDate: string;
    quantityStr: string;
    unitAmount: number;
    taxId: number | null;
    taxAmount: number;
    totalAmount: number;
  }> = [];

  for (const line of lines) {
    const desc = String(line.description || '').trim().slice(0, 240);
    if (!desc) {
      throw appError(
        'err.expenses.splitLineInvalid',
        undefined,
        'Setiap baris pemisahan biaya wajib memiliki deskripsi dan nominal lebih dari 0.',
        { status: 400 }
      );
    }
    const catId = parsePositiveInt(line.categoryId) ?? orig.categoryId;
    const taxIdParam = line.taxId === undefined ? orig.taxId : line.taxId;
    const { category, taxRow } = await resolveCategoryAndTax(tx, actor.companyId, catId, taxIdParam);
    const expDate = line.expenseDate ? parseValidDate(line.expenseDate) : orig.expenseDate;
    const taxRate = taxRow ? Number(taxRow.rate) : 0;

    let qtyNum = line.quantity !== undefined ? Number(line.quantity) : 1;
    let unitNum: number;
    let taxAmt: number;
    let totalAmt: number;

    if (line.totalAmount !== undefined) {
      totalAmt = Math.round(Number(line.totalAmount));
      if (!Number.isFinite(totalAmt) || totalAmt <= 0) {
        throw appError(
          'err.expenses.splitLineInvalid',
          undefined,
          'Setiap baris pemisahan biaya wajib memiliki deskripsi dan nominal lebih dari 0.',
          { status: 400 }
        );
      }
      const untaxed = taxRate > 0 ? Math.round(totalAmt / (1 + taxRate / 100)) : totalAmt;
      taxAmt = totalAmt - untaxed;
      qtyNum = 1;
      unitNum = untaxed;
    } else {
      const computed = computeLineAmounts(qtyNum, Number(line.unitAmount), taxRate);
      unitNum = computed.unitAmount;
      taxAmt = computed.taxAmount;
      totalAmt = computed.totalAmount;
    }

    prepared.push({
      description: desc,
      categoryId: category.id,
      expenseDate: expDate,
      quantityStr: qtyNum.toFixed(3),
      unitAmount: unitNum,
      taxId: taxRow?.id ?? null,
      taxAmount: taxAmt,
      totalAmount: totalAmt,
    });
  }

  const splitSum = prepared.reduce((s, p) => s + p.totalAmount, 0);
  if (splitSum !== orig.totalAmount) {
    throw appError(
      'err.expenses.splitTotalMismatch',
      { sum: splitSum, original: orig.totalAmount },
      `Total hasil pemisahan (${splitSum}) harus sama dengan total biaya awal (${orig.totalAmount}).`,
      { status: 400 }
    );
  }

  const [firstLine, ...restLines] = prepared;
  const [updatedOrig] = await tx
    .update(expenses)
    .set({
      description: firstLine.description,
      categoryId: firstLine.categoryId,
      expenseDate: firstLine.expenseDate,
      quantity: firstLine.quantityStr,
      unitAmount: firstLine.unitAmount,
      taxId: firstLine.taxId,
      taxAmount: firstLine.taxAmount,
      totalAmount: firstLine.totalAmount,
      updatedAt: new Date(),
    })
    .where(eq(expenses.id, orig.id))
    .returning();

  const createdChildren: Array<typeof expenses.$inferSelect> = [];
  for (const child of restLines) {
    const childNumber = await getNextExpenseNumber(tx, actor.companyId, child.expenseDate);
    const [inserted] = await tx
      .insert(expenses)
      .values({
        companyId: actor.companyId,
        expenseNumber: childNumber,
        description: child.description,
        categoryId: child.categoryId,
        employeeUserId: orig.employeeUserId,
        expenseDate: child.expenseDate,
        quantity: child.quantityStr,
        unitAmount: child.unitAmount,
        taxId: child.taxId,
        taxAmount: child.taxAmount,
        totalAmount: child.totalAmount,
        paymentMode: orig.paymentMode,
        vendorPartnerId: orig.vendorPartnerId,
        reference: orig.reference,
        notes: orig.notes,
        approvalState: orig.approvalState,
        approverUserId: orig.approverUserId,
        submittedAt: orig.submittedAt,
        splitFromExpenseId: orig.id,
        createdByUserId: actor.userId,
      })
      .returning();
    createdChildren.push(inserted);
    await logExpenseMessage(tx, {
      companyId: actor.companyId,
      expenseId: inserted.id,
      userId: actor.userId,
      type: 'tracking',
      body: `split_from ${orig.expenseNumber}`,
      tracking: {
        code: 'exp.msg.splitChild',
        ref: orig.expenseNumber,
        field: 'split_from',
        parentExpenseId: orig.id,
      },
    });
  }

  await logExpenseMessage(tx, {
    companyId: actor.companyId,
    expenseId: orig.id,
    userId: actor.userId,
    type: 'tracking',
    body: `split:${prepared.length} (${createdChildren.map((c) => c.expenseNumber).join(', ')})`,
    tracking: {
      code: 'exp.msg.splitParent',
      count: prepared.length,
      refs: createdChildren.map((c) => c.expenseNumber).join(', '),
      field: 'split',
      childExpenseIds: createdChildren.map((c) => c.id),
    },
  });

  return {
    original: updatedOrig,
    children: createdChildren,
  };
}

function toSafeAttachmentDto(att: typeof expenseAttachments.$inferSelect) {
  return {
    id: att.id,
    companyId: att.companyId,
    expenseId: att.expenseId,
    fileName: att.fileName,
    mimeType: att.mimeType,
    fileSize: att.fileSize,
    storageBucket: att.storageBucket,
    storagePath: att.storagePath,
    uploadedByUserId: att.uploadedByUserId,
    createdAt: att.createdAt,
  };
}

/**
 * Resolves a short-lived signed URL (default 5 min) for a private expense receipt attachment.
 * Enforces company scoping, record access (owner / assigned or team approver / post / pay / configure / admin),
 * and path confinement under `expenses/{companyId}/{expenseId}/`.
 */
export async function getExpenseAttachmentSignedUrlInTx(
  txOrDb: DbOrTx,
  actor: ExpenseActor,
  expenseId: number,
  attachmentId: number,
  expiresInSeconds = 300,
  signedUrlGenerator: (
    bucket: string,
    objectPath: string,
    expiresIn: number
  ) => Promise<{ signedUrl: string; expiresIn: number }> = createExpenseReceiptSignedUrl
): Promise<{
  url: string;
  expiresIn: number;
  fileName: string;
  mimeType: string;
  fileSize: number;
}> {
  const [row] = await txOrDb
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.companyId, actor.companyId)))
    .limit(1);
  if (!row) {
    throw appError(
      'err.expenses.notFound',
      undefined,
      'Data biaya tidak ditemukan pada perusahaan aktif.',
      { status: 404 }
    );
  }

  const teamIds = actor.canApproveTeam
    ? new Set(await getTeamEmployeeIdsForApprover(txOrDb, actor.companyId, actor.userId))
    : new Set<number>();
  assertRecordReadAccess(actor, row, teamIds);

  const [att] = await txOrDb
    .select()
    .from(expenseAttachments)
    .where(
      and(
        eq(expenseAttachments.id, attachmentId),
        eq(expenseAttachments.expenseId, expenseId),
        eq(expenseAttachments.companyId, actor.companyId)
      )
    )
    .limit(1);
  if (!att) {
    throw appError(
      'err.expenses.attachmentNotFound',
      undefined,
      'Lampiran struk tidak ditemukan.',
      { status: 404 }
    );
  }

  const expectedPrefix = `expenses/${actor.companyId}/${expenseId}/`;
  if (!att.storagePath || !att.storagePath.startsWith(expectedPrefix) || att.storagePath.includes('..')) {
    throw appError(
      'err.expenses.forbiddenRecord',
      undefined,
      'Anda tidak memiliki akses ke lampiran struk ini.',
      { status: 403 }
    );
  }

  const { signedUrl, expiresIn } = await signedUrlGenerator(
    att.storageBucket,
    att.storagePath,
    expiresInSeconds
  );

  return {
    url: signedUrl,
    expiresIn,
    fileName: att.fileName,
    mimeType: att.mimeType,
    fileSize: att.fileSize,
  };
}

export function handleExpenseError(
  res: Response,
  error: unknown,
  fallbackCode:
    | 'err.expenses.fetchFailed'
    | 'err.expenses.saveFailed'
    | 'err.expenses.postFailed'
    | 'err.expenses.payFailed'
    | 'err.expenses.attachmentUploadFailed'
    | 'err.expenses.signedUrlFailed',
  fallbackMsg: string
) {
  if (error instanceof AppError) {
    return sendErrorResponse(res, error, error.status ?? 400, fallbackMsg);
  }
  if (error instanceof StorageUploadError) {
    const codeMap: Record<string, string> = {
      STORAGE_NOT_CONFIGURED: 'err.expenses.storageNotConfigured',
      BUCKET_NOT_FOUND: 'err.expenses.bucketNotFound',
      BUCKET_NOT_PRIVATE: 'err.expenses.bucketNotPrivate',
      SIGNED_URL_FAILED: 'err.expenses.signedUrlFailed',
      UNSUPPORTED_RECEIPT_TYPE: 'err.expenses.unsupportedAttachmentType',
      FILE_TOO_LARGE: 'err.expenses.attachmentTooLarge',
      EMPTY_FILE: 'err.expenses.attachmentEmpty',
    };
    const mappedCode = codeMap[error.code] ?? fallbackCode;
    return res.status(error.status).json({
      code: mappedCode,
      error: error.message,
    });
  }
  return sendErrorResponse(res, error, 500, fallbackMsg, fallbackCode);
}

export const ANY_EXPENSE_READ = requireAnyPermission([
  { module: 'expenses', action: 'view_own' },
  { module: 'expenses', action: 'create_report' },
  { module: 'expenses', action: 'approve_team' },
  { module: 'expenses', action: 'approve_all' },
  { module: 'expenses', action: 'post' },
  { module: 'expenses', action: 'pay' },
  { module: 'expenses', action: 'configure' },
]);

export function createExpensesRouter(): Router {
  const router = Router();
  router.use(requireAuth, requireCompanyContext());

  // --------------------------------------------------------------------------
  // SUMMARY (counts, totals, pending approval badge, category breakdown)
  // --------------------------------------------------------------------------
  router.get(
    '/summary',
    ANY_EXPENSE_READ,
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const rows = await db
          .select()
          .from(expenses)
          .where(eq(expenses.companyId, actor.companyId));

        const teamIds = actor.canApproveTeam
          ? new Set(await getTeamEmployeeIdsForApprover(db, actor.companyId, actor.userId))
          : new Set<number>();

        const visible = canActorSeeAllExpenses(actor)
          ? rows
          : rows.filter(
              (r) =>
                r.employeeUserId === actor.userId ||
                (actor.canApproveTeam &&
                  (r.approverUserId === actor.userId || teamIds.has(r.employeeUserId)))
            );

        const byState: Record<ComputedExpenseState, { count: number; totalAmount: number }> = {
          draft: { count: 0, totalAmount: 0 },
          submitted: { count: 0, totalAmount: 0 },
          approved: { count: 0, totalAmount: 0 },
          posted: { count: 0, totalAmount: 0 },
          paid: { count: 0, totalAmount: 0 },
          refused: { count: 0, totalAmount: 0 },
        };

        let pendingMyApprovalCount = 0;
        let myTotalAmount = 0;
        const categoryTotals = new Map<number, { count: number; totalAmount: number }>();

        for (const r of visible) {
          const st = computeExpenseState(r);
          byState[st].count += 1;
          byState[st].totalAmount += r.totalAmount;
          if (r.employeeUserId === actor.userId) {
            myTotalAmount += r.totalAmount;
          }
          if (st === 'submitted') {
            const isAssigned =
              actor.isAdmin ||
              actor.canApproveAll ||
              (actor.canApproveTeam &&
                (r.approverUserId === actor.userId || teamIds.has(r.employeeUserId)));
            if (isAssigned && (actor.isAdmin || r.employeeUserId !== actor.userId)) {
              pendingMyApprovalCount += 1;
            }
          }
          const catEntry = categoryTotals.get(r.categoryId) ?? { count: 0, totalAmount: 0 };
          catEntry.count += 1;
          catEntry.totalAmount += r.totalAmount;
          categoryTotals.set(r.categoryId, catEntry);
        }

        const catRows = await db
          .select({ id: expenseCategories.id, name: expenseCategories.name })
          .from(expenseCategories)
          .where(eq(expenseCategories.companyId, actor.companyId));
        const catNameMap = new Map(catRows.map((c) => [c.id, c.name]));

        return res.json({
          byState,
          pendingApprovalCount: pendingMyApprovalCount,
          toPostCount: byState.approved.count,
          toPayCount: byState.posted.count,
          myTotalAmount,
          totalCount: visible.length,
          byCategory: Array.from(categoryTotals.entries()).map(([categoryId, stats]) => ({
            categoryId,
            categoryName: catNameMap.get(categoryId) || `#${categoryId}`,
            ...stats,
          })),
        });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.fetchFailed', 'Gagal memuat ringkasan biaya.');
      }
    })
  );

  // --------------------------------------------------------------------------
  // CATEGORIES CRUD
  // --------------------------------------------------------------------------
  router.get(
    '/categories',
    ANY_EXPENSE_READ,
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const includeInactive = req.query.includeInactive === 'true';
        const conds = [eq(expenseCategories.companyId, actor.companyId)];
        if (!includeInactive) conds.push(eq(expenseCategories.isActive, true));

        const [cats, accounts, taxes] = await runDbTasks([
          () =>
            db
              .select()
              .from(expenseCategories)
              .where(and(...conds))
              .orderBy(asc(expenseCategories.name)),
          () =>
            db
              .select({ id: chartOfAccounts.id, code: chartOfAccounts.code, name: chartOfAccounts.name, accountType: chartOfAccounts.accountType })
              .from(chartOfAccounts)
              .where(eq(chartOfAccounts.companyId, actor.companyId)),
          () =>
            db
              .select({ id: taxConfigurations.id, code: taxConfigurations.code, name: taxConfigurations.name, rate: taxConfigurations.rate })
              .from(taxConfigurations)
              .where(eq(taxConfigurations.companyId, actor.companyId)),
        ]);

        const coaMap = new Map(accounts.map((a) => [a.id, a]));
        const taxMap = new Map(taxes.map((t) => [t.id, t]));

        return res.json({
          categories: cats.map((c) => ({
            ...c,
            expenseAccount: coaMap.get(c.expenseAccountId) ?? null,
            defaultTax: c.defaultTaxId ? taxMap.get(c.defaultTaxId) ?? null : null,
          })),
        });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.fetchFailed', 'Gagal memuat kategori biaya.');
      }
    })
  );

  router.post(
    '/categories',
    requirePermission('expenses', 'configure'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const name = String(req.body?.name || '').trim().slice(0, 120);
        if (!name) {
          throw appError('err.expenses.categoryNameRequired', undefined, 'Nama kategori biaya wajib diisi.', { status: 400 });
        }

        const expenseAccountId = parsePositiveInt(req.body?.expenseAccountId);
        if (!expenseAccountId) {
          throw appError('err.expenses.categoryAccountInvalid', undefined, 'Akun COA beban tidak valid untuk perusahaan aktif.', { status: 400 });
        }
        const [acct] = await db
          .select({ id: chartOfAccounts.id })
          .from(chartOfAccounts)
          .where(and(eq(chartOfAccounts.id, expenseAccountId), eq(chartOfAccounts.companyId, actor.companyId)))
          .limit(1);
        if (!acct) {
          throw appError('err.expenses.categoryAccountInvalid', undefined, 'Akun COA beban tidak valid untuk perusahaan aktif.', { status: 400 });
        }

        let defaultTaxId: number | null = null;
        if (req.body?.defaultTaxId !== null && req.body?.defaultTaxId !== undefined && req.body?.defaultTaxId !== '') {
          defaultTaxId = parsePositiveInt(req.body.defaultTaxId);
          if (!defaultTaxId) {
            throw appError('err.expenses.categoryTaxInvalid', undefined, 'Konfigurasi pajak tidak valid untuk perusahaan aktif.', { status: 400 });
          }
          const [tax] = await db
            .select({ id: taxConfigurations.id })
            .from(taxConfigurations)
            .where(and(eq(taxConfigurations.id, defaultTaxId), eq(taxConfigurations.companyId, actor.companyId)))
            .limit(1);
          if (!tax) {
            throw appError('err.expenses.categoryTaxInvalid', undefined, 'Konfigurasi pajak tidak valid untuk perusahaan aktif.', { status: 400 });
          }
        }

        const [dup] = await db
          .select({ id: expenseCategories.id })
          .from(expenseCategories)
          .where(
            and(
              eq(expenseCategories.companyId, actor.companyId),
              sql`LOWER(${expenseCategories.name}) = ${name.toLowerCase()}`
            )
          )
          .limit(1);
        if (dup) {
          throw appError('err.expenses.categoryDuplicate', undefined, 'Nama kategori biaya sudah terdaftar pada perusahaan ini.', { status: 409 });
        }

        const [created] = await db
          .insert(expenseCategories)
          .values({
            companyId: actor.companyId,
            name,
            expenseAccountId,
            defaultTaxId,
            isActive: req.body?.isActive !== false,
          })
          .returning();

        return res.status(201).json({ category: created });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal membuat kategori biaya.');
      }
    })
  );

  router.patch(
    '/categories/:categoryId',
    requirePermission('expenses', 'configure'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const categoryId = parsePositiveInt(req.params.categoryId);
        if (!categoryId) {
          throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });
        }
        const [existing] = await db
          .select()
          .from(expenseCategories)
          .where(and(eq(expenseCategories.id, categoryId), eq(expenseCategories.companyId, actor.companyId)))
          .limit(1);
        if (!existing) {
          throw appError('err.expenses.categoryNotFound', undefined, 'Kategori biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
        }

        const patch: Partial<typeof expenseCategories.$inferInsert> = {};
        if (req.body?.name !== undefined) {
          const cleanName = String(req.body.name || '').trim().slice(0, 120);
          if (!cleanName) {
            throw appError('err.expenses.categoryNameRequired', undefined, 'Nama kategori biaya wajib diisi.', { status: 400 });
          }
          const [dup] = await db
            .select({ id: expenseCategories.id })
            .from(expenseCategories)
            .where(
              and(
                eq(expenseCategories.companyId, actor.companyId),
                sql`LOWER(${expenseCategories.name}) = ${cleanName.toLowerCase()}`,
                ne(expenseCategories.id, categoryId)
              )
            )
            .limit(1);
          if (dup) {
            throw appError('err.expenses.categoryDuplicate', undefined, 'Nama kategori biaya sudah terdaftar pada perusahaan ini.', { status: 409 });
          }
          patch.name = cleanName;
        }

        if (req.body?.expenseAccountId !== undefined) {
          const acctId = parsePositiveInt(req.body.expenseAccountId);
          if (!acctId) {
            throw appError('err.expenses.categoryAccountInvalid', undefined, 'Akun COA beban tidak valid untuk perusahaan aktif.', { status: 400 });
          }
          const [acct] = await db
            .select({ id: chartOfAccounts.id })
            .from(chartOfAccounts)
            .where(and(eq(chartOfAccounts.id, acctId), eq(chartOfAccounts.companyId, actor.companyId)))
            .limit(1);
          if (!acct) {
            throw appError('err.expenses.categoryAccountInvalid', undefined, 'Akun COA beban tidak valid untuk perusahaan aktif.', { status: 400 });
          }
          patch.expenseAccountId = acctId;
        }

        if (req.body?.defaultTaxId !== undefined) {
          if (req.body.defaultTaxId === null || req.body.defaultTaxId === '') {
            patch.defaultTaxId = null;
          } else {
            const taxId = parsePositiveInt(req.body.defaultTaxId);
            if (!taxId) {
              throw appError('err.expenses.categoryTaxInvalid', undefined, 'Konfigurasi pajak tidak valid untuk perusahaan aktif.', { status: 400 });
            }
            const [tax] = await db
              .select({ id: taxConfigurations.id })
              .from(taxConfigurations)
              .where(and(eq(taxConfigurations.id, taxId), eq(taxConfigurations.companyId, actor.companyId)))
              .limit(1);
            if (!tax) {
              throw appError('err.expenses.categoryTaxInvalid', undefined, 'Konfigurasi pajak tidak valid untuk perusahaan aktif.', { status: 400 });
            }
            patch.defaultTaxId = taxId;
          }
        }

        if (req.body?.isActive !== undefined) {
          patch.isActive = Boolean(req.body.isActive);
        }

        const [updated] = await db
          .update(expenseCategories)
          .set(patch)
          .where(and(eq(expenseCategories.id, categoryId), eq(expenseCategories.companyId, actor.companyId)))
          .returning();

        return res.json({ category: updated });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal memperbarui kategori biaya.');
      }
    })
  );

  router.delete(
    '/categories/:categoryId',
    requirePermission('expenses', 'configure'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const categoryId = parsePositiveInt(req.params.categoryId);
        if (!categoryId) {
          throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });
        }
        const [existing] = await db
          .select({ id: expenseCategories.id })
          .from(expenseCategories)
          .where(and(eq(expenseCategories.id, categoryId), eq(expenseCategories.companyId, actor.companyId)))
          .limit(1);
        if (!existing) {
          throw appError('err.expenses.categoryNotFound', undefined, 'Kategori biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
        }
        const [inUse] = await db
          .select({ id: expenses.id })
          .from(expenses)
          .where(and(eq(expenses.companyId, actor.companyId), eq(expenses.categoryId, categoryId)))
          .limit(1);
        if (inUse) {
          throw appError('err.expenses.categoryInUse', undefined, 'Kategori biaya tidak dapat dihapus karena sudah dipakai pada klaim biaya.', { status: 409 });
        }
        await db
          .delete(expenseCategories)
          .where(and(eq(expenseCategories.id, categoryId), eq(expenseCategories.companyId, actor.companyId)));

        return res.json({ ok: true, deletedId: categoryId });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal menghapus kategori biaya.');
      }
    })
  );

  // --------------------------------------------------------------------------
  // APPROVERS CONFIG (per user_companies)
  // --------------------------------------------------------------------------
  router.get(
    '/approvers',
    requirePermission('expenses', 'configure'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const rows = await db
          .select({
            userCompanyId: userCompanies.id,
            userId: userCompanies.userId,
            role: userCompanies.role,
            department: userCompanies.department,
            approvalLevel: userCompanies.approvalLevel,
            expenseApproverUserId: userCompanies.expenseApproverUserId,
            displayName: users.displayName,
            email: users.email,
          })
          .from(userCompanies)
          .innerJoin(users, eq(userCompanies.userId, users.id))
          .where(and(eq(userCompanies.companyId, actor.companyId), eq(userCompanies.isActive, true)))
          .orderBy(asc(users.displayName), asc(users.email));

        const nameMap = new Map(rows.map((r) => [r.userId, r.displayName || r.email]));
        return res.json({
          members: rows.map((r) => ({
            ...r,
            displayName: r.displayName || r.email,
            expenseApproverName: r.expenseApproverUserId
              ? nameMap.get(r.expenseApproverUserId) ?? null
              : null,
          })),
        });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.fetchFailed', 'Gagal memuat konfigurasi approver.');
      }
    })
  );

  router.patch(
    '/approvers/:userId',
    requirePermission('expenses', 'configure'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const targetUserId = parsePositiveInt(req.params.userId);
        if (!targetUserId) {
          throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });
        }
        await assertActiveCompanyMember(
          db,
          actor.companyId,
          targetUserId,
          'err.expenses.employeeNotInCompany'
        );

        let approverId: number | null = null;
        if (
          req.body?.expenseApproverUserId !== null &&
          req.body?.expenseApproverUserId !== undefined &&
          req.body?.expenseApproverUserId !== ''
        ) {
          approverId = parsePositiveInt(req.body.expenseApproverUserId);
          if (!approverId) {
            throw appError('err.expenses.approverNotInCompany', undefined, 'Approver tidak terdaftar aktif pada perusahaan ini.', { status: 400 });
          }
          await assertActiveCompanyMember(
            db,
            actor.companyId,
            approverId,
            'err.expenses.approverNotInCompany'
          );
        }

        const [updated] = await db
          .update(userCompanies)
          .set({ expenseApproverUserId: approverId })
          .where(
            and(
              eq(userCompanies.companyId, actor.companyId),
              eq(userCompanies.userId, targetUserId)
            )
          )
          .returning();

        await writeAuditLog(db, {
          companyId: actor.companyId,
          userId: actor.userId,
          action: 'update_expense_approver',
          entityType: 'user_company',
          entityId: updated.id,
          summary: `Mengatur approver biaya user #${targetUserId} menjadi ${approverId ? `user #${approverId}` : 'auto-approve (kosong)'}`,
        });

        return res.json({
          userId: targetUserId,
          expenseApproverUserId: updated.expenseApproverUserId,
        });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal menyimpan pengaturan approver.');
      }
    })
  );

  // --------------------------------------------------------------------------
  // BULK POST & PAY (must come before /:id)
  // --------------------------------------------------------------------------
  router.post(
    '/post',
    requirePermission('expenses', 'post'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const expenseIds = Array.isArray(req.body?.expenseIds)
          ? req.body.expenseIds.map((x: unknown) => Number(x))
          : [];
        const result = await db.transaction((tx) =>
          postExpensesBulkInTx(tx, actor, {
            expenseIds,
            entryDate: req.body?.entryDate,
            paymentMethod: req.body?.paymentMethod,
            journalId: parsePositiveInt(req.body?.journalId),
          })
        );
        return res.json(result);
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.postFailed', 'Gagal memposting jurnal biaya.');
      }
    })
  );

  router.post(
    '/pay',
    requirePermission('expenses', 'pay'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const expenseIds = Array.isArray(req.body?.expenseIds)
          ? req.body.expenseIds.map((x: unknown) => Number(x))
          : [];
        const result = await db.transaction((tx) =>
          payExpensesInTx(tx, actor, {
            expenseIds,
            paymentDate: req.body?.paymentDate,
            paymentMethod: req.body?.paymentMethod,
            journalId: parsePositiveInt(req.body?.journalId),
            reference: req.body?.reference,
            notes: req.body?.notes,
          })
        );
        return res.json(result);
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.payFailed', 'Gagal memproses pembayaran biaya.');
      }
    })
  );

  // --------------------------------------------------------------------------
  // LIST & CREATE
  // --------------------------------------------------------------------------
  router.get(
    '/',
    ANY_EXPENSE_READ,
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const scope = String(req.query.scope || 'all');
        const stateFilter = String(req.query.state || '').trim();
        const categoryId = parsePositiveInt(req.query.categoryId);
        const employeeUserId = parsePositiveInt(req.query.employeeUserId);
        const paymentMode = String(req.query.paymentMode || '').trim();
        const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim().slice(0, 10) : '';
        const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim().slice(0, 10) : '';
        const search = String(req.query.search || '').trim().toLowerCase();
        const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 200));
        const offset = Math.max(0, Number(req.query.offset) || 0);

        const conds = [eq(expenses.companyId, actor.companyId)];
        if (categoryId) conds.push(eq(expenses.categoryId, categoryId));
        if (employeeUserId) conds.push(eq(expenses.employeeUserId, employeeUserId));
        if (paymentMode === 'own_account' || paymentMode === 'company_account') {
          conds.push(eq(expenses.paymentMode, paymentMode));
        }

        const [rawRows, catRows, userRows, attachCounts] = await runDbTasks([
          () =>
            db
              .select()
              .from(expenses)
              .where(and(...conds))
              .orderBy(desc(expenses.expenseDate), desc(expenses.id)),
          () =>
            db
              .select({ id: expenseCategories.id, name: expenseCategories.name, expenseAccountId: expenseCategories.expenseAccountId })
              .from(expenseCategories)
              .where(eq(expenseCategories.companyId, actor.companyId)),
          () =>
            db
              .select({ id: users.id, displayName: users.displayName, email: users.email })
              .from(users)
              .innerJoin(userCompanies, eq(userCompanies.userId, users.id))
              .where(eq(userCompanies.companyId, actor.companyId)),
          () =>
            db
              .select({ expenseId: expenseAttachments.expenseId, cnt: sql<number>`COUNT(*)::int` })
              .from(expenseAttachments)
              .where(eq(expenseAttachments.companyId, actor.companyId))
              .groupBy(expenseAttachments.expenseId),
        ]);

        const teamIds = actor.canApproveTeam
          ? new Set(await getTeamEmployeeIdsForApprover(db, actor.companyId, actor.userId))
          : new Set<number>();

        const catMap = new Map(catRows.map((c) => [c.id, c]));
        const userMap = new Map(userRows.map((u) => [u.id, u.displayName || u.email]));
        const attachMap = new Map(attachCounts.map((a) => [a.expenseId, a.cnt]));

        let enriched = rawRows
          .filter((r) => {
            if (canActorSeeAllExpenses(actor)) return true;
            if (r.employeeUserId === actor.userId) return true;
            if (
              actor.canApproveTeam &&
              (r.approverUserId === actor.userId || teamIds.has(r.employeeUserId))
            ) {
              return true;
            }
            return false;
          })
          .map((r) => ({
            ...r,
            state: computeExpenseState(r),
            categoryName: catMap.get(r.categoryId)?.name ?? null,
            employeeName: userMap.get(r.employeeUserId) ?? `User #${r.employeeUserId}`,
            approverName: r.approverUserId ? userMap.get(r.approverUserId) ?? null : null,
            attachmentCount: attachMap.get(r.id) ?? 0,
          }));

        if (scope === 'my') {
          enriched = enriched.filter((r) => r.employeeUserId === actor.userId);
        } else if (scope === 'to_approve') {
          enriched = enriched.filter((r) => r.state === 'submitted');
        } else if (scope === 'to_post') {
          enriched = enriched.filter((r) => r.state === 'approved');
        }

        if (stateFilter) {
          enriched = enriched.filter((r) => r.state === stateFilter);
        }
        if (dateFrom && DATE_RE.test(dateFrom)) {
          enriched = enriched.filter((r) => r.expenseDate >= dateFrom);
        }
        if (dateTo && DATE_RE.test(dateTo)) {
          enriched = enriched.filter((r) => r.expenseDate <= dateTo);
        }
        if (search) {
          enriched = enriched.filter(
            (r) =>
              r.expenseNumber.toLowerCase().includes(search) ||
              r.description.toLowerCase().includes(search) ||
              (r.categoryName || '').toLowerCase().includes(search) ||
              (r.employeeName || '').toLowerCase().includes(search) ||
              (r.reference || '').toLowerCase().includes(search)
          );
        }

        const total = enriched.length;
        const sumAmount = enriched.reduce((s, r) => s + r.totalAmount, 0);
        const items = enriched.slice(offset, offset + limit);

        return res.json({ items, total, sumAmount, limit, offset });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.fetchFailed', 'Gagal memuat daftar biaya.');
      }
    })
  );

  router.post(
    '/',
    requirePermission('expenses', 'create'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const categoryId = parsePositiveInt(req.body?.categoryId);
        if (!categoryId) {
          throw appError('err.expenses.categoryNotFound', undefined, 'Kategori biaya tidak ditemukan pada perusahaan aktif.', { status: 400 });
        }
        const rawTotalAmount =
          req.body?.totalAmount !== undefined && req.body?.totalAmount !== '' && req.body?.totalAmount !== null
            ? Number(req.body.totalAmount)
            : undefined;
        const created = await db.transaction((tx) =>
          createExpenseInTx(tx, actor, {
            description: req.body?.description,
            categoryId,
            employeeUserId: parsePositiveInt(req.body?.employeeUserId) ?? undefined,
            expenseDate: req.body?.expenseDate,
            quantity:
              rawTotalAmount !== undefined
                ? 1
                : req.body?.quantity !== undefined
                  ? Number(req.body.quantity)
                  : 1,
            unitAmount:
              rawTotalAmount !== undefined ? rawTotalAmount : Number(req.body?.unitAmount),
            taxId:
              req.body?.taxId === undefined
                ? undefined
                : req.body.taxId === null || req.body.taxId === ''
                  ? null
                  : parsePositiveInt(req.body.taxId),
            paymentMode: req.body?.paymentMode,
            vendorPartnerId: parsePositiveInt(req.body?.vendorPartnerId),
            reference: req.body?.reference,
            notes: req.body?.notes,
          })
        );
        return res.status(201).json({
          expense: { ...created, state: computeExpenseState(created) },
        });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal membuat klaim biaya.');
      }
    })
  );

  // --------------------------------------------------------------------------
  // SINGLE RECORD DETAIL, UPDATE (DRAFT ONLY), DELETE
  // --------------------------------------------------------------------------
  router.get(
    '/:id',
    ANY_EXPENSE_READ,
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });
        }

        const [row] = await db
          .select()
          .from(expenses)
          .where(and(eq(expenses.id, id), eq(expenses.companyId, actor.companyId)))
          .limit(1);
        if (!row) {
          throw appError('err.expenses.notFound', undefined, 'Data biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
        }

        const teamIds = actor.canApproveTeam
          ? new Set(await getTeamEmployeeIdsForApprover(db, actor.companyId, actor.userId))
          : new Set<number>();
        assertRecordReadAccess(actor, row, teamIds);

        const [catRows, empRows, attachments, messages, duplicates, jeRows, payRows] = await runDbTasks([
          () =>
            db
              .select()
              .from(expenseCategories)
              .where(eq(expenseCategories.id, row.categoryId))
              .limit(1),
          () =>
            db
              .select({ id: users.id, displayName: users.displayName, email: users.email })
              .from(users)
              .where(
                row.approverUserId
                  ? inArray(users.id, [row.employeeUserId, row.approverUserId])
                  : eq(users.id, row.employeeUserId)
              ),
          () =>
            db
              .select()
              .from(expenseAttachments)
              .where(and(eq(expenseAttachments.expenseId, row.id), eq(expenseAttachments.companyId, actor.companyId)))
              .orderBy(desc(expenseAttachments.createdAt)),
          () =>
            db
              .select()
              .from(expenseMessages)
              .where(and(eq(expenseMessages.expenseId, row.id), eq(expenseMessages.companyId, actor.companyId)))
              .orderBy(desc(expenseMessages.createdAt)),
          () => findDuplicateExpenses(db, actor.companyId, row),
          () =>
            row.journalEntryId
              ? db
                  .select()
                  .from(journalEntries)
                  .where(and(eq(journalEntries.id, row.journalEntryId), eq(journalEntries.companyId, actor.companyId)))
                  .limit(1)
              : Promise.resolve([]),
          () =>
            row.paymentId
              ? db
                  .select()
                  .from(payments)
                  .where(and(eq(payments.id, row.paymentId), eq(payments.companyId, actor.companyId)))
                  .limit(1)
              : Promise.resolve([]),
        ]);

        const empMap = new Map(empRows.map((u) => [u.id, u.displayName || u.email]));
        const journalEntry = jeRows[0] ?? null;
        const jeItems = journalEntry
          ? await db
              .select()
              .from(journalItems)
              .where(and(eq(journalItems.journalEntryId, journalEntry.id), eq(journalItems.companyId, actor.companyId)))
              .orderBy(asc(journalItems.id))
          : [];

        return res.json({
          expense: {
            ...row,
            state: computeExpenseState(row),
            categoryName: catRows[0]?.name ?? null,
            employeeName: empMap.get(row.employeeUserId) ?? `User #${row.employeeUserId}`,
            approverName: row.approverUserId ? empMap.get(row.approverUserId) ?? null : null,
          },
          attachments: attachments.map(toSafeAttachmentDto),
          messages,
          duplicates,
          journalEntry: journalEntry ? { ...journalEntry, items: jeItems } : null,
          payment: payRows[0] ?? null,
        });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.fetchFailed', 'Gagal memuat detail biaya.');
      }
    })
  );

  router.patch(
    '/:id',
    requirePermission('expenses', 'create'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });
        }

        const updated = await db.transaction(async (tx) => {
          const [row] = await tx
            .select()
            .from(expenses)
            .where(and(eq(expenses.id, id), eq(expenses.companyId, actor.companyId)))
            .for('update');
          if (!row) {
            throw appError('err.expenses.notFound', undefined, 'Data biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
          }
          if (row.employeeUserId !== actor.userId && !canActorSeeAllExpenses(actor)) {
            throw appError('err.expenses.forbiddenRecord', undefined, 'Anda tidak memiliki akses ke klaim biaya ini.', { status: 403 });
          }
          if (computeExpenseState(row) !== 'draft') {
            throw appError('err.expenses.onlyDraftEditable', undefined, 'Hanya biaya berstatus Draft yang dapat diubah.', { status: 400 });
          }

          const nextCategoryId =
            req.body?.categoryId !== undefined ? parsePositiveInt(req.body.categoryId) ?? row.categoryId : row.categoryId;
          const nextTaxParam =
            req.body?.taxId === undefined
              ? row.taxId
              : req.body.taxId === null || req.body.taxId === ''
                ? null
                : parsePositiveInt(req.body.taxId);
          const { category, taxRow } = await resolveCategoryAndTax(tx, actor.companyId, nextCategoryId, nextTaxParam);

          const nextDescription =
            req.body?.description !== undefined
              ? String(req.body.description || '').trim().slice(0, 240)
              : row.description;
          if (!nextDescription) {
            throw appError('err.expenses.descriptionRequired', undefined, 'Deskripsi biaya wajib diisi.', { status: 400 });
          }

          const nextDate =
            req.body?.expenseDate !== undefined ? parseValidDate(req.body.expenseDate) : row.expenseDate;
          const rawTotalPatch =
            req.body?.totalAmount !== undefined && req.body?.totalAmount !== '' && req.body?.totalAmount !== null
              ? Number(req.body.totalAmount)
              : undefined;
          const nextQty =
            rawTotalPatch !== undefined
              ? 1
              : req.body?.quantity !== undefined
                ? Number(req.body.quantity)
                : Number(row.quantity);
          const nextUnit =
            rawTotalPatch !== undefined
              ? rawTotalPatch
              : req.body?.unitAmount !== undefined
                ? Number(req.body.unitAmount)
                : row.unitAmount;
          const amounts = computeLineAmounts(
            nextQty,
            nextUnit,
            taxRow ? Number(taxRow.rate) : 0,
            Boolean(taxRow?.priceInclude)
          );

          const nextPaymentMode =
            req.body?.paymentMode !== undefined ? req.body.paymentMode : row.paymentMode;
          if (nextPaymentMode !== 'own_account' && nextPaymentMode !== 'company_account') {
            throw appError('err.expenses.invalidPaymentMode', undefined, 'Metode pembayaran biaya harus "own_account" atau "company_account".', { status: 400 });
          }

          let nextVendorPartnerId = row.vendorPartnerId;
          if (req.body?.vendorPartnerId !== undefined) {
            const parsedVendorId = parsePositiveInt(req.body.vendorPartnerId);
            if (parsedVendorId) {
              const [p] = await tx
                .select({ id: partners.id })
                .from(partners)
                .where(
                  and(
                    eq(partners.id, parsedVendorId),
                    or(eq(partners.companyId, actor.companyId), eq(partners.isShared, true))
                  )
                )
                .limit(1);
              nextVendorPartnerId = p?.id ?? null;
            } else {
              nextVendorPartnerId = null;
            }
          }

          const [saved] = await tx
            .update(expenses)
            .set({
              description: nextDescription,
              categoryId: category.id,
              expenseDate: nextDate,
              quantity: amounts.quantityStr,
              unitAmount: amounts.unitAmount,
              taxId: taxRow?.id ?? null,
              taxAmount: amounts.taxAmount,
              totalAmount: amounts.totalAmount,
              paymentMode: nextPaymentMode,
              reference:
                req.body?.reference !== undefined
                  ? req.body.reference ? String(req.body.reference).trim().slice(0, 120) : null
                  : row.reference,
              notes:
                req.body?.notes !== undefined
                  ? req.body.notes ? String(req.body.notes).trim().slice(0, 2000) : null
                  : row.notes,
              vendorPartnerId: nextVendorPartnerId,
              updatedAt: new Date(),
            })
            .where(eq(expenses.id, row.id))
            .returning();
          return saved;
        });

        return res.json({ expense: { ...updated, state: computeExpenseState(updated) } });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal memperbarui klaim biaya.');
      }
    })
  );

  router.delete(
    '/:id',
    requirePermission('expenses', 'create'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });
        }

        const [row] = await db
          .select()
          .from(expenses)
          .where(and(eq(expenses.id, id), eq(expenses.companyId, actor.companyId)))
          .limit(1);
        if (!row) {
          throw appError('err.expenses.notFound', undefined, 'Data biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
        }
        if (row.employeeUserId !== actor.userId && !actor.isAdmin && !actor.canConfigure) {
          throw appError('err.expenses.forbiddenRecord', undefined, 'Anda tidak memiliki akses ke klaim biaya ini.', { status: 403 });
        }
        const st = computeExpenseState(row);
        if (st !== 'draft' && st !== 'refused') {
          throw appError(
            'err.expenses.onlyDraftOrRefusedDeletable',
            undefined,
            'Hanya biaya berstatus Draft atau Ditolak yang dapat dihapus.',
            { status: 400 }
          );
        }

        await db.delete(expenses).where(and(eq(expenses.id, id), eq(expenses.companyId, actor.companyId)));
        return res.json({ ok: true, deletedId: id });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal menghapus klaim biaya.');
      }
    })
  );

  // --------------------------------------------------------------------------
  // WORKFLOW TRANSITIONS
  // --------------------------------------------------------------------------
  router.post(
    '/:id/submit',
    requirePermission('expenses', 'submit'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });
        const result = await db.transaction((tx) => submitExpenseInTx(tx, actor, id));
        return res.json(result);
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal mengajukan klaim biaya.');
      }
    })
  );

  router.post(
    '/:id/approve',
    requireAnyPermission([
      { module: 'expenses', action: 'approve_team' },
      { module: 'expenses', action: 'approve_all' },
    ]),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });
        const result = await db.transaction((tx) =>
          approveExpenseInTx(tx, actor, id, {
            confirmDuplicate: req.body?.confirmDuplicate === true,
          })
        );
        return res.json(result);
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal menyetujui klaim biaya.');
      }
    })
  );

  router.post(
    '/:id/refuse',
    requireAnyPermission([
      { module: 'expenses', action: 'approve_team' },
      { module: 'expenses', action: 'approve_all' },
    ]),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });
        const result = await db.transaction((tx) =>
          refuseExpenseInTx(tx, actor, id, req.body?.reason)
        );
        return res.json(result);
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal menolak klaim biaya.');
      }
    })
  );

  router.post(
    '/:id/reset',
    ANY_EXPENSE_READ,
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });
        const result = await db.transaction((tx) =>
          resetExpenseInTx(tx, actor, id, {
            entryDate: req.body?.entryDate,
            reason: req.body?.reason,
          })
        );
        return res.json(result);
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal mereset klaim biaya.');
      }
    })
  );

  router.post(
    '/:id/split',
    ANY_EXPENSE_READ,
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });
        const lines = Array.isArray(req.body?.lines) ? req.body.lines : [];
        const result = await db.transaction((tx) => splitExpenseInTx(tx, actor, id, lines));
        return res.json(result);
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal memisahkan klaim biaya.');
      }
    })
  );

  router.get(
    '/:id/duplicates',
    ANY_EXPENSE_READ,
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });
        const [row] = await db
          .select()
          .from(expenses)
          .where(and(eq(expenses.id, id), eq(expenses.companyId, actor.companyId)))
          .limit(1);
        if (!row) throw appError('err.expenses.notFound', undefined, 'Data biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
        const teamIds = actor.canApproveTeam
          ? new Set(await getTeamEmployeeIdsForApprover(db, actor.companyId, actor.userId))
          : new Set<number>();
        assertRecordReadAccess(actor, row, teamIds);
        const duplicates = await findDuplicateExpenses(db, actor.companyId, row);
        return res.json({ duplicates });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.fetchFailed', 'Gagal memeriksa duplikat biaya.');
      }
    })
  );

  // --------------------------------------------------------------------------
  // CHATTER MESSAGES
  // --------------------------------------------------------------------------
  router.get(
    '/:id/messages',
    ANY_EXPENSE_READ,
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });
        const [row] = await db
          .select()
          .from(expenses)
          .where(and(eq(expenses.id, id), eq(expenses.companyId, actor.companyId)))
          .limit(1);
        if (!row) throw appError('err.expenses.notFound', undefined, 'Data biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
        const teamIds = actor.canApproveTeam
          ? new Set(await getTeamEmployeeIdsForApprover(db, actor.companyId, actor.userId))
          : new Set<number>();
        assertRecordReadAccess(actor, row, teamIds);

        const messages = await db
          .select({
            id: expenseMessages.id,
            expenseId: expenseMessages.expenseId,
            userId: expenseMessages.userId,
            type: expenseMessages.type,
            body: expenseMessages.body,
            trackingJson: expenseMessages.trackingJson,
            createdAt: expenseMessages.createdAt,
            authorName: users.displayName,
            authorEmail: users.email,
          })
          .from(expenseMessages)
          .leftJoin(users, eq(expenseMessages.userId, users.id))
          .where(and(eq(expenseMessages.expenseId, id), eq(expenseMessages.companyId, actor.companyId)))
          .orderBy(desc(expenseMessages.createdAt));

        return res.json({
          messages: messages.map((m) => ({
            ...m,
            authorName: m.authorName || m.authorEmail || 'System',
          })),
        });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.fetchFailed', 'Gagal memuat pesan chatter biaya.');
      }
    })
  );

  router.post(
    '/:id/messages',
    ANY_EXPENSE_READ,
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });
        const msgType = String(req.body?.type || 'note');
        if (msgType !== 'message' && msgType !== 'note' && msgType !== 'activity') {
          throw appError('err.expenses.invalidMessageType', undefined, 'Tipe pesan chatter tidak valid.', { status: 400 });
        }
        const body = String(req.body?.body || '').trim().slice(0, 4000);
        if (!body) {
          throw appError('err.expenses.messageBodyRequired', undefined, 'Isi pesan tidak boleh kosong.', { status: 400 });
        }

        const [row] = await db
          .select()
          .from(expenses)
          .where(and(eq(expenses.id, id), eq(expenses.companyId, actor.companyId)))
          .limit(1);
        if (!row) throw appError('err.expenses.notFound', undefined, 'Data biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
        const teamIds = actor.canApproveTeam
          ? new Set(await getTeamEmployeeIdsForApprover(db, actor.companyId, actor.userId))
          : new Set<number>();
        assertRecordReadAccess(actor, row, teamIds);

        const [created] = await db
          .insert(expenseMessages)
          .values({
            companyId: actor.companyId,
            expenseId: id,
            userId: actor.userId,
            type: msgType,
            body,
          })
          .returning();

        return res.status(201).json({ message: created });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal mengirim pesan chatter.');
      }
    })
  );

  // --------------------------------------------------------------------------
  // RECEIPT ATTACHMENTS (private Supabase Storage bucket + signed URLs)
  // --------------------------------------------------------------------------
  router.post(
    '/:id/attachments',
    ANY_EXPENSE_READ,
    express.raw({
      type: ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'application/octet-stream'],
      limit: '6mb',
    }),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });

        const [row] = await db
          .select()
          .from(expenses)
          .where(and(eq(expenses.id, id), eq(expenses.companyId, actor.companyId)))
          .limit(1);
        if (!row) throw appError('err.expenses.notFound', undefined, 'Data biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
        const teamIds = actor.canApproveTeam
          ? new Set(await getTeamEmployeeIdsForApprover(db, actor.companyId, actor.userId))
          : new Set<number>();
        assertRecordReadAccess(actor, row, teamIds);

        const rawReq = req as Request;
        const fileBuffer = Buffer.isBuffer(rawReq.body) ? rawReq.body : Buffer.alloc(0);
        const declaredMime = String(req.headers['content-type'] || '');
        const originalFileName = String(req.headers['x-file-name'] || req.query.fileName || 'struk');

        const uploaded = await uploadExpenseReceiptToSupabase(
          actor.companyId,
          id,
          fileBuffer,
          originalFileName,
          declaredMime
        );

        const [attachment] = await db
          .insert(expenseAttachments)
          .values({
            companyId: actor.companyId,
            expenseId: id,
            fileName: uploaded.fileName,
            mimeType: uploaded.mimeType,
            fileSize: uploaded.fileSize,
            storageBucket: uploaded.bucket,
            storagePath: uploaded.objectPath,
            publicUrl: null,
            uploadedByUserId: actor.userId,
          })
          .returning();

        await db.insert(expenseMessages).values({
          companyId: actor.companyId,
          expenseId: id,
          userId: actor.userId,
          type: 'attachment',
          body: uploaded.fileName,
          trackingJson: JSON.stringify({
            code: 'exp.msg.attachmentUploaded',
            attachmentId: attachment.id,
            fileName: uploaded.fileName,
          }),
        });

        return res.status(201).json({ attachment: toSafeAttachmentDto(attachment) });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.attachmentUploadFailed', 'Gagal mengunggah lampiran struk.');
      }
    })
  );

  router.get(
    '/:id/attachments/:attachmentId/url',
    ANY_EXPENSE_READ,
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        const attachmentId = parsePositiveInt(req.params.attachmentId);
        if (!id || !attachmentId) {
          throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });
        }

        const result = await getExpenseAttachmentSignedUrlInTx(db, actor, id, attachmentId, 300);
        res.setHeader('Cache-Control', 'no-store');
        return res.json(result);
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.signedUrlFailed', 'Gagal membuat tautan akses sementara struk.');
      }
    })
  );

  router.delete(
    '/:id/attachments/:attachmentId',
    ANY_EXPENSE_READ,
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        const attachmentId = parsePositiveInt(req.params.attachmentId);
        if (!id || !attachmentId) {
          throw appError('err.expenses.invalidId', undefined, 'ID biaya atau kategori tidak valid.', { status: 400 });
        }

        const [row] = await db
          .select()
          .from(expenses)
          .where(and(eq(expenses.id, id), eq(expenses.companyId, actor.companyId)))
          .limit(1);
        if (!row) throw appError('err.expenses.notFound', undefined, 'Data biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
        if (row.employeeUserId !== actor.userId && !actor.isAdmin && !actor.canConfigure) {
          throw appError('err.expenses.forbiddenRecord', undefined, 'Anda tidak memiliki akses ke klaim biaya ini.', { status: 403 });
        }

        const [att] = await db
          .select()
          .from(expenseAttachments)
          .where(
            and(
              eq(expenseAttachments.id, attachmentId),
              eq(expenseAttachments.expenseId, id),
              eq(expenseAttachments.companyId, actor.companyId)
            )
          )
          .limit(1);
        if (!att) {
          throw appError('err.expenses.attachmentNotFound', undefined, 'Lampiran struk tidak ditemukan.', { status: 404 });
        }

        await db
          .delete(expenseAttachments)
          .where(and(eq(expenseAttachments.id, attachmentId), eq(expenseAttachments.companyId, actor.companyId)));
        void deleteExpenseReceiptFromSupabase(att.storageBucket, att.storagePath);

        return res.json({ ok: true, deletedId: attachmentId });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal menghapus lampiran struk.');
      }
    })
  );

  return router;
}
