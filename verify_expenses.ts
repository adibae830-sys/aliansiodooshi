import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { and, eq, inArray } from 'drizzle-orm';
import { db, pool, runWithCompanyDbContext } from './src/db/index.ts';
import {
  chartOfAccounts,
  companies,
  expenseCategories,
  expenses,
  journalEntries,
  journalItems,
  payments,
  userCompanies,
  users,
} from './src/db/schema.ts';
import {
  approveExpenseInTx,
  computeExpenseState,
  createExpenseInTx,
  type ExpenseActor,
  payExpensesInTx,
  postExpensesBulkInTx,
  refuseExpenseInTx,
  resetExpenseInTx,
  submitExpenseInTx,
} from './src/server/expenses.ts';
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

async function runStaticChecks() {
  console.log('\n--- Static & Unit Checks (Tahap 2 Expenses Server) ---');

  // State derivation tests (computed state NOT stored in DB)
  assert(
    computeExpenseState({ approvalState: 'draft', journalEntryId: null, reversalEntryId: null, paymentId: null }) === 'draft',
    'EXP-U1 computed state: draft'
  );
  assert(
    computeExpenseState({ approvalState: 'submitted', journalEntryId: null, reversalEntryId: null, paymentId: null }) === 'submitted',
    'EXP-U2 computed state: submitted'
  );
  assert(
    computeExpenseState({ approvalState: 'approved', journalEntryId: null, reversalEntryId: null, paymentId: null }) === 'approved',
    'EXP-U3 computed state: approved'
  );
  assert(
    computeExpenseState({ approvalState: 'approved', journalEntryId: 10, reversalEntryId: null, paymentId: null }) === 'posted',
    'EXP-U4 computed state: posted'
  );
  assert(
    computeExpenseState({ approvalState: 'approved', journalEntryId: 10, reversalEntryId: null, paymentId: 5 }) === 'paid',
    'EXP-U5 computed state: paid'
  );
  assert(
    computeExpenseState({ approvalState: 'draft', journalEntryId: 10, reversalEntryId: 11, paymentId: 5 }) === 'draft',
    'EXP-U6 computed state: reversed resets to draft'
  );
  assert(
    computeExpenseState({ approvalState: 'refused', journalEntryId: null, reversalEntryId: null, paymentId: null }) === 'refused',
    'EXP-U7 computed state: refused'
  );

  // Architecture & compliance checks
  const routerSrc = read('src/server/expenses.ts');
  assert(
    !routerSrc.includes('createPaymentJournalInTx'),
    'EXP-S1 expenses.ts does NOT call createPaymentJournalInTx'
  );
  assert(
    routerSrc.includes('createAndPostJournalEntryInTx') &&
      routerSrc.includes('assertOpenFiscalPeriod') &&
      routerSrc.includes('reverseJournalEntry') &&
      routerSrc.includes("getNextCompanySequence(tx, actor.companyId, 'PAY'"),
    'EXP-S2 expenses.ts reuses createAndPostJournalEntryInTx, assertOpenFiscalPeriod, reverseJournalEntry, and PAY sequence'
  );

  const usersSrc = read('src/db/users.ts');
  assert(usersSrc.includes("'expenses'"), 'EXP-S3 ALL_ERP_MODULES includes expenses');

  const companiesSrc = read('src/db/companies.ts');
  const requiredActions = [
    'view_own',
    'create',
    'submit',
    'approve_team',
    'approve_all',
    'post',
    'pay',
    'configure',
  ];
  assert(
    requiredActions.every((a) => companiesSrc.includes(`'${a}'`)),
    'EXP-S4 MODULE_ACTION_CATALOG includes all 8 expenses actions'
  );

  const createAppSrc = read('src/server/createApp.ts');
  assert(
    createAppSrc.includes("app.use('/api/expenses', createExpensesRouter())"),
    'EXP-S5 createApp.ts mounts /api/expenses router'
  );

  const migrationSrc = read('src/db/migrations/025_expenses.sql');
  assert(
    migrationSrc.includes('21410030') &&
      migrationSrc.includes('61700010') &&
      migrationSrc.includes('ENABLE ROW LEVEL SECURITY') &&
      migrationSrc.includes('expense_approver_user_id'),
    'EXP-S6 025_expenses.sql seeds 21410030 & 61700010 with RLS and expense_approver_user_id'
  );

  const settingsSrc = read('src/components/odoo/OdooSettingsView.tsx');
  assert(
    settingsSrc.includes("key: 'expenses'") &&
      requiredActions.every((a) => settingsSrc.includes(`key: '${a}'`)),
    'EXP-S7 OdooSettingsView registers expenses module and all 8 actions'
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

  console.log('\n--- Live DB Integration Scenarios (Tahap 2 Expenses) ---');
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
      expenseApproverUserId: userCompanies.expenseApproverUserId,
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
  const approverActor = makeActor(adminMember.userId, compA, {
    isAdmin: false,
    canApproveTeam: true,
    canApproveAll: true,
    canPost: true,
    canPay: true,
  });
  const empActor = makeActor(empMember.userId, compA);

  const origApproverId = empMember.expenseApproverUserId;
  const createdCategoryIds: number[] = [];
  const createdExpenseIds: number[] = [];
  const createdJeIds: number[] = [];
  const createdPayIds: number[] = [];

  try {
    const [expCoa] = await db
      .select()
      .from(chartOfAccounts)
      .where(and(eq(chartOfAccounts.companyId, compA.id), eq(chartOfAccounts.code, '61700010')))
      .limit(1);

    if (!expCoa) {
      assert(false, 'DB-PRE 61700010 COA exists in compA', 'Run migration 025_expenses.sql first');
      return;
    }

    const [cat] = await db
      .insert(expenseCategories)
      .values({
        companyId: compA.id,
        name: `__VERIFY_EXP_CAT_${Date.now()}`,
        expenseAccountId: expCoa.id,
        isActive: true,
      })
      .returning();
    createdCategoryIds.push(cat.id);

    const testDate = new Date().toISOString().slice(0, 10);

    // Scenario 3: Auto-approve without approver
    await db
      .update(userCompanies)
      .set({ expenseApproverUserId: null })
      .where(and(eq(userCompanies.companyId, compA.id), eq(userCompanies.userId, empMember.userId)));

    await runWithCompanyDbContext(
      { userId: empActor.userId, activeCompanyId: compA.id, allowedCompanyIds: [compA.id], selectedCompanyIds: [compA.id] },
      async () => {
        const autoExp = await db.transaction((tx) =>
          createExpenseInTx(tx, empActor, {
            description: 'VERIFY Auto Approve',
            categoryId: cat.id,
            expenseDate: testDate,
            unitAmount: 50000,
            paymentMode: 'own_account',
          })
        );
        createdExpenseIds.push(autoExp.id);

        const subRes = await db.transaction((tx) => submitExpenseInTx(tx, empActor, autoExp.id));
        assert(subRes.autoApproved && subRes.state === 'approved', 'EXP-3 Auto-approve without approver');
      }
    );

    // Assign approver for subsequent tests
    if (empMember.userId !== adminMember.userId) {
      await db
        .update(userCompanies)
        .set({ expenseApproverUserId: adminMember.userId })
        .where(and(eq(userCompanies.companyId, compA.id), eq(userCompanies.userId, empMember.userId)));
    }

    // Scenario 4: Cannot self-approve (non-admin)
    const selfActor = makeActor(empMember.userId, compA, { canApproveTeam: true, canApproveAll: true, isAdmin: false });
    await db
      .update(userCompanies)
      .set({ expenseApproverUserId: adminMember.userId })
      .where(and(eq(userCompanies.companyId, compA.id), eq(userCompanies.userId, empMember.userId)));

    if (empMember.userId !== adminMember.userId) {
      const selfExp = await db.transaction((tx) =>
        createExpenseInTx(tx, selfActor, {
          description: 'VERIFY Self Approve Block',
          categoryId: cat.id,
          expenseDate: testDate,
          unitAmount: 75000,
          paymentMode: 'own_account',
        })
      );
      createdExpenseIds.push(selfExp.id);
      await db.transaction((tx) => submitExpenseInTx(tx, selfActor, selfExp.id));
      await expectAppError(
        () => db.transaction((tx) => approveExpenseInTx(tx, selfActor, selfExp.id)),
        'err.expenses.cannotSelfApprove',
        'EXP-4 Cannot self-approve (non-admin)'
      );
    }

    // Scenario 1 + 9: own_account draft -> paid (Debit=Credit, 2 expenses same employee -> 1 journal)
    const e1 = await db.transaction((tx) =>
      createExpenseInTx(tx, empActor, {
        description: 'VERIFY Own 1',
        categoryId: cat.id,
        expenseDate: testDate,
        unitAmount: 100000,
        paymentMode: 'own_account',
      })
    );
    const e2 = await db.transaction((tx) =>
      createExpenseInTx(tx, empActor, {
        description: 'VERIFY Own 2',
        categoryId: cat.id,
        expenseDate: testDate,
        unitAmount: 120000,
        paymentMode: 'own_account',
      })
    );
    createdExpenseIds.push(e1.id, e2.id);

    await db.transaction((tx) => submitExpenseInTx(tx, empActor, e1.id));
    await db.transaction((tx) => submitExpenseInTx(tx, empActor, e2.id));
    await db.transaction((tx) => approveExpenseInTx(tx, adminActor, e1.id));
    await db.transaction((tx) => approveExpenseInTx(tx, adminActor, e2.id));

    const postRes = await db.transaction((tx) =>
      postExpensesBulkInTx(tx, adminActor, { expenseIds: [e1.id, e2.id], entryDate: testDate })
    );
    for (const je of postRes.journalEntries) createdJeIds.push(je.id);

    assert(
      postRes.journalEntries.length === 1 &&
        postRes.journalEntries[0].totalDebit === 220000 &&
        postRes.journalEntries[0].totalCredit === 220000,
      'EXP-9 Two own_account expenses for same employee produce 1 balanced journal (220,000)'
    );

    const jeItems = await db
      .select()
      .from(journalItems)
      .where(eq(journalItems.journalEntryId, postRes.journalEntries[0].id));
    const sumD = jeItems.reduce((s, i) => s + i.debit, 0);
    const sumC = jeItems.reduce((s, i) => s + i.credit, 0);
    assert(sumD === sumC && sumD === 220000, 'EXP-1a Posted journal items Debit === Credit');

    const payRes = await db.transaction((tx) =>
      payExpensesInTx(tx, adminActor, { expenseIds: [e1.id, e2.id], paymentDate: testDate, paymentMethod: 'bank' })
    );
    for (const p of payRes.payments) createdPayIds.push(p.id);
    for (const je of payRes.journalEntries) createdJeIds.push(je.id);
    assert(
      payRes.expenses.every((x) => x.state === 'paid'),
      'EXP-1b own_account transitions posted -> paid'
    );

    // Scenario 2: company_account direct paid on post
    const caExp = await db.transaction((tx) =>
      createExpenseInTx(tx, empActor, {
        description: 'VERIFY Company Card',
        categoryId: cat.id,
        expenseDate: testDate,
        unitAmount: 85000,
        paymentMode: 'company_account',
      })
    );
    createdExpenseIds.push(caExp.id);
    await db.transaction((tx) => submitExpenseInTx(tx, empActor, caExp.id));
    await db.transaction((tx) => approveExpenseInTx(tx, adminActor, caExp.id));
    const caPost = await db.transaction((tx) =>
      postExpensesBulkInTx(tx, adminActor, { expenseIds: [caExp.id], entryDate: testDate, paymentMethod: 'bank' })
    );
    for (const je of caPost.journalEntries) createdJeIds.push(je.id);
    for (const p of caPost.payments) createdPayIds.push(p.id);
    assert(
      caPost.expenses[0]?.state === 'paid' && caPost.payments.length === 1,
      'EXP-2 company_account directly paid with outbound payment'
    );

    // Scenario 5: Duplicate requires confirmDuplicate=true
    const dupExp = await db.transaction((tx) =>
      createExpenseInTx(tx, empActor, {
        description: 'VERIFY Dup',
        categoryId: cat.id,
        expenseDate: testDate,
        unitAmount: 85000,
        paymentMode: 'own_account',
      })
    );
    createdExpenseIds.push(dupExp.id);
    await db.transaction((tx) => submitExpenseInTx(tx, empActor, dupExp.id));
    await expectAppError(
      () => db.transaction((tx) => approveExpenseInTx(tx, adminActor, dupExp.id)),
      'err.expenses.duplicateWarning',
      'EXP-5a Duplicate blocks approval without confirmDuplicate'
    );
    const dupOk = await db.transaction((tx) =>
      approveExpenseInTx(tx, adminActor, dupExp.id, { confirmDuplicate: true })
    );
    assert(dupOk.state === 'approved', 'EXP-5b Duplicate allowed with confirmDuplicate=true');

    // Scenario 6: Refuse requires reason
    const refExp = await db.transaction((tx) =>
      createExpenseInTx(tx, empActor, {
        description: 'VERIFY Refuse',
        categoryId: cat.id,
        expenseDate: testDate,
        unitAmount: 30000,
        paymentMode: 'own_account',
      })
    );
    createdExpenseIds.push(refExp.id);
    await db.transaction((tx) => submitExpenseInTx(tx, empActor, refExp.id));
    await expectAppError(
      () => db.transaction((tx) => refuseExpenseInTx(tx, adminActor, refExp.id, '   ')),
      'err.expenses.refuseReasonRequired',
      'EXP-6a Refuse requires non-empty reason'
    );
    const refOk = await db.transaction((tx) =>
      refuseExpenseInTx(tx, approverActor.userId === empActor.userId ? adminActor : approverActor, refExp.id, 'Struk tidak terbaca')
    );
    assert(refOk.state === 'refused', 'EXP-6b Refuse transitions to refused with reason');

    // Scenario 7: Reset creates reversal journal entry
    const resetRes = await db.transaction((tx) =>
      resetExpenseInTx(tx, adminActor, caExp.id, { entryDate: testDate, reason: 'VERIFY Reset Reversal' })
    );
    for (const rid of resetRes.reversalEntryIds) createdJeIds.push(rid);
    assert(
      resetRes.state === 'draft' && resetRes.reversalEntryIds.length > 0,
      'EXP-7 Reset of paid expense creates reversal journal and returns to draft'
    );

    // Scenario 8: RLS isolation between companies
    if (compB) {
      const visibleInB = await runWithCompanyDbContext(
        { userId: adminMember.userId, activeCompanyId: compB.id, allowedCompanyIds: [compB.id], selectedCompanyIds: [compB.id] },
        async () => {
          return db
            .select({ id: expenses.id })
            .from(expenses)
            .where(inArray(expenses.id, createdExpenseIds));
        }
      );
      assert(
        visibleInB.length === 0,
        'EXP-8 RLS isolation: compA expenses are invisible from compB context'
      );
    } else {
      console.log('[SKIP] EXP-8 RLS multi-company test skipped (only 1 company in DB).');
    }
  } finally {
    // Cleanup test records in reverse FK order
    if (createdExpenseIds.length > 0) {
      await db.delete(expenses).where(inArray(expenses.id, createdExpenseIds)).catch(() => {});
    }
    if (createdPayIds.length > 0) {
      await db.delete(payments).where(inArray(payments.id, createdPayIds)).catch(() => {});
    }
    if (createdJeIds.length > 0) {
      await db.delete(journalEntries).where(inArray(journalEntries.id, createdJeIds)).catch(() => {});
    }
    if (createdCategoryIds.length > 0) {
      await db.delete(expenseCategories).where(inArray(expenseCategories.id, createdCategoryIds)).catch(() => {});
    }
    await db
      .update(userCompanies)
      .set({ expenseApproverUserId: origApproverId })
      .where(and(eq(userCompanies.companyId, compA.id), eq(userCompanies.userId, empMember.userId)))
      .catch(() => {});
  }
}

async function main() {
  await runStaticChecks();
  await runLiveDbScenarios();
  await pool.end().catch(() => {});
  if (process.exitCode && process.exitCode !== 0) {
    console.error('\nVerification finished with failures.');
    process.exit(process.exitCode);
  }
  console.log('\nAll executed Expenses Tahap 2 checks passed.');
}

main().catch(async (err) => {
  console.error('Fatal error in verify_expenses.ts:', err);
  await pool.end().catch(() => {});
  process.exit(1);
});
