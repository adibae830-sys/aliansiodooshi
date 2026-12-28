import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { db, pool, runWithCompanyDbContext } from './src/db/index.ts';
import {
  chartOfAccounts,
  companies,
  expenseCategories,
  expenseReportMessages,
  expenseReports,
  expenses,
  journalEntries,
  journalItems,
  payments,
  userCompanies,
  users,
} from './src/db/schema.ts';
import {
  computeLineAmounts,
  createExpenseInTx,
  type ExpenseActor,
} from './src/server/expenses.ts';
import {
  approveExpenseReportInTx,
  computeExpenseReportPaymentStatus,
  computeExpenseReportState,
  createExpenseReportInTx,
  importExpenseReportHistoricalInTx,
  payExpenseReportInTx,
  postExpenseReportInTx,
  refuseExpenseReportInTx,
  submitExpenseReportInTx,
} from './src/server/expenseReports.ts';
import { AppError } from './src/server/errors.ts';

function read(rel: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
}

function assert(cond: boolean, label: string, detail?: string) {
  if (!cond) {
    console.error(`FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    process.exitCode = 1;
  } else {
    console.log(`PASS: ${label}`);
  }
}

async function expectAppError(
  fn: () => Promise<unknown>,
  expectedCode: string,
  label: string
): Promise<boolean> {
  try {
    await fn();
    assert(false, label, `Expected AppError(${expectedCode}) but succeeded`);
    return false;
  } catch (err) {
    if (err instanceof AppError && err.code === expectedCode) {
      assert(true, label);
      return true;
    }
    const detail =
      err instanceof AppError
        ? `Got AppError(${err.code}): ${err.message}`
        : `Got ${err instanceof Error ? err.message : String(err)}`;
    assert(false, label, detail);
    return false;
  }
}

function runStaticAndUnitChecks() {
  console.log('\n--- Static & Unit Checks (Tahap 5 Expense Reports) ---');

  // Payment status calculation
  assert(
    computeExpenseReportPaymentStatus(300000, 0) === 'not_paid',
    'ER-U1 payment status: 0 paid -> not_paid'
  );
  assert(
    computeExpenseReportPaymentStatus(300000, 100000) === 'partial',
    'ER-U2 payment status: 100k / 300k -> partial'
  );
  assert(
    computeExpenseReportPaymentStatus(300000, 300000) === 'paid',
    'ER-U3 payment status: 300k / 300k -> paid'
  );
  assert(
    computeExpenseReportPaymentStatus(300000, 350000) === 'paid',
    'ER-U4 payment status: overpaid clamps to paid'
  );

  // Computed report state
  assert(
    computeExpenseReportState({ approvalState: 'draft', journalEntryId: null, reversalEntryId: null }, 'not_paid') === 'draft',
    'ER-U5 report state: draft'
  );
  assert(
    computeExpenseReportState({ approvalState: 'submitted', journalEntryId: null, reversalEntryId: null }, 'not_paid') === 'submitted',
    'ER-U6 report state: submitted'
  );
  assert(
    computeExpenseReportState({ approvalState: 'approved', journalEntryId: null, reversalEntryId: null }, 'not_paid') === 'approved',
    'ER-U7 report state: approved'
  );
  assert(
    computeExpenseReportState({ approvalState: 'approved', journalEntryId: 10, reversalEntryId: null }, 'not_paid') === 'posted',
    'ER-U8 report state: journal posted & unpaid -> posted'
  );
  assert(
    computeExpenseReportState({ approvalState: 'approved', journalEntryId: 10, reversalEntryId: null }, 'partial') === 'posted',
    'ER-U9 report state: journal posted & partial -> posted'
  );
  assert(
    computeExpenseReportState({ approvalState: 'approved', journalEntryId: 10, reversalEntryId: null }, 'paid') === 'done',
    'ER-U10 report state: journal posted & paid -> done'
  );
  assert(
    computeExpenseReportState({ approvalState: 'draft', journalEntryId: 10, reversalEntryId: 11 }, 'not_paid') === 'draft',
    'ER-U11 report state: reversed resets to draft'
  );
  assert(
    computeExpenseReportState({ approvalState: 'refused', journalEntryId: null, reversalEntryId: null }, 'not_paid') === 'refused',
    'ER-U12 report state: refused'
  );

  // Tax-inclusive vs tax-exclusive math (must satisfy untaxed + tax === total)
  const incCases = [
    { total: 100000, rate: 11 },
    { total: 50000, rate: 11 },
    { total: 12345, rate: 11 },
    { total: 99999, rate: 12 },
  ];
  const incOk = incCases.every(({ total, rate }) => {
    const r = computeLineAmounts(1, total, rate, true);
    const expectedUntaxed = Math.round(total / (1 + rate / 100));
    const expectedTax = total - expectedUntaxed;
    return (
      r.totalAmount === total &&
      r.untaxedAmount === expectedUntaxed &&
      r.taxAmount === expectedTax &&
      r.untaxedAmount + r.taxAmount === r.totalAmount
    );
  });
  assert(incOk, 'ER-U13 tax-inclusive calculation preserves untaxed + tax === total');

  const exc = computeLineAmounts(1, 100000, 11, false);
  assert(
    exc.untaxedAmount === 100000 && exc.taxAmount === 11000 && exc.totalAmount === 111000,
    'ER-U14 tax-exclusive calculation adds tax on top of subtotal'
  );

  // Migration, bootstrap, server & UI static checks
  const mig027 = read('src/db/migrations/027_expense_reports.sql');
  assert(
    mig027.includes('expense_reports') &&
      mig027.includes('expense_report_messages') &&
      mig027.includes('external_source') &&
      mig027.includes('external_id') &&
      mig027.includes('expense_report_id') &&
      mig027.includes('ENABLE ROW LEVEL SECURITY') &&
      mig027.includes("CREATE UNIQUE INDEX IF NOT EXISTS") &&
      !mig027.toUpperCase().includes('DROP COLUMN'),
    'ER-S1 027_expense_reports.sql defines tables, RLS, external IDs, partial unique indexes, and keeps legacy columns'
  );

  const bootstrapSrc = read('src/db/bootstrap.ts');
  assert(
    bootstrapSrc.includes('027_expense_reports.sql'),
    'ER-S2 bootstrap.ts registers 027_expense_reports.sql'
  );

  const createAppSrc = read('src/server/createApp.ts');
  assert(
    createAppSrc.includes('/api/expense-reports'),
    'ER-S3 createApp.ts mounts /api/expense-reports router'
  );

  const rptSrc = read('src/server/expenseReports.ts');
  assert(
    !rptSrc.includes('createPaymentJournalInTx') &&
      rptSrc.includes('createAndPostJournalEntryInTx') &&
      rptSrc.includes('assertOpenFiscalPeriod') &&
      rptSrc.includes('reverseJournalEntry') &&
      rptSrc.includes('err.expenses.mixedPaymentMode') &&
      rptSrc.includes('err.expenses.importMissingCoaAccount') &&
      rptSrc.includes('exp.rpt.msg.'),
    'ER-S4 expenseReports.ts reuses accounting helpers, blocks mixed payment_mode, uses exp.rpt.msg.*, and rejects missing import COA'
  );

  const printSrc = read('src/lib/documentPrint.ts');
  const pdfSrc = read('src/lib/pdfDocuments.ts');
  assert(
    printSrc.includes("'expense_report'") &&
      pdfSrc.includes("'expense_report'") &&
      pdfSrc.includes('buildExpenseReportPayload'),
    'ER-S5 PDF Bukti Klaim supports report-level expense_report document type'
  );

  const appSrc = read('src/App.tsx');
  const viewSrc = read('src/components/odoo/OdooExpensesView.tsx');
  const listSrc = read('src/components/odoo/expenses/ExpenseReportsListView.tsx');
  const rptFormSrc = read('src/components/odoo/expenses/OdooExpenseReportFormSheet.tsx');
  const lineFormSrc = read('src/components/odoo/expenses/OdooExpenseFormSheet.tsx');
  assert(
    appSrc.includes('exp_my_group') &&
      appSrc.includes('Laporan Saya') &&
      appSrc.includes('Laporan Biaya') &&
      viewSrc.includes('/api/expense-reports/kpi') &&
      listSrc.includes('OdooListPage') &&
      listSrc.includes('OdooSearchBar') &&
      listSrc.includes('OdooExportDialog') &&
      listSrc.includes('useGroupedRows') &&
      rptFormSrc.includes('DocumentPdfActionGroup') &&
      rptFormSrc.includes('OdooExpenseChatter') &&
      lineFormSrc.includes('includedTaxes'),
    'ER-S6 UI reuses shared Odoo components, wires KPI strip, menus, tax-inclusive form, and report PDF/chatter'
  );
}

async function runLiveDbScenarios() {
  const hasDb = Boolean(
    process.env.DATABASE_URL ||
      process.env.POSTGRES_URL ||
      process.env.POSTGRES_PRISMA_URL ||
      process.env.SUPABASE_DB_URL
  );
  if (!hasDb) {
    console.log('\n[SKIP] Live PostgreSQL scenarios skipped (DATABASE_URL not set).');
    return;
  }

  console.log('\n--- Live DB Integration Scenarios (Tahap 5 Expense Reports) ---');
  const allCompanies = await db.select().from(companies).orderBy(companies.id).limit(2);
  if (allCompanies.length < 1) {
    console.log('[SKIP] No companies in database.');
    return;
  }

  const compA = allCompanies[0];
  const compB = allCompanies[1] ?? null;

  const compAMembers = await db
    .select({
      userId: userCompanies.userId,
      role: userCompanies.role,
    })
    .from(userCompanies)
    .innerJoin(users, eq(userCompanies.userId, users.id))
    .where(and(eq(userCompanies.companyId, compA.id), eq(userCompanies.isActive, true)))
    .limit(5);

  if (compAMembers.length === 0) {
    console.log('[SKIP] No active users in first company.');
    return;
  }

  const adminMember = compAMembers.find((m) => m.role === 'admin') ?? compAMembers[0];
  const empMember = compAMembers.find((m) => m.userId !== adminMember.userId) ?? adminMember;

  const makeActor = (userId: number, company: typeof compA, overrides?: Partial<ExpenseActor>): ExpenseActor => ({
    userId,
    companyId: company.id,
    companyCode: company.code,
    companyRole: company.companyRole,
    isAdmin: false,
    canViewOwn: true,
    canCreate: true,
    canCreateReport: true,
    canSubmit: true,
    canApproveTeam: false,
    canApproveAll: false,
    canPost: false,
    canPay: false,
    canConfigure: false,
    ...overrides,
  });

  const adminActor = makeActor(adminMember.userId, compA, {
    isAdmin: true,
    canApproveTeam: true,
    canApproveAll: true,
    canPost: true,
    canPay: true,
    canConfigure: true,
  });
  const nonAdminApprover = makeActor(empMember.userId, compA, {
    isAdmin: false,
    canApproveTeam: true,
    canApproveAll: true,
    canPost: true,
    canPay: true,
  });
  const empActor = makeActor(empMember.userId, compA);

  const createdReportIds: number[] = [];
  const createdExpenseIds: number[] = [];
  const createdJournalIds: number[] = [];
  const createdPaymentIds: number[] = [];
  let tempCatId: number | null = null;
  let origApprover: number | null | undefined;
  const runTag = `VER_ER_${Date.now()}`;
  const today = new Date().toISOString().slice(0, 10);

  const withCompanyTx = async <T,>(
    userId: number,
    companyId: number,
    fn: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<T>
  ): Promise<T> => {
    return runWithCompanyDbContext(
      {
        userId,
        activeCompanyId: companyId,
        allowedCompanyIds: [companyId],
        selectedCompanyIds: [companyId],
      },
      () => db.transaction(fn)
    );
  };

  try {
    // Prepare test category & deterministic approver for empMember
    const setup = await withCompanyTx(adminMember.userId, compA.id, async (tx) => {
      const [expAcc] = await tx
        .select()
        .from(chartOfAccounts)
        .where(and(eq(chartOfAccounts.companyId, compA.id), eq(chartOfAccounts.code, '61700010')))
        .limit(1);
      if (!expAcc) {
        throw new Error('COA 61700010 not found in company A. Run migrations first.');
      }
      const [payAcc] = await tx
        .select()
        .from(chartOfAccounts)
        .where(and(eq(chartOfAccounts.companyId, compA.id), eq(chartOfAccounts.code, '21410030')))
        .limit(1);
      if (!payAcc) {
        throw new Error('COA 21410030 not found in company A. Run migrations first.');
      }

      const [uc] = await tx
        .select({ approverId: userCompanies.expenseApproverUserId })
        .from(userCompanies)
        .where(and(eq(userCompanies.companyId, compA.id), eq(userCompanies.userId, empMember.userId)))
        .limit(1);
      origApprover = uc?.approverId ?? null;
      await tx
        .update(userCompanies)
        .set({ expenseApproverUserId: adminMember.userId })
        .where(and(eq(userCompanies.companyId, compA.id), eq(userCompanies.userId, empMember.userId)));

      const [cat] = await tx
        .insert(expenseCategories)
        .values({
          companyId: compA.id,
          name: `${runTag}_CAT`,
          expenseAccountId: expAcc.id,
          isActive: true,
        })
        .returning();
      tempCatId = cat.id;
      return { cat, expAcc, payAcc };
    });

    // ER-L1 & ER-L2: 3 own_account expenses -> 1 report -> 1 balanced journal -> partial then full payment
    const l1Result = await withCompanyTx(adminMember.userId, compA.id, async (tx) => {
      const e1 = await createExpenseInTx(tx, empActor, {
        description: `${runTag}_E1`,
        categoryId: setup.cat.id,
        expenseDate: today,
        quantity: 1,
        unitAmount: 100000,
        paymentMode: 'own_account',
      });
      const e2 = await createExpenseInTx(tx, empActor, {
        description: `${runTag}_E2`,
        categoryId: setup.cat.id,
        expenseDate: today,
        quantity: 1,
        unitAmount: 150000,
        paymentMode: 'own_account',
      });
      const e3 = await createExpenseInTx(tx, empActor, {
        description: `${runTag}_E3`,
        categoryId: setup.cat.id,
        expenseDate: today,
        quantity: 1,
        unitAmount: 50000,
        paymentMode: 'own_account',
      });
      createdExpenseIds.push(e1.id, e2.id, e3.id);

      const created = await createExpenseReportInTx(tx, empActor, {
        expenseIds: [e1.id, e2.id, e3.id],
        name: `${runTag}_RPT_OWN`,
        accountingDate: today,
      });
      createdReportIds.push(created.report.id);

      await submitExpenseReportInTx(tx, empActor, created.report.id);

      // ER-L4: Non-admin self-approve must fail
      if (empMember.userId !== adminMember.userId) {
        await expectAppError(
          () => approveExpenseReportInTx(tx, nonAdminApprover, created.report.id, { confirmDuplicate: true }),
          'err.expenses.cannotSelfApprove',
          'ER-L4 Non-admin employee cannot self-approve their own report'
        );
      } else {
        console.log('[INFO] ER-L4 skipped (only 1 user in company A).');
      }

      const approved = await approveExpenseReportInTx(tx, adminActor, created.report.id, {
        confirmDuplicate: true,
      });
      assert(approved.state === 'approved', 'ER-L1a Report approved');

      const posted = await postExpenseReportInTx(tx, adminActor, created.report.id, {
        entryDate: today,
      });
      createdJournalIds.push(posted.journalEntry.id);

      const jItems = await tx
        .select()
        .from(journalItems)
        .where(eq(journalItems.journalEntryId, posted.journalEntry.id));
      const totalDebit = jItems.reduce((s, it) => s + Number(it.debit || 0), 0);
      const totalCredit = jItems.reduce((s, it) => s + Number(it.credit || 0), 0);

      assert(
        posted.state === 'posted' &&
          posted.paymentStatus === 'not_paid' &&
          totalDebit === 300000 &&
          totalCredit === 300000 &&
          totalDebit === totalCredit,
        'ER-L1b 3 own_account expenses produce 1 balanced journal (Debit=Credit=300,000)',
        `state=${posted.state} debit=${totalDebit} credit=${totalCredit}`
      );

      // Partial payment (120,000 of 300,000)
      const partPay = await payExpenseReportInTx(tx, adminActor, created.report.id, {
        amount: 120000,
        paymentDate: today,
        paymentMethod: 'bank',
        reference: `${runTag}_PART`,
      });
      createdPaymentIds.push(partPay.payment.id);
      createdJournalIds.push(partPay.journalEntry.id);
      assert(
        partPay.paymentStatus === 'partial' &&
          partPay.state === 'posted' &&
          partPay.paidAmount === 120000 &&
          partPay.remainingAmount === 180000,
        'ER-L2a Partial payment sets paymentStatus=partial and keeps state=posted'
      );

      // Remaining payment (180,000 of 300,000)
      const fullPay = await payExpenseReportInTx(tx, adminActor, created.report.id, {
        amount: 180000,
        paymentDate: today,
        paymentMethod: 'bank',
        reference: `${runTag}_FULL`,
      });
      createdPaymentIds.push(fullPay.payment.id);
      createdJournalIds.push(fullPay.journalEntry.id);
      assert(
        fullPay.paymentStatus === 'paid' &&
          fullPay.state === 'done' &&
          fullPay.paidAmount === 300000 &&
          fullPay.remainingAmount === 0,
        'ER-L2b Final payment sets paymentStatus=paid and state=done'
      );

      return created.report.id;
    });

    // ER-L3: Mixed payment_mode rejected
    await withCompanyTx(adminMember.userId, compA.id, async (tx) => {
      const m1 = await createExpenseInTx(tx, empActor, {
        description: `${runTag}_MIX1`,
        categoryId: setup.cat.id,
        expenseDate: today,
        quantity: 1,
        unitAmount: 40000,
        paymentMode: 'own_account',
      });
      const m2 = await createExpenseInTx(tx, empActor, {
        description: `${runTag}_MIX2`,
        categoryId: setup.cat.id,
        expenseDate: today,
        quantity: 1,
        unitAmount: 60000,
        paymentMode: 'company_account',
      });
      createdExpenseIds.push(m1.id, m2.id);

      await expectAppError(
        () =>
          createExpenseReportInTx(tx, empActor, {
            expenseIds: [m1.id, m2.id],
            name: `${runTag}_MIX_BAD`,
            accountingDate: today,
          }),
        'err.expenses.mixedPaymentMode',
        'ER-L3 Mixed payment_mode in one report is rejected'
      );

      // ER-L5: company_account report directly becomes done when posted
      const compRpt = await createExpenseReportInTx(tx, empActor, {
        expenseIds: [m2.id],
        name: `${runTag}_RPT_COMP`,
        accountingDate: today,
      });
      createdReportIds.push(compRpt.report.id);

      await submitExpenseReportInTx(tx, empActor, compRpt.report.id);
      await approveExpenseReportInTx(tx, adminActor, compRpt.report.id, { confirmDuplicate: true });
      const compPosted = await postExpenseReportInTx(tx, adminActor, compRpt.report.id, {
        entryDate: today,
        paymentMethod: 'bank',
      });
      createdJournalIds.push(compPosted.journalEntry.id);
      if (compPosted.payment) createdPaymentIds.push(compPosted.payment.id);
      assert(
        compPosted.state === 'done' && compPosted.paymentStatus === 'paid' && Boolean(compPosted.payment),
        'ER-L5 company_account report transitions directly to done upon posting'
      );

      // Refuse flow sanity check on a single line report
      const refRpt = await createExpenseReportInTx(tx, empActor, {
        expenseIds: [m1.id],
        name: `${runTag}_RPT_REF`,
        accountingDate: today,
      });
      createdReportIds.push(refRpt.report.id);
      await submitExpenseReportInTx(tx, empActor, refRpt.report.id);
      const refused = await refuseExpenseReportInTx(tx, adminActor, refRpt.report.id, 'Struk buram');
      assert(refused.state === 'refused', 'ER-L5b Refuse transitions report to refused');
    });

    // ER-L6: Backfill integrity check on existing linked legacy expenses
    await withCompanyTx(adminMember.userId, compA.id, async (tx) => {
      const linked = await tx
        .select({
          id: expenses.id,
          reportId: expenses.reportId,
          approvalState: expenses.approvalState,
        })
        .from(expenses)
        .where(and(eq(expenses.companyId, compA.id), isNotNull(expenses.reportId)))
        .limit(50);

      let consistent = true;
      for (const row of linked) {
        if (!row.reportId) continue;
        const [rpt] = await tx
          .select()
          .from(expenseReports)
          .where(eq(expenseReports.id, row.reportId))
          .limit(1);
        if (!rpt || rpt.companyId !== compA.id) {
          consistent = false;
          break;
        }
      }
      assert(consistent, 'ER-L6 Backfilled / linked expenses point to valid same-company reports');
    });

    // ER-L7: Cross-company RLS isolation
    if (compB) {
      const crossRows = await withCompanyTx(adminMember.userId, compB.id, async (tx) => {
        return tx
          .select()
          .from(expenseReports)
          .where(eq(expenseReports.id, l1Result));
      });
      assert(crossRows.length === 0, 'ER-L7 Cross-company RLS blocks company B from seeing company A report');
    } else {
      console.log('[INFO] ER-L7 skipped (only 1 company in DB).');
    }

    // ER-L8: Historical import helper idempotency (run 2x -> no duplicates)
    const impExtId = `${runTag}_ODOO_SHEET_1`;
    const impPayload = {
      companyId: compA.id,
      actorUserId: adminMember.userId,
      externalSource: 'odoo_verify',
      externalId: impExtId,
      reportNumber: `EXR/IMP/${runTag.slice(-6)}`,
      name: `${runTag}_IMPORTED`,
      employeeUserId: empMember.userId,
      approverUserId: adminMember.userId,
      accountingDate: today,
      targetState: 'done' as const,
      payableAccountCode: '21410030',
      lines: [
        {
          externalId: `${impExtId}_L1`,
          expenseNumber: `EXP/IMP/${runTag.slice(-6)}/1`,
          description: `${runTag}_IMP_LINE_1`,
          categoryId: setup.cat.id,
          expenseAccountCode: '61700010',
          expenseDate: today,
          quantity: 1,
          unitAmount: 75000,
          paymentMode: 'own_account' as const,
        },
      ],
      payments: [
        {
          amount: 75000,
          paymentDate: today,
          paymentMethod: 'bank' as const,
          reference: `${runTag}_IMP_PAY`,
        },
      ],
    };

    await withCompanyTx(adminMember.userId, compA.id, async (tx) => {
      const imp1 = await importExpenseReportHistoricalInTx(tx, impPayload);
      createdReportIds.push(imp1.report.id);
      if (imp1.journalEntry?.id) createdJournalIds.push(imp1.journalEntry.id);
      if (Array.isArray(imp1.expenses)) {
        for (const ex of imp1.expenses) createdExpenseIds.push(ex.id);
      }
      const impPayments = await tx
        .select({ id: payments.id, journalEntryId: payments.journalEntryId })
        .from(payments)
        .where(eq(payments.expenseReportId, imp1.report.id));
      for (const p of impPayments) {
        createdPaymentIds.push(p.id);
        if (p.journalEntryId) createdJournalIds.push(p.journalEntryId);
      }

      const imp2 = await importExpenseReportHistoricalInTx(tx, impPayload);
      const dupCheck = await tx
        .select()
        .from(expenseReports)
        .where(
          and(
            eq(expenseReports.companyId, compA.id),
            eq(expenseReports.externalSource, 'odoo_verify'),
            eq(expenseReports.externalId, impExtId)
          )
        );
      assert(
        imp1.skipped === false &&
          imp2.skipped === true &&
          imp2.report.id === imp1.report.id &&
          dupCheck.length === 1,
        'ER-L8 Historical import helper is idempotent across repeated runs'
      );
    });
  } finally {
    // Clean up temporary test artifacts
    await withCompanyTx(adminMember.userId, compA.id, async (tx) => {
      if (createdExpenseIds.length > 0) {
        await tx.delete(expenses).where(inArray(expenses.id, createdExpenseIds));
      }
      if (createdPaymentIds.length > 0) {
        await tx.delete(payments).where(inArray(payments.id, createdPaymentIds));
      }
      if (createdReportIds.length > 0) {
        await tx
          .delete(expenseReportMessages)
          .where(inArray(expenseReportMessages.reportId, createdReportIds));
        await tx.delete(expenseReports).where(inArray(expenseReports.id, createdReportIds));
      }
      if (createdJournalIds.length > 0) {
        await tx.delete(journalItems).where(inArray(journalItems.journalEntryId, createdJournalIds));
        await tx.delete(journalEntries).where(inArray(journalEntries.id, createdJournalIds));
      }
      if (tempCatId) {
        await tx.delete(expenseCategories).where(eq(expenseCategories.id, tempCatId));
      }
      if (origApprover !== undefined) {
        await tx
          .update(userCompanies)
          .set({ expenseApproverUserId: origApprover })
          .where(and(eq(userCompanies.companyId, compA.id), eq(userCompanies.userId, empMember.userId)));
      }
    }).catch((cleanupErr) => {
      console.error('Cleanup warning:', cleanupErr);
    });
  }
}

async function main() {
  try {
    runStaticAndUnitChecks();
    await runLiveDbScenarios();
  } finally {
    await pool.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error('Fatal error in verify_expense_reports.ts:', err);
  process.exit(1);
});
