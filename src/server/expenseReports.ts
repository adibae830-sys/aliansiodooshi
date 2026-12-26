import { type Response, Router } from 'express';
import { and, asc, desc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import { db, runDbTasks } from '../db/index.ts';
import {
  chartOfAccounts,
  companySequences,
  expenseAttachments,
  expenseCategories,
  expenseReportMessages,
  expenses,
  expenseReports,
  journalEntries,
  journalItems,
  payments,
  taxConfigurations,
  userCompanies,
  users,
} from '../db/schema.ts';
import { getNextCompanySequence, writeAuditLog } from '../db/companies.ts';
import {
  createAndPostJournalEntryInTx,
  reverseJournalEntry,
  type BalancedJournalLineInput,
  type DbOrTx,
  type DbTx,
} from '../db/step7.ts';
import {
  type AuthRequest,
  requireAnyPermission,
  requireAuth,
  requireCompanyContext,
  requirePermission,
  withCompanyContext,
} from '../middleware/auth.ts';
import { appError } from './errors.ts';
import {
  ANY_EXPENSE_READ,
  assertActiveCompanyMember,
  assertFiscalPeriodOrAppError,
  buildActor,
  canActorSeeAllExpenses,
  computeExpenseState,
  computeLineAmounts,
  DATE_RE,
  DEFAULT_EXPENSE_COA_CODE,
  ensureExpenseCoaAccounts,
  EXPENSE_PAYABLE_COA_CODE,
  type ExpenseActor,
  type ExpensePaymentMode,
  findDuplicateExpenses,
  getNextExpenseNumber,
  getTeamEmployeeIdsForApprover,
  handleExpenseError,
  parsePositiveInt,
  parseValidDate,
  resolveAssignedApproverId,
  todayDate,
} from './expenses.ts';

export type ComputedExpenseReportPaymentStatus = 'not_paid' | 'partial' | 'paid';

export type ComputedExpenseReportState =
  | 'draft'
  | 'submitted'
  | 'approved'
  | 'posted'
  | 'done'
  | 'refused';

export function computeExpenseReportPaymentStatus(
  totalAmount: number,
  postedPaymentsTotal: number
): ComputedExpenseReportPaymentStatus {
  const total = Math.max(0, Math.round(Number(totalAmount || 0)));
  const paid = Math.max(0, Math.round(Number(postedPaymentsTotal || 0)));
  if (total <= 0) return paid > 0 ? 'paid' : 'not_paid';
  if (paid <= 0) return 'not_paid';
  if (paid >= total) return 'paid';
  return 'partial';
}

export function computeExpenseReportState(
  report: {
    approvalState: string;
    journalEntryId: number | null;
    reversalEntryId: number | null;
  },
  paymentStatus: ComputedExpenseReportPaymentStatus
): ComputedExpenseReportState {
  if (report.approvalState === 'refused') return 'refused';
  if (report.journalEntryId && !report.reversalEntryId) {
    return paymentStatus === 'paid' ? 'done' : 'posted';
  }
  if (report.approvalState === 'approved') return 'approved';
  if (report.approvalState === 'submitted') return 'submitted';
  return 'draft';
}

function buildDefaultReportName(employeeName: string, dates: string[]): string {
  const cleanDates = dates.filter(Boolean).sort();
  if (cleanDates.length === 0) return employeeName;
  const minDate = cleanDates[0];
  const maxDate = cleanDates[cleanDates.length - 1];
  return minDate === maxDate
    ? `${employeeName}: ${minDate}`
    : `${employeeName}: ${minDate} - ${maxDate}`;
}

export async function getNextExpenseReportNumber(
  tx: DbTx,
  companyId: number,
  accountingDate: string
): Promise<string> {
  const year = Number(accountingDate.slice(0, 4)) || new Date().getFullYear();
  const [existing] = await tx
    .select({ id: companySequences.id })
    .from(companySequences)
    .where(
      and(
        eq(companySequences.companyId, companyId),
        eq(companySequences.docType, 'EXR'),
        eq(companySequences.fiscalYear, year)
      )
    )
    .limit(1);

  if (!existing) {
    await tx.insert(companySequences).values({
      companyId,
      docType: 'EXR',
      prefix: 'EXR',
      fiscalYear: year,
      nextNumber: 1,
      padding: 4,
    });
  }

  for (let attempt = 0; attempt < 200; attempt++) {
    const candidate = await getNextCompanySequence(tx, companyId, 'EXR', year);
    const [clash] = await tx
      .select({ id: expenseReports.id })
      .from(expenseReports)
      .where(and(eq(expenseReports.companyId, companyId), eq(expenseReports.reportNumber, candidate)))
      .limit(1);
    if (!clash) return candidate;
  }
  return getNextCompanySequence(tx, companyId, 'EXR', year);
}

async function logReportMessage(
  tx: DbTx,
  input: {
    companyId: number;
    reportId: number;
    userId: number | null;
    type: 'message' | 'note' | 'activity' | 'tracking' | 'attachment';
    body: string;
    tracking?: Record<string, unknown>;
  }
) {
  await tx.insert(expenseReportMessages).values({
    companyId: input.companyId,
    reportId: input.reportId,
    userId: input.userId,
    type: input.type,
    body: input.body,
    trackingJson: input.tracking ? JSON.stringify(input.tracking) : null,
  });
}

async function getPostedPaymentTotalsByReport(
  txOrDb: DbOrTx,
  companyId: number,
  reports: Array<{ id: number; paymentId: number | null }>
): Promise<Map<number, number>> {
  const result = new Map<number, number>();
  if (reports.length === 0) return result;

  const reportIds = reports.map((r) => r.id);
  const legacyPayIds = Array.from(
    new Set(reports.map((r) => r.paymentId).filter((id): id is number => id !== null))
  );

  const cond =
    legacyPayIds.length > 0
      ? or(inArray(payments.expenseReportId, reportIds), inArray(payments.id, legacyPayIds))
      : inArray(payments.expenseReportId, reportIds);

  const payRows = await txOrDb
    .select({
      id: payments.id,
      expenseReportId: payments.expenseReportId,
      amount: payments.amount,
      state: payments.state,
    })
    .from(payments)
    .where(and(eq(payments.companyId, companyId), eq(payments.state, 'posted'), cond));

  const legacyToReport = new Map<number, number>();
  for (const r of reports) {
    if (r.paymentId) legacyToReport.set(r.paymentId, r.id);
  }

  const countedByReport = new Map<number, Set<number>>();
  for (const p of payRows) {
    const rId = p.expenseReportId ?? legacyToReport.get(p.id);
    if (!rId) continue;
    let seen = countedByReport.get(rId);
    if (!seen) {
      seen = new Set<number>();
      countedByReport.set(rId, seen);
    }
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    result.set(rId, (result.get(rId) ?? 0) + Math.round(Number(p.amount || 0)));
  }
  return result;
}

function assertReportReadAccess(
  actor: ExpenseActor,
  report: typeof expenseReports.$inferSelect,
  teamEmployeeIds: Set<number>
) {
  if (canActorSeeAllExpenses(actor)) return;
  if (report.employeeUserId === actor.userId) return;
  if (
    actor.canApproveTeam &&
    (report.approverUserId === actor.userId || teamEmployeeIds.has(report.employeeUserId))
  ) {
    return;
  }
  throw appError(
    'err.expenses.forbiddenRecord',
    undefined,
    'Anda tidak memiliki akses ke laporan biaya ini.',
    { status: 403 }
  );
}

async function assertReportApproverAccess(
  txOrDb: DbOrTx,
  actor: ExpenseActor,
  report: typeof expenseReports.$inferSelect
) {
  if (actor.isAdmin || actor.canApproveAll) return;
  if (!actor.canApproveTeam) {
    throw appError(
      'err.expenses.notTeamApprover',
      undefined,
      'Anda bukan approver yang ditugaskan untuk laporan biaya karyawan ini.',
      { status: 403 }
    );
  }
  const assignedApproverId =
    report.approverUserId ??
    (await resolveAssignedApproverId(txOrDb, actor.companyId, report.employeeUserId));
  if (assignedApproverId !== actor.userId) {
    throw appError(
      'err.expenses.notTeamApprover',
      undefined,
      'Anda bukan approver yang ditugaskan untuk laporan biaya karyawan ini.',
      { status: 403 }
    );
  }
}

export async function createExpenseReportInTx(
  tx: DbTx,
  actor: ExpenseActor,
  input: {
    expenseIds: number[];
    name?: string | null;
    accountingDate?: string | null;
  }
) {
  const uniqueIds = Array.from(
    new Set((input.expenseIds || []).map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0))
  );
  if (uniqueIds.length === 0) {
    throw appError(
      'err.expenses.noExpensesSelected',
      undefined,
      'Pilih minimal satu klaim biaya.',
      { status: 400 }
    );
  }

  const rows = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.companyId, actor.companyId), inArray(expenses.id, uniqueIds)))
    .orderBy(asc(expenses.expenseDate), asc(expenses.id))
    .for('update');

  if (rows.length !== uniqueIds.length) {
    throw appError(
      'err.expenses.notFound',
      undefined,
      'Data biaya tidak ditemukan pada perusahaan aktif.',
      { status: 404 }
    );
  }

  const firstEmployeeId = rows[0].employeeUserId;
  const firstPaymentMode = rows[0].paymentMode as ExpensePaymentMode;

  for (const row of rows) {
    if (row.employeeUserId !== actor.userId && !canActorSeeAllExpenses(actor)) {
      throw appError(
        'err.expenses.forbiddenRecord',
        undefined,
        'Anda tidak memiliki akses ke klaim biaya ini.',
        { status: 403 }
      );
    }
    if (row.employeeUserId !== firstEmployeeId) {
      throw appError(
        'err.expenses.mixedEmployee',
        undefined,
        'Semua baris biaya dalam satu laporan harus milik karyawan yang sama.',
        { status: 400 }
      );
    }
    if (row.reportId !== null) {
      throw appError(
        'err.expenses.expenseAlreadyInReport',
        { number: row.expenseNumber },
        `Biaya ${row.expenseNumber} sudah terdaftar dalam laporan biaya lain.`,
        { status: 400 }
      );
    }
    const st = computeExpenseState(row);
    if (st !== 'draft') {
      throw appError(
        'err.expenses.expenseNotDraftForReport',
        { number: row.expenseNumber, state: st },
        `Biaya ${row.expenseNumber} berstatus "${st}" dan hanya biaya Draft yang dapat dimasukkan ke laporan.`,
        { status: 400 }
      );
    }
    if (row.paymentMode !== firstPaymentMode) {
      throw appError(
        'err.expenses.mixedPaymentMode',
        undefined,
        'Satu laporan biaya hanya boleh berisi satu metode pembayaran (karyawan atau perusahaan).',
        { status: 400 }
      );
    }
  }

  const [empRow] = await tx
    .select({ id: users.id, displayName: users.displayName, email: users.email })
    .from(users)
    .where(eq(users.id, firstEmployeeId))
    .limit(1);
  const empName = empRow?.displayName || empRow?.email || `User #${firstEmployeeId}`;

  const accDate = input.accountingDate
    ? parseValidDate(input.accountingDate)
    : rows[rows.length - 1].expenseDate || todayDate();
  const reportNumber = await getNextExpenseReportNumber(tx, actor.companyId, accDate);
  const assignedApproverId = await resolveAssignedApproverId(tx, actor.companyId, firstEmployeeId);
  const name =
    typeof input.name === 'string' && input.name.trim()
      ? input.name.trim().slice(0, 240)
      : buildDefaultReportName(
          empName,
          rows.map((r) => r.expenseDate)
        );

  const [created] = await tx
    .insert(expenseReports)
    .values({
      companyId: actor.companyId,
      reportNumber,
      name,
      employeeUserId: firstEmployeeId,
      accountingDate: accDate,
      approverUserId: assignedApproverId,
      approvalState: 'draft',
      createdByUserId: actor.userId,
    })
    .returning();

  await tx
    .update(expenses)
    .set({ reportId: created.id, updatedAt: new Date() })
    .where(and(eq(expenses.companyId, actor.companyId), inArray(expenses.id, uniqueIds)));

  await logReportMessage(tx, {
    companyId: actor.companyId,
    reportId: created.id,
    userId: actor.userId,
    type: 'tracking',
    body: `${created.reportNumber} (${rows.length})`,
    tracking: {
      code: 'exp.rpt.msg.created',
      number: created.reportNumber,
      count: rows.length,
      field: 'state',
      from: null,
      to: 'draft',
    },
  });

  await writeAuditLog(tx, {
    companyId: actor.companyId,
    userId: actor.userId,
    action: 'create_expense_report',
    entityType: 'expense_report',
    entityId: created.id,
    summary: `Membuat laporan biaya ${created.reportNumber} (${rows.length} baris)`,
  });

  const totalAmount = rows.reduce((s, r) => s + Math.round(Number(r.totalAmount || 0)), 0);
  return {
    report: {
      ...created,
      paymentMode: firstPaymentMode,
      totalAmount,
      paidAmount: 0,
      remainingAmount: totalAmount,
      paymentStatus: 'not_paid' as ComputedExpenseReportPaymentStatus,
      state: 'draft' as ComputedExpenseReportState,
      lineCount: rows.length,
    },
    expenseIds: uniqueIds,
  };
}

export async function submitExpenseReportInTx(
  tx: DbTx,
  actor: ExpenseActor,
  reportId: number
) {
  const [report] = await tx
    .select()
    .from(expenseReports)
    .where(and(eq(expenseReports.id, reportId), eq(expenseReports.companyId, actor.companyId)))
    .for('update');
  if (!report) {
    throw appError('err.expenses.reportNotFound', undefined, 'Laporan biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
  }
  if (report.employeeUserId !== actor.userId && !canActorSeeAllExpenses(actor)) {
    throw appError('err.expenses.forbiddenRecord', undefined, 'Anda tidak memiliki akses ke laporan biaya ini.', { status: 403 });
  }

  const lineRows = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.companyId, actor.companyId), eq(expenses.reportId, report.id)));
  if (lineRows.length === 0) {
    throw appError('err.expenses.reportEmpty', undefined, 'Laporan biaya tidak memiliki baris biaya.', { status: 400 });
  }

  const totalAmount = lineRows.reduce((s, r) => s + Math.round(Number(r.totalAmount || 0)), 0);
  const payTotals = await getPostedPaymentTotalsByReport(tx, actor.companyId, [report]);
  const paymentStatus = computeExpenseReportPaymentStatus(totalAmount, payTotals.get(report.id) ?? 0);
  const currentState = computeExpenseReportState(report, paymentStatus);

  if (currentState !== 'draft') {
    throw appError(
      'err.expenses.cannotSubmitState',
      { state: currentState },
      `Laporan berstatus "${currentState}" tidak dapat diajukan.`,
      { status: 400 }
    );
  }

  const assignedApproverId = await resolveAssignedApproverId(tx, actor.companyId, report.employeeUserId);
  const now = new Date();
  const shouldAutoApprove = !assignedApproverId || assignedApproverId === report.employeeUserId;
  const nextApprovalState = shouldAutoApprove ? 'approved' : 'submitted';

  const [updated] = await tx
    .update(expenseReports)
    .set({
      approvalState: nextApprovalState,
      approverUserId: shouldAutoApprove ? report.employeeUserId : assignedApproverId,
      submittedAt: now,
      approvedAt: shouldAutoApprove ? now : null,
      refuseReason: null,
      refusedAt: null,
      updatedAt: now,
    })
    .where(eq(expenseReports.id, report.id))
    .returning();

  // Keep legacy line approval_state aligned for backward compatibility
  await tx
    .update(expenses)
    .set({
      approvalState: nextApprovalState,
      approverUserId: shouldAutoApprove ? report.employeeUserId : assignedApproverId,
      submittedAt: now,
      approvedAt: shouldAutoApprove ? now : null,
      updatedAt: now,
    })
    .where(and(eq(expenses.companyId, actor.companyId), eq(expenses.reportId, report.id)));

  await logReportMessage(tx, {
    companyId: actor.companyId,
    reportId: report.id,
    userId: actor.userId,
    type: 'tracking',
    body: shouldAutoApprove ? 'draft -> approved (auto)' : 'draft -> submitted',
    tracking: {
      code: shouldAutoApprove ? 'exp.rpt.msg.autoApproved' : 'exp.rpt.msg.stateChanged',
      field: 'state',
      from: 'draft',
      to: nextApprovalState,
      autoApproved: shouldAutoApprove,
    },
  });

  return {
    report: updated,
    state: computeExpenseReportState(updated, paymentStatus),
    paymentStatus,
    autoApproved: shouldAutoApprove,
  };
}

export async function approveExpenseReportInTx(
  tx: DbTx,
  actor: ExpenseActor,
  reportId: number,
  options?: { confirmDuplicate?: boolean }
) {
  const [report] = await tx
    .select()
    .from(expenseReports)
    .where(and(eq(expenseReports.id, reportId), eq(expenseReports.companyId, actor.companyId)))
    .for('update');
  if (!report) {
    throw appError('err.expenses.reportNotFound', undefined, 'Laporan biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
  }

  const lineRows = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.companyId, actor.companyId), eq(expenses.reportId, report.id)));
  if (lineRows.length === 0) {
    throw appError('err.expenses.reportEmpty', undefined, 'Laporan biaya tidak memiliki baris biaya.', { status: 400 });
  }

  const totalAmount = lineRows.reduce((s, r) => s + Math.round(Number(r.totalAmount || 0)), 0);
  const payTotals = await getPostedPaymentTotalsByReport(tx, actor.companyId, [report]);
  const paymentStatus = computeExpenseReportPaymentStatus(totalAmount, payTotals.get(report.id) ?? 0);
  const currentState = computeExpenseReportState(report, paymentStatus);

  if (currentState !== 'submitted') {
    throw appError(
      'err.expenses.cannotApproveState',
      { state: currentState },
      `Laporan berstatus "${currentState}" tidak dapat disetujui.`,
      { status: 400 }
    );
  }

  if (report.employeeUserId === actor.userId && !actor.isAdmin) {
    throw appError(
      'err.expenses.cannotSelfApprove',
      undefined,
      'Anda tidak dapat menyetujui laporan biaya milik Anda sendiri.',
      { status: 403 }
    );
  }

  await assertReportApproverAccess(tx, actor, report);

  const duplicateMatches: Array<{
    expenseId: number;
    expenseNumber: string;
    duplicates: Awaited<ReturnType<typeof findDuplicateExpenses>>;
  }> = [];
  for (const line of lineRows) {
    const dups = await findDuplicateExpenses(tx, actor.companyId, line);
    if (dups.length > 0) {
      duplicateMatches.push({
        expenseId: line.id,
        expenseNumber: line.expenseNumber,
        duplicates: dups,
      });
    }
  }

  if (duplicateMatches.length > 0 && options?.confirmDuplicate !== true) {
    throw appError(
      'err.expenses.duplicateWarning',
      { count: duplicateMatches.length },
      `Terdeteksi ${duplicateMatches.length} baris biaya serupa (karyawan, tanggal, dan nominal sama). Konfirmasi untuk melanjutkan persetujuan.`,
      { status: 409, meta: { duplicateWarning: true, duplicates: duplicateMatches } }
    );
  }

  const now = new Date();
  const [updated] = await tx
    .update(expenseReports)
    .set({
      approvalState: 'approved',
      approverUserId: actor.userId,
      approvedAt: now,
      refuseReason: null,
      refusedAt: null,
      updatedAt: now,
    })
    .where(eq(expenseReports.id, report.id))
    .returning();

  await tx
    .update(expenses)
    .set({
      approvalState: 'approved',
      approverUserId: actor.userId,
      approvedAt: now,
      refuseReason: null,
      refusedAt: null,
      updatedAt: now,
    })
    .where(and(eq(expenses.companyId, actor.companyId), eq(expenses.reportId, report.id)));

  await logReportMessage(tx, {
    companyId: actor.companyId,
    reportId: report.id,
    userId: actor.userId,
    type: 'tracking',
    body:
      duplicateMatches.length > 0
        ? `submitted -> approved (duplicate:${duplicateMatches.length})`
        : 'submitted -> approved',
    tracking: {
      code: duplicateMatches.length > 0 ? 'exp.rpt.msg.approvedDuplicate' : 'exp.rpt.msg.stateChanged',
      count: duplicateMatches.length,
      field: 'state',
      from: 'submitted',
      to: 'approved',
    },
  });

  await writeAuditLog(tx, {
    companyId: actor.companyId,
    userId: actor.userId,
    action: 'approve_expense_report',
    entityType: 'expense_report',
    entityId: report.id,
    summary: `Menyetujui laporan biaya ${report.reportNumber}`,
  });

  return {
    report: updated,
    state: computeExpenseReportState(updated, paymentStatus),
    paymentStatus,
    duplicates: duplicateMatches,
  };
}

export async function refuseExpenseReportInTx(
  tx: DbTx,
  actor: ExpenseActor,
  reportId: number,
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

  const [report] = await tx
    .select()
    .from(expenseReports)
    .where(and(eq(expenseReports.id, reportId), eq(expenseReports.companyId, actor.companyId)))
    .for('update');
  if (!report) {
    throw appError('err.expenses.reportNotFound', undefined, 'Laporan biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
  }

  const lineRows = await tx
    .select({ totalAmount: expenses.totalAmount })
    .from(expenses)
    .where(and(eq(expenses.companyId, actor.companyId), eq(expenses.reportId, report.id)));
  const totalAmount = lineRows.reduce((s, r) => s + Math.round(Number(r.totalAmount || 0)), 0);
  const payTotals = await getPostedPaymentTotalsByReport(tx, actor.companyId, [report]);
  const paymentStatus = computeExpenseReportPaymentStatus(totalAmount, payTotals.get(report.id) ?? 0);
  const currentState = computeExpenseReportState(report, paymentStatus);

  if (currentState !== 'submitted' && currentState !== 'approved') {
    throw appError(
      'err.expenses.cannotRefuseState',
      { state: currentState },
      `Laporan berstatus "${currentState}" tidak dapat ditolak.`,
      { status: 400 }
    );
  }

  await assertReportApproverAccess(tx, actor, report);

  const now = new Date();
  const [updated] = await tx
    .update(expenseReports)
    .set({
      approvalState: 'refused',
      approverUserId: actor.userId,
      refuseReason: reason,
      refusedAt: now,
      updatedAt: now,
    })
    .where(eq(expenseReports.id, report.id))
    .returning();

  await tx
    .update(expenses)
    .set({
      approvalState: 'refused',
      approverUserId: actor.userId,
      refuseReason: reason,
      refusedAt: now,
      updatedAt: now,
    })
    .where(and(eq(expenses.companyId, actor.companyId), eq(expenses.reportId, report.id)));

  await logReportMessage(tx, {
    companyId: actor.companyId,
    reportId: report.id,
    userId: actor.userId,
    type: 'tracking',
    body: `${currentState} -> refused`,
    tracking: {
      code: 'exp.rpt.msg.refused',
      field: 'state',
      from: currentState,
      to: 'refused',
      reason,
    },
  });

  await writeAuditLog(tx, {
    companyId: actor.companyId,
    userId: actor.userId,
    action: 'refuse_expense_report',
    entityType: 'expense_report',
    entityId: report.id,
    summary: `Menolak laporan biaya ${report.reportNumber}: ${reason}`,
  });

  return {
    report: updated,
    state: computeExpenseReportState(updated, paymentStatus),
    paymentStatus,
  };
}

export async function resetExpenseReportInTx(
  tx: DbTx,
  actor: ExpenseActor,
  reportId: number,
  options?: { entryDate?: string; reason?: string }
) {
  const [report] = await tx
    .select()
    .from(expenseReports)
    .where(and(eq(expenseReports.id, reportId), eq(expenseReports.companyId, actor.companyId)))
    .for('update');
  if (!report) {
    throw appError('err.expenses.reportNotFound', undefined, 'Laporan biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
  }

  const lineRows = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.companyId, actor.companyId), eq(expenses.reportId, report.id)));
  const totalAmount = lineRows.reduce((s, r) => s + Math.round(Number(r.totalAmount || 0)), 0);
  const payTotals = await getPostedPaymentTotalsByReport(tx, actor.companyId, [report]);
  const paymentStatus = computeExpenseReportPaymentStatus(totalAmount, payTotals.get(report.id) ?? 0);
  const currentState = computeExpenseReportState(report, paymentStatus);

  if (currentState === 'draft') {
    throw appError(
      'err.expenses.cannotResetState',
      { state: currentState },
      `Laporan berstatus "${currentState}" tidak dapat direset ke Draft.`,
      { status: 400 }
    );
  }

  const isFinancialReset = currentState === 'posted' || currentState === 'done';
  if (isFinancialReset) {
    if (!actor.isAdmin && !actor.canPost && !actor.canPay) {
      throw appError(
        'err.expenses.forbiddenRecord',
        undefined,
        'Anda tidak memiliki akses untuk mereset laporan biaya yang sudah diposting/dibayar.',
        { status: 403 }
      );
    }
  } else if (
    report.employeeUserId !== actor.userId &&
    !canActorSeeAllExpenses(actor) &&
    !actor.canApproveTeam
  ) {
    throw appError(
      'err.expenses.forbiddenRecord',
      undefined,
      'Anda tidak memiliki akses ke laporan biaya ini.',
      { status: 403 }
    );
  }

  const revDate = parseValidDate(options?.entryDate, true);
  const revReason = options?.reason?.trim() || `Reset laporan biaya ${report.reportNumber} ke Draft`;
  const step7Ctx = {
    companyId: actor.companyId,
    companyCode: actor.companyCode,
    companyRole: actor.companyRole,
    actorUserId: actor.userId,
  };

  let primaryReversalEntryId: number | null = report.reversalEntryId ?? null;
  const reversedEntryIds: number[] = [];

  if (isFinancialReset) {
    await assertFiscalPeriodOrAppError(tx, actor.companyId, revDate);

    // Reverse all posted payments linked to this report
    const payCond = report.paymentId
      ? or(eq(payments.expenseReportId, report.id), eq(payments.id, report.paymentId))
      : eq(payments.expenseReportId, report.id);
    const reportPayments = await tx
      .select()
      .from(payments)
      .where(and(eq(payments.companyId, actor.companyId), payCond));

    for (const payRow of reportPayments) {
      if (payRow.state === 'reversed') continue;
      if (payRow.journalEntryId && payRow.journalEntryId !== report.journalEntryId) {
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

    // Reverse the report's primary posting journal entry
    if (report.journalEntryId && !report.reversalEntryId) {
      const [expJe] = await tx
        .select({ id: journalEntries.id, state: journalEntries.state })
        .from(journalEntries)
        .where(and(eq(journalEntries.id, report.journalEntryId), eq(journalEntries.companyId, actor.companyId)))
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
      }
    }
  }

  const now = new Date();
  const [updated] = await tx
    .update(expenseReports)
    .set({
      approvalState: 'draft',
      refuseReason: null,
      submittedAt: null,
      approvedAt: null,
      refusedAt: null,
      reversalEntryId: isFinancialReset ? primaryReversalEntryId : report.reversalEntryId,
      updatedAt: now,
    })
    .where(eq(expenseReports.id, report.id))
    .returning();

  await tx
    .update(expenses)
    .set({
      approvalState: 'draft',
      refuseReason: null,
      submittedAt: null,
      approvedAt: null,
      refusedAt: null,
      reversalEntryId: isFinancialReset ? primaryReversalEntryId : undefined,
      updatedAt: now,
    })
    .where(and(eq(expenses.companyId, actor.companyId), eq(expenses.reportId, report.id)));

  await logReportMessage(tx, {
    companyId: actor.companyId,
    reportId: report.id,
    userId: actor.userId,
    type: 'tracking',
    body: reversedEntryIds.length > 0 ? `${currentState} -> draft (reversed)` : `${currentState} -> draft`,
    tracking: {
      code: reversedEntryIds.length > 0 ? 'exp.rpt.msg.resetReversed' : 'exp.rpt.msg.stateChanged',
      field: 'state',
      from: currentState,
      to: 'draft',
      reversalEntryIds: reversedEntryIds,
    },
  });

  return {
    report: updated,
    state: computeExpenseReportState(updated, 'not_paid'),
    paymentStatus: 'not_paid' as ComputedExpenseReportPaymentStatus,
    reversalEntryId: primaryReversalEntryId,
    reversalEntryIds: reversedEntryIds,
  };
}

export async function postExpenseReportInTx(
  tx: DbTx,
  actor: ExpenseActor,
  reportId: number,
  input?: {
    entryDate?: string;
    paymentMethod?: 'bank' | 'cash' | 'transfer' | 'giro';
    journalId?: number | null;
  }
) {
  const [report] = await tx
    .select()
    .from(expenseReports)
    .where(and(eq(expenseReports.id, reportId), eq(expenseReports.companyId, actor.companyId)))
    .for('update');
  if (!report) {
    throw appError('err.expenses.reportNotFound', undefined, 'Laporan biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
  }

  const lineRows = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.companyId, actor.companyId), eq(expenses.reportId, report.id)))
    .orderBy(asc(expenses.id));
  if (lineRows.length === 0) {
    throw appError('err.expenses.reportEmpty', undefined, 'Laporan biaya tidak memiliki baris biaya.', { status: 400 });
  }

  const paymentModes = new Set(lineRows.map((r) => r.paymentMode));
  if (paymentModes.size > 1) {
    throw appError(
      'err.expenses.mixedPaymentMode',
      undefined,
      'Satu laporan biaya hanya boleh berisi satu metode pembayaran (karyawan atau perusahaan).',
      { status: 400 }
    );
  }
  const paymentMode = lineRows[0].paymentMode as ExpensePaymentMode;

  const totalAmount = lineRows.reduce((s, r) => s + Math.round(Number(r.totalAmount || 0)), 0);
  const payTotals = await getPostedPaymentTotalsByReport(tx, actor.companyId, [report]);
  const paymentStatus = computeExpenseReportPaymentStatus(totalAmount, payTotals.get(report.id) ?? 0);
  const currentState = computeExpenseReportState(report, paymentStatus);

  if (currentState !== 'approved') {
    throw appError(
      'err.expenses.cannotPostState',
      { number: report.reportNumber, state: currentState },
      `Laporan ${report.reportNumber} berstatus "${currentState}" dan belum siap diposting (harus Disetujui).`,
      { status: 400 }
    );
  }

  const entryDate = parseValidDate(input?.entryDate || report.accountingDate, true);
  await assertFiscalPeriodOrAppError(tx, actor.companyId, entryDate);

  const { config, journals: companyJournals, payableToEmployeeAccount, defaultExpenseAccount } =
    await ensureExpenseCoaAccounts(tx, actor.userId, actor.companyId, actor.companyCode, actor.companyRole);

  const categoryIds = Array.from(new Set(lineRows.map((r) => r.categoryId)));
  const catRows = await tx
    .select()
    .from(expenseCategories)
    .where(and(eq(expenseCategories.companyId, actor.companyId), inArray(expenseCategories.id, categoryIds)));
  const catMap = new Map(catRows.map((c) => [c.id, c]));

  const taxIds = Array.from(new Set(lineRows.map((r) => r.taxId).filter((id): id is number => id !== null)));
  const taxRows =
    taxIds.length > 0
      ? await tx
          .select()
          .from(taxConfigurations)
          .where(and(eq(taxConfigurations.companyId, actor.companyId), inArray(taxConfigurations.id, taxIds)))
      : [];
  const taxMap = new Map(taxRows.map((t) => [t.id, t]));

  const [empRow] = await tx
    .select({ id: users.id, displayName: users.displayName, email: users.email })
    .from(users)
    .where(eq(users.id, report.employeeUserId))
    .limit(1);
  const empName = empRow?.displayName || empRow?.email || `User #${report.employeeUserId}`;

  const lines: BalancedJournalLineInput[] = [];
  for (const exp of lineRows) {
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

  if (paymentMode === 'own_account') {
    if (!payableToEmployeeAccount) {
      throw appError(
        'err.expenses.missingCoaAccount',
        { code: EXPENSE_PAYABLE_COA_CODE },
        `Akun COA "${EXPENSE_PAYABLE_COA_CODE}" belum tersedia pada perusahaan aktif.`,
        { status: 400 }
      );
    }

    const generalJournal =
      companyJournals.find((j) => j.code === 'PUR' || j.journalType === 'purchase') ||
      companyJournals.find((j) => j.code === 'MISC' || j.journalType === 'general') ||
      companyJournals[0];

    lines.push({
      accountId: payableToEmployeeAccount.id,
      partnerId: null,
      label: `Hutang ke Karyawan (${empName}) — ${report.reportNumber}`,
      debit: 0,
      credit: totalAmount,
    });

    const jeRes = await createAndPostJournalEntryInTx(tx, {
      companyId: actor.companyId,
      journalId: generalJournal?.id ?? null,
      entryDate,
      ref: report.reportNumber,
      sourceDocType: 'expense_report',
      sourceDocId: report.id,
      notes: `Posting laporan biaya ${report.reportNumber} — ${report.name} (${lineRows.length} item)`,
      actorUserId: actor.userId,
      autoPost: true,
      lines,
    });

    const now = new Date();
    const [updated] = await tx
      .update(expenseReports)
      .set({
        accountingDate: entryDate,
        journalEntryId: jeRes.entry.id,
        reversalEntryId: null,
        updatedAt: now,
      })
      .where(eq(expenseReports.id, report.id))
      .returning();

    await tx
      .update(expenses)
      .set({
        journalEntryId: jeRes.entry.id,
        reversalEntryId: null,
        updatedAt: now,
      })
      .where(and(eq(expenses.companyId, actor.companyId), eq(expenses.reportId, report.id)));

    await logReportMessage(tx, {
      companyId: actor.companyId,
      reportId: report.id,
      userId: actor.userId,
      type: 'tracking',
      body: `approved -> posted (${jeRes.entry.entryNumber})`,
      tracking: {
        code: 'exp.rpt.msg.stateChangedRef',
        field: 'state',
        from: 'approved',
        to: 'posted',
        ref: jeRes.entry.entryNumber,
        journalEntryId: jeRes.entry.id,
      },
    });

    await writeAuditLog(tx, {
      companyId: actor.companyId,
      userId: actor.userId,
      action: 'post_expense_report',
      entityType: 'expense_report',
      entityId: report.id,
      summary: `Posting laporan biaya ${report.reportNumber} (${jeRes.entry.entryNumber})`,
    });

    return {
      report: updated,
      state: 'posted' as ComputedExpenseReportState,
      paymentStatus: 'not_paid' as ComputedExpenseReportPaymentStatus,
      journalEntry: jeRes.entry,
      payment: null,
    };
  }

  // company_account: direct outbound payment + single balanced journal -> immediately 'done'
  const payMethod = input?.paymentMethod || 'bank';
  const liquidityJournal =
    (input?.journalId ? companyJournals.find((j) => j.id === input.journalId) : undefined) ||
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

  const payYear = Number(entryDate.slice(0, 4)) || new Date().getFullYear();
  const paymentNumber = await getNextCompanySequence(tx, actor.companyId, 'PAY', payYear);

  const [createdPay] = await tx
    .insert(payments)
    .values({
      companyId: actor.companyId,
      paymentNumber,
      paymentType: 'outbound',
      paymentMethod: payMethod,
      partnerId: lineRows[0].vendorPartnerId ?? null,
      journalId: liquidityJournal?.id ?? null,
      coaAccountId: liquidityCoaId,
      invoiceId: null,
      expenseReportId: report.id,
      amount: totalAmount,
      paymentDate: entryDate,
      reference: report.reportNumber,
      notes: `Pembayaran langsung laporan biaya ${report.reportNumber}`,
      state: 'posted',
      createdByUserId: actor.userId,
    })
    .returning();

  lines.push({
    accountId: liquidityCoaId,
    partnerId: lineRows[0].vendorPartnerId ?? null,
    label: `Pembayaran Langsung ${paymentNumber} (${report.reportNumber})`,
    debit: 0,
    credit: totalAmount,
  });

  const jeRes = await createAndPostJournalEntryInTx(tx, {
    companyId: actor.companyId,
    journalId: liquidityJournal?.id ?? null,
    entryDate,
    ref: `${paymentNumber} · ${report.reportNumber}`,
    sourceDocType: 'expense_report_payment',
    sourceDocId: report.id,
    notes: `Pembayaran langsung laporan biaya ${report.reportNumber} (${lineRows.length} item)`,
    actorUserId: actor.userId,
    autoPost: true,
    lines,
  });

  await tx
    .update(payments)
    .set({ journalEntryId: jeRes.entry.id })
    .where(eq(payments.id, createdPay.id));

  const now = new Date();
  const [updated] = await tx
    .update(expenseReports)
    .set({
      accountingDate: entryDate,
      journalEntryId: jeRes.entry.id,
      reversalEntryId: null,
      paymentId: createdPay.id,
      updatedAt: now,
    })
    .where(eq(expenseReports.id, report.id))
    .returning();

  await tx
    .update(expenses)
    .set({
      journalEntryId: jeRes.entry.id,
      reversalEntryId: null,
      paymentId: createdPay.id,
      updatedAt: now,
    })
    .where(and(eq(expenses.companyId, actor.companyId), eq(expenses.reportId, report.id)));

  await logReportMessage(tx, {
    companyId: actor.companyId,
    reportId: report.id,
    userId: actor.userId,
    type: 'tracking',
    body: `approved -> done (${paymentNumber} / ${jeRes.entry.entryNumber})`,
    tracking: {
      code: 'exp.rpt.msg.paidDirect',
      field: 'state',
      from: 'approved',
      to: 'done',
      paymentNumber,
      journalNumber: jeRes.entry.entryNumber,
      paymentId: createdPay.id,
      journalEntryId: jeRes.entry.id,
    },
  });

  await writeAuditLog(tx, {
    companyId: actor.companyId,
    userId: actor.userId,
    action: 'post_expense_report_direct_pay',
    entityType: 'expense_report',
    entityId: report.id,
    summary: `Posting & pembayaran langsung laporan biaya ${report.reportNumber} (${paymentNumber})`,
  });

  return {
    report: updated,
    state: 'done' as ComputedExpenseReportState,
    paymentStatus: 'paid' as ComputedExpenseReportPaymentStatus,
    journalEntry: jeRes.entry,
    payment: { ...createdPay, journalEntryId: jeRes.entry.id },
  };
}

export async function payExpenseReportInTx(
  tx: DbTx,
  actor: ExpenseActor,
  reportId: number,
  input?: {
    amount?: number;
    paymentDate?: string;
    paymentMethod?: 'bank' | 'cash' | 'transfer' | 'giro';
    journalId?: number | null;
    reference?: string | null;
    notes?: string | null;
  }
) {
  const [report] = await tx
    .select()
    .from(expenseReports)
    .where(and(eq(expenseReports.id, reportId), eq(expenseReports.companyId, actor.companyId)))
    .for('update');
  if (!report) {
    throw appError('err.expenses.reportNotFound', undefined, 'Laporan biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
  }

  const lineRows = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.companyId, actor.companyId), eq(expenses.reportId, report.id)));
  if (lineRows.length === 0) {
    throw appError('err.expenses.reportEmpty', undefined, 'Laporan biaya tidak memiliki baris biaya.', { status: 400 });
  }

  if (lineRows.every((r) => r.paymentMode === 'company_account')) {
    throw appError(
      'err.expenses.companyAccountPaidDirect',
      { number: report.reportNumber },
      `Laporan ${report.reportNumber} menggunakan rekening perusahaan dan sudah lunas saat posting.`,
      { status: 400 }
    );
  }

  const totalAmount = lineRows.reduce((s, r) => s + Math.round(Number(r.totalAmount || 0)), 0);
  const payTotals = await getPostedPaymentTotalsByReport(tx, actor.companyId, [report]);
  const alreadyPaid = payTotals.get(report.id) ?? 0;
  const currentPaymentStatus = computeExpenseReportPaymentStatus(totalAmount, alreadyPaid);
  const currentState = computeExpenseReportState(report, currentPaymentStatus);

  if (currentState !== 'posted') {
    throw appError(
      'err.expenses.cannotPayState',
      { number: report.reportNumber, state: currentState },
      `Laporan ${report.reportNumber} berstatus "${currentState}". Hanya laporan Diposting yang belum lunas yang dapat dibayar.`,
      { status: 400 }
    );
  }

  const remaining = Math.max(0, totalAmount - alreadyPaid);
  const payAmount =
    input?.amount !== undefined && input?.amount !== null && Number.isFinite(Number(input.amount))
      ? Math.round(Number(input.amount))
      : remaining;

  if (!Number.isFinite(payAmount) || payAmount <= 0) {
    throw appError(
      'err.expenses.paymentAmountInvalid',
      undefined,
      'Nominal pembayaran biaya tidak valid.',
      { status: 400 }
    );
  }
  if (payAmount > remaining) {
    throw appError(
      'err.expenses.cannotOverpayReport',
      { amount: payAmount, remaining },
      `Nominal pembayaran (${payAmount}) melebihi sisa tagihan laporan (${remaining}).`,
      { status: 400 }
    );
  }

  const paymentDate = parseValidDate(input?.paymentDate, true);
  await assertFiscalPeriodOrAppError(tx, actor.companyId, paymentDate);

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

  const payMethod = input?.paymentMethod || 'bank';
  const liquidityJournal =
    (input?.journalId ? companyJournals.find((j) => j.id === input.journalId) : undefined) ||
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

  const [empRow] = await tx
    .select({ id: users.id, displayName: users.displayName, email: users.email })
    .from(users)
    .where(eq(users.id, report.employeeUserId))
    .limit(1);
  const empName = empRow?.displayName || empRow?.email || `User #${report.employeeUserId}`;

  const payYear = Number(paymentDate.slice(0, 4)) || new Date().getFullYear();
  const paymentNumber = await getNextCompanySequence(tx, actor.companyId, 'PAY', payYear);
  const refText = input?.reference?.trim() || report.reportNumber;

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
      expenseReportId: report.id,
      amount: payAmount,
      paymentDate,
      reference: refText,
      notes: input?.notes?.trim() || `Reimbursement laporan biaya ${report.reportNumber} (${empName})`,
      state: 'posted',
      createdByUserId: actor.userId,
    })
    .returning();

  const jeRes = await createAndPostJournalEntryInTx(tx, {
    companyId: actor.companyId,
    journalId: liquidityJournal?.id ?? null,
    entryDate: paymentDate,
    ref: `${paymentNumber} · ${refText}`,
    sourceDocType: 'expense_report_payment',
    sourceDocId: createdPay.id,
    notes: `Reimbursement laporan biaya ${report.reportNumber} (${empName})`,
    actorUserId: actor.userId,
    autoPost: true,
    lines: [
      {
        accountId: payableToEmployeeAccount.id,
        partnerId: null,
        label: `Pelunasan Hutang ke Karyawan (${empName}) — ${report.reportNumber}`,
        debit: payAmount,
        credit: 0,
      },
      {
        accountId: liquidityCoaId,
        partnerId: null,
        label: `Pengeluaran Reimbursement ${paymentNumber} (${empName})`,
        debit: 0,
        credit: payAmount,
      },
    ],
  });

  await tx
    .update(payments)
    .set({ journalEntryId: jeRes.entry.id })
    .where(eq(payments.id, createdPay.id));

  const newPaidTotal = alreadyPaid + payAmount;
  const nextPaymentStatus = computeExpenseReportPaymentStatus(totalAmount, newPaidTotal);
  const nextState = computeExpenseReportState(report, nextPaymentStatus);
  const now = new Date();

  const [updated] = await tx
    .update(expenseReports)
    .set({
      paymentId: createdPay.id,
      updatedAt: now,
    })
    .where(eq(expenseReports.id, report.id))
    .returning();

  if (nextPaymentStatus === 'paid') {
    await tx
      .update(expenses)
      .set({ paymentId: createdPay.id, updatedAt: now })
      .where(and(eq(expenses.companyId, actor.companyId), eq(expenses.reportId, report.id)));
  }

  await logReportMessage(tx, {
    companyId: actor.companyId,
    reportId: report.id,
    userId: actor.userId,
    type: 'tracking',
    body: `payment ${paymentNumber} / ${jeRes.entry.entryNumber} (${payAmount}) -> ${nextPaymentStatus}`,
    tracking: {
      code: 'exp.rpt.msg.paid',
      paymentNumber,
      journalNumber: jeRes.entry.entryNumber,
      amount: payAmount,
      paymentStatus: nextPaymentStatus,
      paymentId: createdPay.id,
      journalEntryId: jeRes.entry.id,
    },
  });

  await writeAuditLog(tx, {
    companyId: actor.companyId,
    userId: actor.userId,
    action: 'pay_expense_report',
    entityType: 'expense_report',
    entityId: report.id,
    summary: `Pembayaran laporan biaya ${report.reportNumber}: ${payAmount} (${nextPaymentStatus})`,
  });

  return {
    report: updated,
    state: nextState,
    paymentStatus: nextPaymentStatus,
    paidAmount: newPaidTotal,
    remainingAmount: Math.max(0, totalAmount - newPaidTotal),
    payment: { ...createdPay, journalEntryId: jeRes.entry.id },
    journalEntry: jeRes.entry,
  };
}

// ============================================================================
// INTERNAL HISTORICAL IMPORT HELPER (NOT exposed as a public HTTP endpoint)
// ============================================================================
export interface HistoricalExpenseImportLineInput {
  externalId: string;
  expenseNumber?: string | null;
  description: string;
  categoryExternalId?: string | null;
  categoryId?: number | null;
  expenseAccountCode?: string | null;
  expenseDate: string;
  quantity?: number;
  unitAmount: number;
  taxId?: number | null;
  paymentMode: ExpensePaymentMode;
  vendorPartnerId?: number | null;
  reference?: string | null;
  notes?: string | null;
  createdAt?: Date | string | null;
}

export interface HistoricalExpenseImportPaymentInput {
  paymentNumber?: string | null;
  amount: number;
  paymentDate: string;
  paymentMethod?: 'bank' | 'cash' | 'transfer' | 'giro';
  liquidityAccountCode?: string | null;
  reference?: string | null;
  notes?: string | null;
}

export interface HistoricalExpenseReportImportInput {
  companyId: number;
  actorUserId: number;
  externalSource: string;
  externalId: string;
  reportNumber?: string | null;
  name: string;
  employeeExternalId?: string | null;
  employeeUserId?: number | null;
  approverUserId?: number | null;
  accountingDate: string;
  targetState: 'draft' | 'submitted' | 'approved' | 'posted' | 'done' | 'refused';
  refuseReason?: string | null;
  createdAt?: Date | string | null;
  submittedAt?: Date | string | null;
  approvedAt?: Date | string | null;
  refusedAt?: Date | string | null;
  payableAccountCode?: string | null;
  lines: HistoricalExpenseImportLineInput[];
  payments?: HistoricalExpenseImportPaymentInput[];
}

function toOptionalDate(raw: Date | string | null | undefined): Date | null {
  if (!raw) return null;
  const d = raw instanceof Date ? raw : new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Internal-only server helper for idempotent historical Odoo imports.
 * Intentionally NOT mounted on any Express route.
 *
 * Guarantees:
 * - Idempotent on (companyId, externalSource, externalId).
 * - Uses caller-provided reportNumber / expenseNumber when supplied; auto-sequences never collide.
 * - Preserves historical timestamps (createdAt, submittedAt, approvedAt, refusedAt, accountingDate, expenseDate).
 * - Skips self-approve and duplicate warnings.
 * - NEVER auto-creates missing COA accounts (throws err.expenses.importMissingCoaAccount).
 * - Still enforces assertOpenFiscalPeriod and Debit === Credit via createAndPostJournalEntryInTx.
 */
export async function importExpenseReportHistoricalInTx(
  tx: DbTx,
  input: HistoricalExpenseReportImportInput
) {
  const validStates = new Set(['draft', 'submitted', 'approved', 'posted', 'done', 'refused']);
  if (!validStates.has(input.targetState)) {
    throw appError(
      'err.expenses.importInvalidState',
      { state: input.targetState },
      `Status impor laporan biaya "${input.targetState}" tidak valid.`,
      { status: 400 }
    );
  }

  const externalSource = String(input.externalSource || '').trim();
  const externalId = String(input.externalId || '').trim();
  if (!externalSource || !externalId) {
    throw appError('err.expenses.invalidId', undefined, 'externalSource dan externalId wajib diisi.', { status: 400 });
  }

  // Idempotency check
  const [existingReport] = await tx
    .select()
    .from(expenseReports)
    .where(
      and(
        eq(expenseReports.companyId, input.companyId),
        eq(expenseReports.externalSource, externalSource),
        eq(expenseReports.externalId, externalId)
      )
    )
    .limit(1);
  if (existingReport) {
    return { skipped: true, report: existingReport };
  }

  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    throw appError('err.expenses.reportEmpty', undefined, 'Laporan biaya tidak memiliki baris biaya.', { status: 400 });
  }

  const modes = new Set(input.lines.map((l) => l.paymentMode));
  if (modes.size > 1) {
    throw appError(
      'err.expenses.mixedPaymentMode',
      undefined,
      'Satu laporan biaya hanya boleh berisi satu metode pembayaran (karyawan atau perusahaan).',
      { status: 400 }
    );
  }
  const paymentMode = input.lines[0].paymentMode;

  // Resolve employee via user_companies external_id or explicit ID
  let employeeUserId = input.employeeUserId ?? null;
  if (!employeeUserId && input.employeeExternalId) {
    const [uc] = await tx
      .select({ userId: userCompanies.userId })
      .from(userCompanies)
      .where(
        and(
          eq(userCompanies.companyId, input.companyId),
          eq(userCompanies.externalSource, externalSource),
          eq(userCompanies.externalId, input.employeeExternalId),
          eq(userCompanies.isActive, true)
        )
      )
      .limit(1);
    employeeUserId = uc?.userId ?? null;
  }
  if (!employeeUserId) {
    throw appError(
      'err.expenses.importEmployeeUnmapped',
      { externalId: input.employeeExternalId || '-' },
      `Karyawan eksternal "${input.employeeExternalId || '-'}" belum dipetakan pada perusahaan aktif.`,
      { status: 400 }
    );
  }
  await assertActiveCompanyMember(tx, input.companyId, employeeUserId, 'err.expenses.employeeNotInCompany');

  const accountingDate = parseValidDate(input.accountingDate);
  const reportNumber = input.reportNumber?.trim()
    ? input.reportNumber.trim()
    : await getNextExpenseReportNumber(tx, input.companyId, accountingDate);

  const [numClash] = await tx
    .select({ id: expenseReports.id })
    .from(expenseReports)
    .where(and(eq(expenseReports.companyId, input.companyId), eq(expenseReports.reportNumber, reportNumber)))
    .limit(1);
  if (numClash) {
    throw appError(
      'err.expenses.reportNumberDuplicate',
      { number: reportNumber },
      `Nomor laporan biaya "${reportNumber}" sudah digunakan pada perusahaan ini.`,
      { status: 409 }
    );
  }

  // Load existing COA strictly — NEVER auto-create missing accounts during import!
  const coaRows = await tx
    .select()
    .from(chartOfAccounts)
    .where(eq(chartOfAccounts.companyId, input.companyId));
  const coaByCode = new Map(coaRows.map((a) => [a.code, a]));
  const coaById = new Map(coaRows.map((a) => [a.id, a]));

  const needsJournal = input.targetState === 'posted' || input.targetState === 'done';
  if (needsJournal) {
    await assertFiscalPeriodOrAppError(tx, input.companyId, accountingDate);
  }

  const approvalState =
    input.targetState === 'refused'
      ? 'refused'
      : input.targetState === 'submitted'
        ? 'submitted'
        : input.targetState === 'draft'
          ? 'draft'
          : 'approved';

  const resolvedLines: Array<{
    input: HistoricalExpenseImportLineInput;
    categoryId: number;
    expenseAccountId: number;
    expenseDate: string;
    taxRow: typeof taxConfigurations.$inferSelect | null;
    amounts: ReturnType<typeof computeLineAmounts>;
  }> = [];

  for (const line of input.lines) {
    let category: typeof expenseCategories.$inferSelect | undefined;
    if (line.categoryId) {
      const [c] = await tx
        .select()
        .from(expenseCategories)
        .where(and(eq(expenseCategories.companyId, input.companyId), eq(expenseCategories.id, line.categoryId)))
        .limit(1);
      category = c;
    } else if (line.categoryExternalId) {
      const [c] = await tx
        .select()
        .from(expenseCategories)
        .where(
          and(
            eq(expenseCategories.companyId, input.companyId),
            eq(expenseCategories.externalSource, externalSource),
            eq(expenseCategories.externalId, line.categoryExternalId)
          )
        )
        .limit(1);
      category = c;
    }
    if (!category) {
      throw appError(
        'err.expenses.importCategoryUnmapped',
        { externalId: line.categoryExternalId || String(line.categoryId ?? '-') },
        `Kategori biaya eksternal "${line.categoryExternalId || '-'}" belum dipetakan pada perusahaan aktif.`,
        { status: 400 }
      );
    }

    let expenseAccountId = category.expenseAccountId;
    if (line.expenseAccountCode) {
      const found = coaByCode.get(line.expenseAccountCode.trim());
      if (!found) {
        throw appError(
          'err.expenses.importMissingCoaAccount',
          { code: line.expenseAccountCode.trim() },
          `Akun COA "${line.expenseAccountCode.trim()}" tidak ditemukan pada perusahaan aktif (impor tidak membuat akun secara otomatis).`,
          { status: 400 }
        );
      }
      expenseAccountId = found.id;
    } else if (!coaById.has(expenseAccountId)) {
      throw appError(
        'err.expenses.importMissingCoaAccount',
        { code: String(expenseAccountId) },
        `Akun COA "${expenseAccountId}" tidak ditemukan pada perusahaan aktif.`,
        { status: 400 }
      );
    }

    let taxRow: typeof taxConfigurations.$inferSelect | null = null;
    const effectiveTaxId = line.taxId === undefined ? category.defaultTaxId : line.taxId;
    if (effectiveTaxId) {
      const [t] = await tx
        .select()
        .from(taxConfigurations)
        .where(and(eq(taxConfigurations.companyId, input.companyId), eq(taxConfigurations.id, effectiveTaxId)))
        .limit(1);
      if (t) taxRow = t;
    }

    const amounts = computeLineAmounts(
      line.quantity ?? 1,
      line.unitAmount,
      taxRow ? Number(taxRow.rate) : 0,
      Boolean(taxRow?.priceInclude)
    );
    resolvedLines.push({
      input: line,
      categoryId: category.id,
      expenseAccountId,
      expenseDate: parseValidDate(line.expenseDate),
      taxRow,
      amounts,
    });
  }

  const createdAt = toOptionalDate(input.createdAt) ?? new Date();
  const submittedAt = toOptionalDate(input.submittedAt);
  const approvedAt = toOptionalDate(input.approvedAt);
  const refusedAt = toOptionalDate(input.refusedAt);

  const [report] = await tx
    .insert(expenseReports)
    .values({
      companyId: input.companyId,
      reportNumber,
      name: input.name.trim().slice(0, 240),
      employeeUserId,
      accountingDate,
      approverUserId: input.approverUserId ?? null,
      approvalState,
      refuseReason: input.refuseReason ?? null,
      submittedAt,
      approvedAt,
      refusedAt,
      externalSource,
      externalId,
      createdByUserId: input.actorUserId,
      createdAt,
      updatedAt: createdAt,
    })
    .returning();

  const insertedExpenses: Array<typeof expenses.$inferSelect> = [];
  for (const rl of resolvedLines) {
    const expNum = rl.input.expenseNumber?.trim()
      ? rl.input.expenseNumber.trim()
      : await getNextExpenseNumber(tx, input.companyId, rl.expenseDate);
    const lineCreatedAt = toOptionalDate(rl.input.createdAt) ?? createdAt;

    const [createdLine] = await tx
      .insert(expenses)
      .values({
        companyId: input.companyId,
        expenseNumber: expNum,
        description: rl.input.description.trim().slice(0, 240),
        categoryId: rl.categoryId,
        employeeUserId,
        expenseDate: rl.expenseDate,
        quantity: rl.amounts.quantityStr,
        unitAmount: rl.amounts.unitAmount,
        taxId: rl.taxRow?.id ?? null,
        taxAmount: rl.amounts.taxAmount,
        totalAmount: rl.amounts.totalAmount,
        paymentMode: rl.input.paymentMode,
        vendorPartnerId: rl.input.vendorPartnerId ?? null,
        reference: rl.input.reference ?? null,
        notes: rl.input.notes ?? null,
        approvalState,
        approverUserId: input.approverUserId ?? null,
        submittedAt,
        approvedAt,
        refusedAt,
        reportId: report.id,
        externalSource,
        externalId: rl.input.externalId,
        createdByUserId: input.actorUserId,
        createdAt: lineCreatedAt,
        updatedAt: lineCreatedAt,
      })
      .returning();
    insertedExpenses.push(createdLine);
  }

  let journalEntry: typeof journalEntries.$inferSelect | null = null;
  let lastPaymentId: number | null = null;
  let totalPaid = 0;
  const totalAmount = resolvedLines.reduce((s, r) => s + r.amounts.totalAmount, 0);

  if (needsJournal) {
    const payableCode = input.payableAccountCode?.trim() || EXPENSE_PAYABLE_COA_CODE;
    const payableAcc = coaByCode.get(payableCode);
    if (paymentMode === 'own_account' && !payableAcc) {
      throw appError(
        'err.expenses.importMissingCoaAccount',
        { code: payableCode },
        `Akun COA "${payableCode}" tidak ditemukan pada perusahaan aktif (impor tidak membuat akun secara otomatis).`,
        { status: 400 }
      );
    }

    const jeLines: BalancedJournalLineInput[] = [];
    for (let i = 0; i < resolvedLines.length; i++) {
      const rl = resolvedLines[i];
      const exp = insertedExpenses[i];
      if (rl.amounts.untaxedAmount > 0) {
        jeLines.push({
          accountId: rl.expenseAccountId,
          partnerId: exp.vendorPartnerId ?? null,
          label: `${exp.expenseNumber} — ${exp.description}`,
          debit: rl.amounts.untaxedAmount,
          credit: 0,
        });
      }
      if (rl.amounts.taxAmount > 0) {
        const ppnId = rl.taxRow?.taxAccountId;
        if (!ppnId || !coaById.has(ppnId)) {
          throw appError(
            'err.expenses.importMissingCoaAccount',
            { code: '11210030' },
            'Akun COA pajak masukan tidak ditemukan pada perusahaan aktif (impor tidak membuat akun secara otomatis).',
            { status: 400 }
          );
        }
        jeLines.push({
          accountId: ppnId,
          partnerId: exp.vendorPartnerId ?? null,
          label: `PPN Masukan — ${exp.expenseNumber}`,
          debit: rl.amounts.taxAmount,
          credit: 0,
        });
      }
    }

    if (paymentMode === 'own_account') {
      jeLines.push({
        accountId: payableAcc!.id,
        partnerId: null,
        label: `Hutang ke Karyawan — ${report.reportNumber}`,
        debit: 0,
        credit: totalAmount,
      });
    } else {
      const liqCode = input.payments?.[0]?.liquidityAccountCode?.trim() || '11120004';
      const liqAcc = coaByCode.get(liqCode);
      if (!liqAcc) {
        throw appError(
          'err.expenses.importMissingCoaAccount',
          { code: liqCode },
          `Akun COA "${liqCode}" tidak ditemukan pada perusahaan aktif (impor tidak membuat akun secara otomatis).`,
          { status: 400 }
        );
      }
      jeLines.push({
        accountId: liqAcc.id,
        partnerId: null,
        label: `Pembayaran Langsung — ${report.reportNumber}`,
        debit: 0,
        credit: totalAmount,
      });
    }

    const jeRes = await createAndPostJournalEntryInTx(tx, {
      companyId: input.companyId,
      journalId: null,
      entryDate: accountingDate,
      ref: report.reportNumber,
      sourceDocType: paymentMode === 'company_account' ? 'expense_report_payment' : 'expense_report',
      sourceDocId: report.id,
      notes: `Import ${externalSource}:${externalId} — ${report.name}`,
      actorUserId: input.actorUserId,
      autoPost: true,
      lines: jeLines,
    });
    journalEntry = jeRes.entry;

    const paymentInputs =
      input.payments && input.payments.length > 0
        ? input.payments
        : input.targetState === 'done'
          ? [
              {
                amount: totalAmount,
                paymentDate: accountingDate,
                paymentMethod: 'bank' as const,
                liquidityAccountCode: '11120004',
              },
            ]
          : [];

    for (const p of paymentInputs) {
      const pDate = parseValidDate(p.paymentDate);
      await assertFiscalPeriodOrAppError(tx, input.companyId, pDate);
      const pAmt = Math.round(Number(p.amount || 0));
      if (pAmt <= 0) {
        throw appError('err.expenses.paymentAmountInvalid', undefined, 'Nominal pembayaran tidak valid.', { status: 400 });
      }
      const liqCode = p.liquidityAccountCode?.trim() || (p.paymentMethod === 'cash' ? '11110001' : '11120004');
      const liqAcc = coaByCode.get(liqCode);
      if (!liqAcc) {
        throw appError(
          'err.expenses.importMissingCoaAccount',
          { code: liqCode },
          `Akun COA "${liqCode}" tidak ditemukan pada perusahaan aktif (impor tidak membuat akun secara otomatis).`,
          { status: 400 }
        );
      }

      const pYear = Number(pDate.slice(0, 4)) || new Date().getFullYear();
      const payNumber = p.paymentNumber?.trim() || (await getNextCompanySequence(tx, input.companyId, 'PAY', pYear));

      const [createdPay] = await tx
        .insert(payments)
        .values({
          companyId: input.companyId,
          paymentNumber: payNumber,
          paymentType: 'outbound',
          paymentMethod: p.paymentMethod || 'bank',
          partnerId: null,
          journalId: null,
          coaAccountId: liqAcc.id,
          invoiceId: null,
          expenseReportId: report.id,
          amount: pAmt,
          paymentDate: pDate,
          reference: p.reference || report.reportNumber,
          notes: p.notes || `Import payment ${externalSource}:${externalId}`,
          state: 'posted',
          createdByUserId: input.actorUserId,
        })
        .returning();

      let payJeId = journalEntry.id;
      if (paymentMode === 'own_account') {
        const payJe = await createAndPostJournalEntryInTx(tx, {
          companyId: input.companyId,
          journalId: null,
          entryDate: pDate,
          ref: `${payNumber} · ${report.reportNumber}`,
          sourceDocType: 'expense_report_payment',
          sourceDocId: createdPay.id,
          notes: `Import reimbursement ${externalSource}:${externalId}`,
          actorUserId: input.actorUserId,
          autoPost: true,
          lines: [
            {
              accountId: payableAcc!.id,
              partnerId: null,
              label: `Pelunasan Hutang ke Karyawan — ${report.reportNumber}`,
              debit: pAmt,
              credit: 0,
            },
            {
              accountId: liqAcc.id,
              partnerId: null,
              label: `Pengeluaran Reimbursement ${payNumber}`,
              debit: 0,
              credit: pAmt,
            },
          ],
        });
        payJeId = payJe.entry.id;
      }

      await tx.update(payments).set({ journalEntryId: payJeId }).where(eq(payments.id, createdPay.id));
      lastPaymentId = createdPay.id;
      totalPaid += pAmt;
    }

    await tx
      .update(expenseReports)
      .set({ journalEntryId: journalEntry.id, paymentId: lastPaymentId })
      .where(eq(expenseReports.id, report.id));

    await tx
      .update(expenses)
      .set({ journalEntryId: journalEntry.id, paymentId: lastPaymentId })
      .where(and(eq(expenses.companyId, input.companyId), eq(expenses.reportId, report.id)));
  }

  await logReportMessage(tx, {
    companyId: input.companyId,
    reportId: report.id,
    userId: input.actorUserId,
    type: 'tracking',
    body: `${report.reportNumber} (${externalSource}:${externalId})`,
    tracking: {
      code: 'exp.rpt.msg.imported',
      number: report.reportNumber,
      source: externalSource,
      externalId,
    },
  });

  const paymentStatus = computeExpenseReportPaymentStatus(totalAmount, totalPaid);
  return {
    skipped: false,
    report: { ...report, journalEntryId: journalEntry?.id ?? null, paymentId: lastPaymentId },
    expenses: insertedExpenses,
    journalEntry,
    paymentStatus,
    state: computeExpenseReportState(
      { ...report, journalEntryId: journalEntry?.id ?? null, reversalEntryId: null },
      paymentStatus
    ),
  };
}

// ============================================================================
// EXPRESS ROUTER: /api/expense-reports
// ============================================================================
export function createExpenseReportsRouter(): Router {
  const router = Router();
  router.use(requireAuth, requireCompanyContext());

  // 3-box Odoo KPI strip: to_report, under_validation, to_be_reimbursed
  router.get(
    '/kpi',
    ANY_EXPENSE_READ,
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const scope = String(req.query.scope || 'my');
        const allScope = scope === 'all' && canActorSeeAllExpenses(actor);

        const [unreportedRows, reportRows, reportLines] = await runDbTasks([
          () =>
            db
              .select({
                employeeUserId: expenses.employeeUserId,
                totalAmount: expenses.totalAmount,
                approvalState: expenses.approvalState,
                journalEntryId: expenses.journalEntryId,
                reversalEntryId: expenses.reversalEntryId,
                paymentId: expenses.paymentId,
              })
              .from(expenses)
              .where(
                and(
                  eq(expenses.companyId, actor.companyId),
                  sql`${expenses.reportId} IS NULL`
                )
              ),
          () =>
            db
              .select()
              .from(expenseReports)
              .where(eq(expenseReports.companyId, actor.companyId)),
          () =>
            db
              .select({ reportId: expenses.reportId, totalAmount: expenses.totalAmount })
              .from(expenses)
              .where(
                and(
                  eq(expenses.companyId, actor.companyId),
                  sql`${expenses.reportId} IS NOT NULL`
                )
              ),
        ]);

        const scopedUnreported = allScope
          ? unreportedRows
          : unreportedRows.filter((r) => r.employeeUserId === actor.userId);
        const scopedReports = allScope
          ? reportRows
          : reportRows.filter((r) => r.employeeUserId === actor.userId);

        const lineTotals = new Map<number, number>();
        for (const l of reportLines) {
          if (!l.reportId) continue;
          lineTotals.set(l.reportId, (lineTotals.get(l.reportId) ?? 0) + Math.round(Number(l.totalAmount || 0)));
        }
        const payTotals = await getPostedPaymentTotalsByReport(db, actor.companyId, scopedReports);

        const toReport = { count: 0, totalAmount: 0 };
        for (const r of scopedUnreported) {
          const st = computeExpenseState(r);
          if (st === 'draft') {
            toReport.count += 1;
            toReport.totalAmount += Math.round(Number(r.totalAmount || 0));
          }
        }

        const underValidation = { count: 0, totalAmount: 0 };
        const toBeReimbursed = { count: 0, totalAmount: 0 };

        for (const r of scopedReports) {
          const total = lineTotals.get(r.id) ?? 0;
          const paid = payTotals.get(r.id) ?? 0;
          const pStatus = computeExpenseReportPaymentStatus(total, paid);
          const st = computeExpenseReportState(r, pStatus);
          if (st === 'submitted' || st === 'approved') {
            underValidation.count += 1;
            underValidation.totalAmount += total;
          } else if (st === 'posted' && pStatus !== 'paid') {
            toBeReimbursed.count += 1;
            toBeReimbursed.totalAmount += Math.max(0, total - paid);
          }
        }

        return res.json({ toReport, underValidation, toBeReimbursed });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.fetchFailed', 'Gagal memuat ringkasan laporan biaya.');
      }
    })
  );

  // LIST REPORTS (with left-facet status counts & footer total)
  router.get(
    '/',
    ANY_EXPENSE_READ,
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const scope = String(req.query.scope || 'all');
        const stateFilter = String(req.query.state || '').trim();
        const paymentStatusFilter = String(req.query.paymentStatus || '').trim();
        const employeeUserId = parsePositiveInt(req.query.employeeUserId);
        const search = String(req.query.search || '').trim().toLowerCase();
        const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim().slice(0, 10) : '';
        const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim().slice(0, 10) : '';
        const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 200));
        const offset = Math.max(0, Number(req.query.offset) || 0);

        const conds = [eq(expenseReports.companyId, actor.companyId)];
        if (employeeUserId) conds.push(eq(expenseReports.employeeUserId, employeeUserId));

        const [rawReports, lineAgg, userRows, teamList] = await runDbTasks([
          () =>
            db
              .select()
              .from(expenseReports)
              .where(and(...conds))
              .orderBy(desc(expenseReports.accountingDate), desc(expenseReports.id)),
          () =>
            db
              .select({
                reportId: expenses.reportId,
                lineCount: sql<number>`COUNT(*)::int`,
                totalAmount: sql<number>`COALESCE(SUM(${expenses.totalAmount}), 0)::int`,
                paymentMode: sql<string>`MAX(${expenses.paymentMode})`,
              })
              .from(expenses)
              .where(and(eq(expenses.companyId, actor.companyId), sql`${expenses.reportId} IS NOT NULL`))
              .groupBy(expenses.reportId),
          () =>
            db
              .select({ id: users.id, displayName: users.displayName, email: users.email })
              .from(users)
              .innerJoin(userCompanies, eq(userCompanies.userId, users.id))
              .where(eq(userCompanies.companyId, actor.companyId)),
          () =>
            actor.canApproveTeam
              ? getTeamEmployeeIdsForApprover(db, actor.companyId, actor.userId)
              : Promise.resolve([] as number[]),
        ]);

        const teamIds = new Set(teamList);
        const userMap = new Map(userRows.map((u) => [u.id, u.displayName || u.email]));
        const aggMap = new Map(
          lineAgg
            .filter((a) => a.reportId !== null)
            .map((a) => [a.reportId!, a])
        );
        const payTotals = await getPostedPaymentTotalsByReport(db, actor.companyId, rawReports);

        const visible = rawReports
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
          .map((r) => {
            const agg = aggMap.get(r.id);
            const totalAmount = agg ? Number(agg.totalAmount || 0) : 0;
            const paidAmount = payTotals.get(r.id) ?? 0;
            const paymentStatus = computeExpenseReportPaymentStatus(totalAmount, paidAmount);
            const state = computeExpenseReportState(r, paymentStatus);
            return {
              ...r,
              employeeName: userMap.get(r.employeeUserId) ?? `User #${r.employeeUserId}`,
              approverName: r.approverUserId ? userMap.get(r.approverUserId) ?? null : null,
              lineCount: agg ? Number(agg.lineCount || 0) : 0,
              paymentMode: (agg?.paymentMode || 'own_account') as ExpensePaymentMode,
              totalAmount,
              paidAmount,
              remainingAmount: Math.max(0, totalAmount - paidAmount),
              paymentStatus,
              state,
            };
          });

        const byScope = scope === 'my' ? visible.filter((r) => r.employeeUserId === actor.userId) : visible;

        const statusCounts: Record<ComputedExpenseReportState, number> = {
          draft: 0,
          submitted: 0,
          approved: 0,
          posted: 0,
          done: 0,
          refused: 0,
        };
        for (const r of byScope) {
          statusCounts[r.state] += 1;
        }

        let filtered = byScope;
        if (stateFilter) {
          filtered = filtered.filter((r) => r.state === stateFilter);
        }
        if (paymentStatusFilter) {
          filtered = filtered.filter((r) => r.paymentStatus === paymentStatusFilter);
        }
        if (dateFrom && DATE_RE.test(dateFrom)) {
          filtered = filtered.filter((r) => (r.accountingDate || '') >= dateFrom);
        }
        if (dateTo && DATE_RE.test(dateTo)) {
          filtered = filtered.filter((r) => (r.accountingDate || '') <= dateTo);
        }
        if (search) {
          filtered = filtered.filter(
            (r) =>
              r.reportNumber.toLowerCase().includes(search) ||
              r.name.toLowerCase().includes(search) ||
              r.employeeName.toLowerCase().includes(search)
          );
        }

        const total = filtered.length;
        const sumAmount = filtered.reduce((s, r) => s + r.totalAmount, 0);
        const sumPaidAmount = filtered.reduce((s, r) => s + r.paidAmount, 0);
        const items = filtered.slice(offset, offset + limit);

        return res.json({
          items,
          total,
          sumAmount,
          sumPaidAmount,
          statusCounts,
          limit,
          offset,
        });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.fetchFailed', 'Gagal memuat daftar laporan biaya.');
      }
    })
  );

  // CREATE REPORT FROM EXPENSE LINES
  router.post(
    '/',
    requireAnyPermission([
      { module: 'expenses', action: 'create_report' },
      { module: 'expenses', action: 'create' },
    ]),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const expenseIds = Array.isArray(req.body?.expenseIds)
          ? req.body.expenseIds.map((x: unknown) => Number(x))
          : [];
        const result = await db.transaction((tx) =>
          createExpenseReportInTx(tx, actor, {
            expenseIds,
            name: req.body?.name,
            accountingDate: req.body?.accountingDate,
          })
        );
        return res.status(201).json(result);
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal membuat laporan biaya.');
      }
    })
  );

  // DETAIL REPORT
  router.get(
    '/:id',
    ANY_EXPENSE_READ,
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID laporan biaya tidak valid.', { status: 400 });

        const [report] = await db
          .select()
          .from(expenseReports)
          .where(and(eq(expenseReports.id, id), eq(expenseReports.companyId, actor.companyId)))
          .limit(1);
        if (!report) throw appError('err.expenses.reportNotFound', undefined, 'Laporan biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });

        const teamList = actor.canApproveTeam
          ? await getTeamEmployeeIdsForApprover(db, actor.companyId, actor.userId)
          : [];
        assertReportReadAccess(actor, report, new Set(teamList));

        const [lines, catRows, userRows, messages, reportPayments, jeRows, attachCounts] = await runDbTasks([
          () =>
            db
              .select()
              .from(expenses)
              .where(and(eq(expenses.companyId, actor.companyId), eq(expenses.reportId, report.id)))
              .orderBy(asc(expenses.expenseDate), asc(expenses.id)),
          () =>
            db
              .select()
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
              .select({
                id: expenseReportMessages.id,
                companyId: expenseReportMessages.companyId,
                reportId: expenseReportMessages.reportId,
                userId: expenseReportMessages.userId,
                type: expenseReportMessages.type,
                body: expenseReportMessages.body,
                trackingJson: expenseReportMessages.trackingJson,
                createdAt: expenseReportMessages.createdAt,
              })
              .from(expenseReportMessages)
              .where(and(eq(expenseReportMessages.reportId, report.id), eq(expenseReportMessages.companyId, actor.companyId)))
              .orderBy(desc(expenseReportMessages.createdAt)),
          () =>
            db
              .select()
              .from(payments)
              .where(
                and(
                  eq(payments.companyId, actor.companyId),
                  report.paymentId
                    ? or(eq(payments.expenseReportId, report.id), eq(payments.id, report.paymentId))
                    : eq(payments.expenseReportId, report.id)
                )
              )
              .orderBy(desc(payments.paymentDate), desc(payments.id)),
          () =>
            report.journalEntryId
              ? db
                  .select()
                  .from(journalEntries)
                  .where(and(eq(journalEntries.id, report.journalEntryId), eq(journalEntries.companyId, actor.companyId)))
                  .limit(1)
              : Promise.resolve([]),
          () =>
            db
              .select({ expenseId: expenseAttachments.expenseId, cnt: sql<number>`COUNT(*)::int` })
              .from(expenseAttachments)
              .where(eq(expenseAttachments.companyId, actor.companyId))
              .groupBy(expenseAttachments.expenseId),
        ]);

        const coaRows = await db
          .select({ id: chartOfAccounts.id, code: chartOfAccounts.code, name: chartOfAccounts.name })
          .from(chartOfAccounts)
          .where(eq(chartOfAccounts.companyId, actor.companyId));
        const coaMap = new Map(coaRows.map((a) => [a.id, a]));
        const catMap = new Map(catRows.map((c) => [c.id, c]));
        const userMap = new Map(userRows.map((u) => [u.id, u.displayName || u.email]));
        const attachMap = new Map(attachCounts.map((a) => [a.expenseId, a.cnt]));

        const totalAmount = lines.reduce((s, r) => s + Math.round(Number(r.totalAmount || 0)), 0);
        const totalTaxAmount = lines.reduce((s, r) => s + Math.round(Number(r.taxAmount || 0)), 0);
        const postedPaidAmount = reportPayments
          .filter((p) => p.state === 'posted')
          .reduce((s, p) => s + Math.round(Number(p.amount || 0)), 0);
        const paymentStatus = computeExpenseReportPaymentStatus(totalAmount, postedPaidAmount);
        const state = computeExpenseReportState(report, paymentStatus);

        const journalEntry = jeRows[0] ?? null;
        const jeItems = journalEntry
          ? await db
              .select()
              .from(journalItems)
              .where(and(eq(journalItems.journalEntryId, journalEntry.id), eq(journalItems.companyId, actor.companyId)))
              .orderBy(asc(journalItems.id))
          : [];

        const duplicatesByLine: Record<number, Awaited<ReturnType<typeof findDuplicateExpenses>>> = {};
        for (const l of lines) {
          const dups = await findDuplicateExpenses(db, actor.companyId, l);
          if (dups.length > 0) duplicatesByLine[l.id] = dups;
        }

        return res.json({
          report: {
            ...report,
            employeeName: userMap.get(report.employeeUserId) ?? `User #${report.employeeUserId}`,
            approverName: report.approverUserId ? userMap.get(report.approverUserId) ?? null : null,
            paymentMode: (lines[0]?.paymentMode || 'own_account') as ExpensePaymentMode,
            lineCount: lines.length,
            totalAmount,
            totalTaxAmount,
            untaxedAmount: totalAmount - totalTaxAmount,
            paidAmount: postedPaidAmount,
            remainingAmount: Math.max(0, totalAmount - postedPaidAmount),
            paymentStatus,
            state,
          },
          lines: lines.map((l) => {
            const cat = catMap.get(l.categoryId);
            const acc = cat ? coaMap.get(cat.expenseAccountId) : null;
            return {
              ...l,
              state,
              categoryName: cat?.name ?? null,
              accountCode: acc?.code ?? null,
              accountName: acc?.name ?? null,
              attachmentCount: attachMap.get(l.id) ?? 0,
              duplicateCount: duplicatesByLine[l.id]?.length ?? 0,
            };
          }),
          payments: reportPayments,
          journalEntry: journalEntry ? { ...journalEntry, items: jeItems } : null,
          messages: messages.map((m) => ({
            ...m,
            authorName: m.userId ? userMap.get(m.userId) ?? null : null,
          })),
          duplicatesByLine,
        });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.fetchFailed', 'Gagal memuat detail laporan biaya.');
      }
    })
  );

  // UPDATE REPORT HEADER (draft only)
  router.patch(
    '/:id',
    requireAnyPermission([
      { module: 'expenses', action: 'create_report' },
      { module: 'expenses', action: 'create' },
    ]),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID laporan biaya tidak valid.', { status: 400 });

        const updated = await db.transaction(async (tx) => {
          const [report] = await tx
            .select()
            .from(expenseReports)
            .where(and(eq(expenseReports.id, id), eq(expenseReports.companyId, actor.companyId)))
            .for('update');
          if (!report) throw appError('err.expenses.reportNotFound', undefined, 'Laporan biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
          if (report.employeeUserId !== actor.userId && !canActorSeeAllExpenses(actor)) {
            throw appError('err.expenses.forbiddenRecord', undefined, 'Anda tidak memiliki akses ke laporan biaya ini.', { status: 403 });
          }
          if (computeExpenseReportState(report, 'not_paid') !== 'draft') {
            throw appError('err.expenses.reportOnlyDraftEditable', undefined, 'Hanya laporan biaya berstatus Draft yang dapat diubah.', { status: 400 });
          }

          const nextName =
            req.body?.name !== undefined ? String(req.body.name || '').trim().slice(0, 240) : report.name;
          if (!nextName) {
            throw appError('err.expenses.reportNameRequired', undefined, 'Nama laporan biaya wajib diisi.', { status: 400 });
          }
          const nextDate =
            req.body?.accountingDate !== undefined && req.body?.accountingDate !== null && req.body?.accountingDate !== ''
              ? parseValidDate(req.body.accountingDate)
              : report.accountingDate;

          const [saved] = await tx
            .update(expenseReports)
            .set({ name: nextName, accountingDate: nextDate, updatedAt: new Date() })
            .where(eq(expenseReports.id, report.id))
            .returning();
          return saved;
        });

        return res.json({ report: updated });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal memperbarui laporan biaya.');
      }
    })
  );

  // DELETE REPORT (draft or refused; detaches expenses without deleting them)
  router.delete(
    '/:id',
    requireAnyPermission([
      { module: 'expenses', action: 'create_report' },
      { module: 'expenses', action: 'create' },
    ]),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID laporan biaya tidak valid.', { status: 400 });

        await db.transaction(async (tx) => {
          const [report] = await tx
            .select()
            .from(expenseReports)
            .where(and(eq(expenseReports.id, id), eq(expenseReports.companyId, actor.companyId)))
            .for('update');
          if (!report) throw appError('err.expenses.reportNotFound', undefined, 'Laporan biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });
          if (report.employeeUserId !== actor.userId && !actor.isAdmin && !actor.canConfigure) {
            throw appError('err.expenses.forbiddenRecord', undefined, 'Anda tidak memiliki akses ke laporan biaya ini.', { status: 403 });
          }
          const st = computeExpenseReportState(report, 'not_paid');
          if (st !== 'draft' && st !== 'refused') {
            throw appError(
              'err.expenses.reportOnlyDraftOrRefusedDeletable',
              undefined,
              'Hanya laporan biaya berstatus Draft atau Ditolak yang dapat dihapus.',
              { status: 400 }
            );
          }
          await tx
            .update(expenses)
            .set({ reportId: null, updatedAt: new Date() })
            .where(and(eq(expenses.companyId, actor.companyId), eq(expenses.reportId, report.id)));
          await tx
            .delete(expenseReports)
            .where(and(eq(expenseReports.id, report.id), eq(expenseReports.companyId, actor.companyId)));
        });

        return res.json({ ok: true, deletedId: id });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal menghapus laporan biaya.');
      }
    })
  );

  // WORKFLOW TRANSITIONS
  router.post(
    '/:id/submit',
    requirePermission('expenses', 'submit'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID laporan biaya tidak valid.', { status: 400 });
        const result = await db.transaction((tx) => submitExpenseReportInTx(tx, actor, id));
        return res.json(result);
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal mengajukan laporan biaya.');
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
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID laporan biaya tidak valid.', { status: 400 });
        const result = await db.transaction((tx) =>
          approveExpenseReportInTx(tx, actor, id, { confirmDuplicate: req.body?.confirmDuplicate === true })
        );
        return res.json(result);
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal menyetujui laporan biaya.');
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
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID laporan biaya tidak valid.', { status: 400 });
        const result = await db.transaction((tx) => refuseExpenseReportInTx(tx, actor, id, req.body?.reason));
        return res.json(result);
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal menolak laporan biaya.');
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
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID laporan biaya tidak valid.', { status: 400 });
        const result = await db.transaction((tx) =>
          resetExpenseReportInTx(tx, actor, id, {
            entryDate: req.body?.entryDate,
            reason: req.body?.reason,
          })
        );
        return res.json(result);
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal mereset laporan biaya.');
      }
    })
  );

  router.post(
    '/:id/post',
    requirePermission('expenses', 'post'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID laporan biaya tidak valid.', { status: 400 });
        const result = await db.transaction((tx) =>
          postExpenseReportInTx(tx, actor, id, {
            entryDate: req.body?.entryDate,
            paymentMethod: req.body?.paymentMethod,
            journalId: parsePositiveInt(req.body?.journalId),
          })
        );
        return res.json(result);
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.postFailed', 'Gagal memposting jurnal laporan biaya.');
      }
    })
  );

  router.post(
    '/:id/pay',
    requirePermission('expenses', 'pay'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID laporan biaya tidak valid.', { status: 400 });
        const result = await db.transaction((tx) =>
          payExpenseReportInTx(tx, actor, id, {
            amount:
              req.body?.amount !== undefined && req.body?.amount !== null && req.body?.amount !== ''
                ? Number(req.body.amount)
                : undefined,
            paymentDate: req.body?.paymentDate,
            paymentMethod: req.body?.paymentMethod,
            journalId: parsePositiveInt(req.body?.journalId),
            reference: req.body?.reference,
            notes: req.body?.notes,
          })
        );
        return res.json(result);
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.payFailed', 'Gagal memproses pembayaran laporan biaya.');
      }
    })
  );

  // REPORT CHATTER MESSAGES
  router.get(
    '/:id/messages',
    ANY_EXPENSE_READ,
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const actor = buildActor(req);
        const id = parsePositiveInt(req.params.id);
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID laporan biaya tidak valid.', { status: 400 });

        const [report] = await db
          .select()
          .from(expenseReports)
          .where(and(eq(expenseReports.id, id), eq(expenseReports.companyId, actor.companyId)))
          .limit(1);
        if (!report) throw appError('err.expenses.reportNotFound', undefined, 'Laporan biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });

        const teamList = actor.canApproveTeam
          ? await getTeamEmployeeIdsForApprover(db, actor.companyId, actor.userId)
          : [];
        assertReportReadAccess(actor, report, new Set(teamList));

        const rows = await db
          .select({
            id: expenseReportMessages.id,
            companyId: expenseReportMessages.companyId,
            reportId: expenseReportMessages.reportId,
            userId: expenseReportMessages.userId,
            type: expenseReportMessages.type,
            body: expenseReportMessages.body,
            trackingJson: expenseReportMessages.trackingJson,
            createdAt: expenseReportMessages.createdAt,
            authorName: users.displayName,
            authorEmail: users.email,
          })
          .from(expenseReportMessages)
          .leftJoin(users, eq(expenseReportMessages.userId, users.id))
          .where(and(eq(expenseReportMessages.reportId, id), eq(expenseReportMessages.companyId, actor.companyId)))
          .orderBy(desc(expenseReportMessages.createdAt));

        return res.json({ messages: rows });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.fetchFailed', 'Gagal memuat pesan laporan biaya.');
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
        if (!id) throw appError('err.expenses.invalidId', undefined, 'ID laporan biaya tidak valid.', { status: 400 });

        const type = String(req.body?.type || 'note');
        if (type !== 'message' && type !== 'note' && type !== 'activity') {
          throw appError('err.expenses.invalidMessageType', undefined, 'Tipe pesan chatter tidak valid.', { status: 400 });
        }
        const body = String(req.body?.body || '').trim().slice(0, 4000);
        if (!body) {
          throw appError('err.expenses.messageBodyRequired', undefined, 'Isi pesan chatter wajib diisi.', { status: 400 });
        }

        const [report] = await db
          .select()
          .from(expenseReports)
          .where(and(eq(expenseReports.id, id), eq(expenseReports.companyId, actor.companyId)))
          .limit(1);
        if (!report) throw appError('err.expenses.reportNotFound', undefined, 'Laporan biaya tidak ditemukan pada perusahaan aktif.', { status: 404 });

        const teamList = actor.canApproveTeam
          ? await getTeamEmployeeIdsForApprover(db, actor.companyId, actor.userId)
          : [];
        assertReportReadAccess(actor, report, new Set(teamList));

        const [created] = await db
          .insert(expenseReportMessages)
          .values({
            companyId: actor.companyId,
            reportId: id,
            userId: actor.userId,
            type,
            body,
          })
          .returning();

        return res.status(201).json({ message: created });
      } catch (error) {
        return handleExpenseError(res, error, 'err.expenses.saveFailed', 'Gagal mengirim pesan laporan biaya.');
      }
    })
  );

  return router;
}
