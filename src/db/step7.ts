import { and, asc, desc, eq, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { db, runDbTasks } from './index.ts';
import { isMultiCompanySchemaReady } from './bootstrap.ts';
import { ensureCompanyAccountingDefaults } from './coa.ts';
import { getNextCompanySequence, writeAuditLog } from './companies.ts';
import {
  bankAccounts,
  chartOfAccounts,
  companies,
  companyAccountingConfigs,
  fiscalPeriods,
  invoiceLines,
  invoices,
  journalEntries,
  journalItems,
  journals,
  partners,
  payments,
  salesOrders,
  taxConfigurations,
} from './schema.ts';

export type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbOrTx = typeof db | DbTx;

export interface Step7Context {
  companyId?: number | null;
  companyCode?: string | null;
  companyRole?: string | null;
  actorUserId?: number | null;
  canCrossCompanyFinance?: boolean;
  isCrossCompanyFinanceSession?: boolean;
}

function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function toDateStr(d: Date | string | null | undefined): string {
  if (!d) return todayDate();
  if (typeof d === 'string') return d.slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function assertCompanyContext(ctx?: Step7Context): asserts ctx is Step7Context & { companyId: number } {
  if (!isMultiCompanySchemaReady()) {
    throw new Error('Skema Multi-Company & Accounting Step 7 belum siap di database.');
  }
  if (!ctx?.companyId) {
    throw new Error('Konteks perusahaan aktif (companyId) wajib tersedia untuk operasi Akuntansi.');
  }
}

async function resolveCompanyMeta(
  txOrDb: DbOrTx,
  companyId: number,
  ctx?: Step7Context
): Promise<{ code: string; companyRole: string }> {
  if (ctx?.companyCode && ctx?.companyRole) {
    return { code: ctx.companyCode, companyRole: ctx.companyRole };
  }
  const [co] = await txOrDb
    .select({ code: companies.code, companyRole: companies.companyRole })
    .from(companies)
    .where(eq(companies.id, companyId))
    .limit(1);
  return {
    code: ctx?.companyCode || co?.code || 'CO',
    companyRole: ctx?.companyRole || co?.companyRole || 'trading',
  };
}

export async function assertOpenFiscalPeriod(
  txOrDb: DbOrTx,
  companyId: number,
  entryDate: string
): Promise<number | null> {
  const cleanDate = (entryDate || todayDate()).slice(0, 10);
  const yr = Number(cleanDate.slice(0, 4));
  const mo = Number(cleanDate.slice(5, 7));

  const periods = await txOrDb
    .select()
    .from(fiscalPeriods)
    .where(eq(fiscalPeriods.companyId, companyId));

  const matched =
    periods.find((p) => p.startDate <= cleanDate && p.endDate >= cleanDate) ||
    periods.find((p) => p.year === yr && p.month === mo);

  if (matched && (matched.status === 'locked' || matched.status === 'closed')) {
    throw new Error(
      `Periode fiskal ${matched.name} berstatus "${matched.status}". Posting jurnal pada tanggal ${cleanDate} ditolak.`
    );
  }
  return matched?.id ?? null;
}

export interface BalancedJournalLineInput {
  accountId: number;
  partnerId?: number | null;
  label: string;
  debit: number;
  credit: number;
  reconciled?: boolean;
  reconcileRef?: string | null;
}

export async function createAndPostJournalEntryInTx(
  tx: DbTx,
  input: {
    companyId: number;
    journalId: number | null;
    entryDate?: string;
    ref?: string | null;
    sourceDocType?: string | null;
    sourceDocId?: number | null;
    intercompanyTxId?: number | null;
    reversalOfId?: number | null;
    notes?: string | null;
    actorUserId?: number | null;
    autoPost?: boolean;
    lines: BalancedJournalLineInput[];
  }
) {
  const entryDate = (input.entryDate || todayDate()).slice(0, 10);
  const autoPost = input.autoPost !== false;

  const cleanLines = input.lines
    .map((l) => ({
      accountId: l.accountId,
      partnerId: l.partnerId ?? null,
      label: (l.label || 'Baris Jurnal').trim().slice(0, 240),
      debit: Math.max(0, Math.round(Number(l.debit || 0))),
      credit: Math.max(0, Math.round(Number(l.credit || 0))),
      reconciled: Boolean(l.reconciled),
      reconcileRef: l.reconcileRef ?? null,
    }))
    .filter((l) => l.debit > 0 || l.credit > 0);

  if (cleanLines.length < 2) {
    throw new Error('Jurnal akuntansi wajib memiliki minimal 2 baris item (Debit & Credit).');
  }
  for (const l of cleanLines) {
    if (l.debit > 0 && l.credit > 0) {
      throw new Error(`Baris jurnal "${l.label}" tidak boleh memiliki Debit dan Credit sekaligus.`);
    }
  }

  const totalDebit = cleanLines.reduce((s, l) => s + l.debit, 0);
  const totalCredit = cleanLines.reduce((s, l) => s + l.credit, 0);
  if (totalDebit <= 0 || totalDebit !== totalCredit) {
    throw new Error(
      `Jurnal tidak seimbang: Total Debit (${totalDebit}) != Total Credit (${totalCredit}).`
    );
  }

  // Verify all accounts belong strictly to the target company
  const accountIds = Array.from(new Set(cleanLines.map((l) => l.accountId)));
  const validAccounts = await tx
    .select({ id: chartOfAccounts.id, companyId: chartOfAccounts.companyId })
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.companyId, input.companyId), inArray(chartOfAccounts.id, accountIds)));

  if (validAccounts.length !== accountIds.length) {
    throw new Error(
      'Isolasi GL ditolak: terdapat akun COA yang tidak dimiliki oleh entitas perusahaan aktif.'
    );
  }

  const fiscalPeriodId = autoPost
    ? await assertOpenFiscalPeriod(tx, input.companyId, entryDate)
    : null;

  const entryYear = Number(entryDate.slice(0, 4)) || new Date().getFullYear();
  const entryNumber = await getNextCompanySequence(tx, input.companyId, 'JRN', entryYear);

  // Insert as draft first, insert items, then transition to posted so triggers/constraints see complete items
  const [je] = await tx
    .insert(journalEntries)
    .values({
      companyId: input.companyId,
      journalId: input.journalId,
      fiscalPeriodId,
      entryNumber,
      entryDate,
      ref: input.ref?.trim() || null,
      sourceDocType: input.sourceDocType ?? null,
      sourceDocId: input.sourceDocId ?? null,
      intercompanyTxId: input.intercompanyTxId ?? null,
      reversalOfId: input.reversalOfId ?? null,
      notes: input.notes?.trim() || null,
      state: 'draft',
      totalDebit,
      totalCredit,
      createdByUserId: input.actorUserId ?? null,
    })
    .returning();

  const createdItems = await tx
    .insert(journalItems)
    .values(
      cleanLines.map((l) => ({
        companyId: input.companyId,
        journalEntryId: je.id,
        accountId: l.accountId,
        partnerId: l.partnerId,
        label: l.label,
        debit: l.debit,
        credit: l.credit,
        reconciled: l.reconciled,
        entryDate,
        currency: 'IDR',
        reconcileRef: l.reconcileRef,
      }))
    )
    .returning();

  let finalJe = je;
  if (autoPost) {
    const [postedJe] = await tx
      .update(journalEntries)
      .set({
        state: 'posted',
        postedByUserId: input.actorUserId ?? null,
        postedAt: new Date(),
      })
      .where(eq(journalEntries.id, je.id))
      .returning();
    finalJe = postedJe;
  }

  return { entry: finalJe, items: createdItems };
}

function pickFallbackAccount(
  accounts: Array<typeof chartOfAccounts.$inferSelect>,
  ...codes: string[]
): number {
  const map = new Map(accounts.map((a) => [a.code, a.id]));
  for (const c of codes) {
    const id = map.get(c);
    if (id) return id;
  }
  if (accounts[0]) return accounts[0].id;
  throw new Error('Chart of Accounts perusahaan masih kosong. Inisialisasi COA terlebih dahulu.');
}

export async function generateJournalForInvoiceInTx(
  tx: DbTx,
  userId: number,
  invoiceId: number,
  ctx: Step7Context
) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;

  const [inv] = await tx
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), eq(invoices.companyId, companyId)))
    .for('update');

  if (!inv) {
    throw new Error('Dokumen invoice/bill tidak ditemukan pada perusahaan aktif.');
  }

  // Idempotency guard: if already linked to a non-reversed journal entry, return it
  if (inv.journalEntryId) {
    const [existingJe] = await tx
      .select()
      .from(journalEntries)
      .where(
        and(
          eq(journalEntries.id, inv.journalEntryId),
          eq(journalEntries.companyId, companyId),
          ne(journalEntries.state, 'reversed')
        )
      )
      .limit(1);
    if (existingJe) {
      const items = await tx
        .select()
        .from(journalItems)
        .where(eq(journalItems.journalEntryId, existingJe.id));
      return { entry: existingJe, items, invoice: inv };
    }
  }

  const [existingBySource] = await tx
    .select()
    .from(journalEntries)
    .where(
      and(
        eq(journalEntries.companyId, companyId),
        eq(journalEntries.sourceDocType, 'invoice'),
        eq(journalEntries.sourceDocId, inv.id),
        ne(journalEntries.state, 'reversed'),
        isNull(journalEntries.reversalOfId)
      )
    )
    .limit(1);
  if (existingBySource) {
    const items = await tx
      .select()
      .from(journalItems)
      .where(eq(journalItems.journalEntryId, existingBySource.id));
    await tx
      .update(invoices)
      .set({ journalEntryId: existingBySource.id, journalId: existingBySource.journalId })
      .where(eq(invoices.id, inv.id));
    return { entry: existingBySource, items, invoice: inv };
  }

  const total = Math.max(0, Math.round(Number(inv.amount || 0)));
  if (total <= 0) {
    return null;
  }

  const tax = Math.max(0, Math.min(total, Math.round(Number(inv.taxAmount || 0))));
  const untaxed = total - tax;

  const meta = await resolveCompanyMeta(tx, companyId, ctx);
  const { config, journals: companyJournals, accounts } = await ensureCompanyAccountingDefaults(
    tx,
    userId,
    companyId,
    meta.code,
    meta.companyRole
  );

  const isPurchaseDoc = inv.moveType === 'in_bill' || inv.moveType === 'in_refund';
  const isRefund = inv.moveType === 'out_refund' || inv.moveType === 'in_refund';
  const isIntercompanyMaklonService = inv.invoiceScope === 'shi_maklon_service';
  const isIntercompanyMaklonBill = inv.invoiceScope === 'intercompany_maklon_bill';

  const targetJournal = isPurchaseDoc
    ? companyJournals.find((j) => j.code === 'PUR' || j.journalType === 'purchase')
    : companyJournals.find((j) => j.code === 'SAL' || j.journalType === 'sales');

  const arAcctId = isIntercompanyMaklonService
    ? config.arIntercompanyAccountId || pickFallbackAccount(accounts, '11210015', '11210010')
    : config.arAccountId || pickFallbackAccount(accounts, '11210010');

  const apAcctId = isIntercompanyMaklonBill
    ? config.apIntercompanyAccountId || pickFallbackAccount(accounts, '21110025', '21110010')
    : config.apAccountId || pickFallbackAccount(accounts, '21110010', '21110020');

  const revenueAcctId = isIntercompanyMaklonService
    ? config.maklonRevenueAccountId || pickFallbackAccount(accounts, '41100010', '41100020')
    : config.salesRevenueAccountId || pickFallbackAccount(accounts, '41100020', '41100010');

  const purchaseDebitAcctId =
    inv.purchaseOrderId || inv.invoiceScope === 'trading_vendor_bill'
      ? config.inventoryClearingAccountId || pickFallbackAccount(accounts, '11300210', '11300180', '61600010')
      : config.expenseDefaultAccountId || pickFallbackAccount(accounts, '61600010', '11300210');

  const ppnOutAcctId = config.ppnOutAccountId || pickFallbackAccount(accounts, '21210010');
  const ppnInAcctId = config.ppnInAccountId || pickFallbackAccount(accounts, '11210030');

  const lines: BalancedJournalLineInput[] = [];
  if (!isPurchaseDoc) {
    // Sales Invoice (Trading Customer or SHI Maklon Service) or Sales Credit Note
    if (!isRefund) {
      lines.push({
        accountId: arAcctId,
        partnerId: inv.partnerId,
        label: isIntercompanyMaklonService
          ? `Piutang Jasa Maklon Intercompany — ${inv.invoiceNumber}`
          : `Piutang Penjualan — ${inv.invoiceNumber}`,
        debit: total,
        credit: 0,
      });
      if (untaxed > 0) {
        lines.push({
          accountId: revenueAcctId,
          partnerId: inv.partnerId,
          label: isIntercompanyMaklonService
            ? `Pendapatan Jasa Maklon Herbal (${inv.tradingPoRef || inv.invoiceNumber})`
            : `Pendapatan Penjualan Produk (${inv.invoiceNumber})`,
          debit: 0,
          credit: untaxed,
        });
      }
      if (tax > 0) {
        lines.push({
          accountId: ppnOutAcctId,
          partnerId: inv.partnerId,
          label: `PPN Keluaran 11% — ${inv.invoiceNumber}`,
          debit: 0,
          credit: tax,
        });
      }
    } else {
      lines.push({
        accountId: arAcctId,
        partnerId: inv.partnerId,
        label: `Retur / Nota Kredit Piutang — ${inv.invoiceNumber}`,
        debit: 0,
        credit: total,
      });
      if (untaxed > 0) {
        lines.push({
          accountId: revenueAcctId,
          partnerId: inv.partnerId,
          label: `Pembalikan Pendapatan — ${inv.invoiceNumber}`,
          debit: untaxed,
          credit: 0,
        });
      }
      if (tax > 0) {
        lines.push({
          accountId: ppnOutAcctId,
          partnerId: inv.partnerId,
          label: `Pembalikan PPN Keluaran — ${inv.invoiceNumber}`,
          debit: tax,
          credit: 0,
        });
      }
    }
  } else {
    // Vendor Bill (in_bill) or Vendor Credit Note (in_refund)
    if (!isRefund) {
      if (untaxed > 0) {
        lines.push({
          accountId: purchaseDebitAcctId,
          partnerId: inv.partnerId,
          label: inv.tradingPoRef
            ? `Pembelian / Persediaan Clearing PO ${inv.tradingPoRef} — ${inv.invoiceNumber}`
            : `Beban / Pembelian — ${inv.invoiceNumber}`,
          debit: untaxed,
          credit: 0,
        });
      }
      if (tax > 0) {
        lines.push({
          accountId: ppnInAcctId,
          partnerId: inv.partnerId,
          label: `PPN Masukan 11% — ${inv.invoiceNumber}`,
          debit: tax,
          credit: 0,
        });
      }
      lines.push({
        accountId: apAcctId,
        partnerId: inv.partnerId,
        label: isIntercompanyMaklonBill
          ? `Utang Jasa Maklon Intercompany — ${inv.invoiceNumber}`
          : `Utang Usaha Vendor — ${inv.invoiceNumber}`,
        debit: 0,
        credit: total,
      });
    } else {
      lines.push({
        accountId: apAcctId,
        partnerId: inv.partnerId,
        label: `Retur / Nota Kredit Vendor — ${inv.invoiceNumber}`,
        debit: total,
        credit: 0,
      });
      if (untaxed > 0) {
        lines.push({
          accountId: purchaseDebitAcctId,
          partnerId: inv.partnerId,
          label: `Pembalikan Pembelian / Beban — ${inv.invoiceNumber}`,
          debit: 0,
          credit: untaxed,
        });
      }
      if (tax > 0) {
        lines.push({
          accountId: ppnInAcctId,
          partnerId: inv.partnerId,
          label: `Pembalikan PPN Masukan — ${inv.invoiceNumber}`,
          debit: 0,
          credit: tax,
        });
      }
    }
  }

  const entryDate = inv.postedAt ? toDateStr(inv.postedAt) : todayDate();
  const refParts = [inv.invoiceNumber, inv.tradingPoRef ? `PO ${inv.tradingPoRef}` : null].filter(Boolean);

  const { entry, items } = await createAndPostJournalEntryInTx(tx, {
    companyId,
    journalId: inv.journalId ?? targetJournal?.id ?? null,
    entryDate,
    ref: refParts.join(' · '),
    sourceDocType: 'invoice',
    sourceDocId: inv.id,
    intercompanyTxId: inv.intercompanyTxId ?? null,
    notes: inv.description,
    actorUserId: ctx.actorUserId ?? userId,
    autoPost: true,
    lines,
  });

  const amountPaid = Math.max(0, Number(inv.amountPaid || 0));
  const nextResidual =
    inv.state === 'paid'
      ? 0
      : inv.residualAmount !== null && inv.residualAmount !== undefined
        ? Math.max(0, Number(inv.residualAmount))
        : Math.max(0, total - amountPaid);

  const [updatedInv] = await tx
    .update(invoices)
    .set({
      journalId: inv.journalId ?? targetJournal?.id ?? null,
      journalEntryId: entry.id,
      amountPaid: inv.state === 'paid' && amountPaid === 0 ? total : amountPaid,
      residualAmount: nextResidual,
    })
    .where(eq(invoices.id, inv.id))
    .returning();

  return { entry, items, invoice: updatedInv };
}

export async function createPaymentJournalInTx(
  tx: DbTx,
  userId: number,
  input: {
    invoice: typeof invoices.$inferSelect;
    paymentId: number;
    paymentNumber: string;
    payAmount: number;
    paymentDate: string;
    paymentMethod?: 'bank' | 'cash' | 'transfer' | 'giro';
    journalId?: number | null;
    reference?: string | null;
  },
  ctx: Step7Context
) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  const inv = input.invoice;
  const payAmount = Math.round(Number(input.payAmount || 0));
  if (payAmount <= 0) {
    throw new Error('Nominal pembayaran harus lebih besar dari 0.');
  }

  const meta = await resolveCompanyMeta(tx, companyId, ctx);
  const { config, journals: companyJournals, accounts } = await ensureCompanyAccountingDefaults(
    tx,
    userId,
    companyId,
    meta.code,
    meta.companyRole
  );

  const method = input.paymentMethod || 'bank';
  let chosenJournal =
    (input.journalId ? companyJournals.find((j) => j.id === input.journalId) : undefined) ||
    (method === 'cash'
      ? companyJournals.find((j) => j.code === 'CSH1' || j.journalType === 'cash')
      : companyJournals.find((j) => j.code === 'BNK1' || j.journalType === 'bank')) ||
    companyJournals.find((j) => j.journalType === 'bank' || j.journalType === 'cash');

  if (!chosenJournal) {
    chosenJournal = companyJournals[0];
  }

  const liquidityCoaId =
    chosenJournal?.defaultAccountId ||
    (chosenJournal?.journalType === 'cash' || method === 'cash'
      ? config.cashDefaultAccountId || pickFallbackAccount(accounts, '11110001')
      : config.bankDefaultAccountId || pickFallbackAccount(accounts, '11120004'));

  const isPurchaseDoc = inv.moveType === 'in_bill' || inv.moveType === 'in_refund';
  const isIntercompanyService = inv.invoiceScope === 'shi_maklon_service';
  const isIntercompanyBill = inv.invoiceScope === 'intercompany_maklon_bill';

  const counterpartCoaId = isPurchaseDoc
    ? isIntercompanyBill
      ? config.apIntercompanyAccountId || pickFallbackAccount(accounts, '21110025', '21110010')
      : config.apAccountId || pickFallbackAccount(accounts, '21110010', '21110020')
    : isIntercompanyService
      ? config.arIntercompanyAccountId || pickFallbackAccount(accounts, '11210015', '11210010')
      : config.arAccountId || pickFallbackAccount(accounts, '11210010');

  // Inbound cash/bank when receiving customer payment (out_invoice) or vendor refund (in_refund)
  const isInbound = inv.moveType === 'out_invoice' || inv.moveType === 'in_refund';
  const lines: BalancedJournalLineInput[] = isInbound
    ? [
        {
          accountId: liquidityCoaId,
          partnerId: inv.partnerId,
          label: `Penerimaan Pembayaran ${input.paymentNumber} (${inv.invoiceNumber})`,
          debit: payAmount,
          credit: 0,
        },
        {
          accountId: counterpartCoaId,
          partnerId: inv.partnerId,
          label: `Pelunasan ${isIntercompanyService ? 'Piutang Intercompany' : 'Piutang'} ${inv.invoiceNumber}`,
          debit: 0,
          credit: payAmount,
        },
      ]
    : [
        {
          accountId: counterpartCoaId,
          partnerId: inv.partnerId,
          label: `Pembayaran ${isIntercompanyBill ? 'Utang Intercompany' : 'Utang'} ${inv.invoiceNumber}`,
          debit: payAmount,
          credit: 0,
        },
        {
          accountId: liquidityCoaId,
          partnerId: inv.partnerId,
          label: `Pengeluaran Pembayaran ${input.paymentNumber} (${inv.invoiceNumber})`,
          debit: 0,
          credit: payAmount,
        },
      ];

  const { entry, items } = await createAndPostJournalEntryInTx(tx, {
    companyId,
    journalId: chosenJournal?.id ?? null,
    entryDate: input.paymentDate,
    ref: `${input.paymentNumber} · ${input.reference || inv.invoiceNumber}`,
    sourceDocType: 'payment',
    sourceDocId: input.paymentId,
    intercompanyTxId: inv.intercompanyTxId ?? null,
    notes: `Pembayaran ${inv.invoiceNumber}`,
    actorUserId: ctx.actorUserId ?? userId,
    autoPost: true,
    lines,
  });

  return {
    entry,
    items,
    journalId: chosenJournal?.id ?? null,
    coaAccountId: liquidityCoaId,
    counterpartCoaId,
  };
}

export async function registerInvoicePayment(
  userId: number,
  invoiceId: number,
  input?: {
    amount?: number;
    paymentDate?: string;
    paymentMethod?: 'bank' | 'cash' | 'transfer' | 'giro';
    journalId?: number | null;
    reference?: string;
    notes?: string;
  },
  ctx?: Step7Context
) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;

  return db.transaction(async (tx) => {
    const [inv] = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.companyId, companyId)))
      .for('update');

    if (!inv) {
      throw new Error('Dokumen tagihan tidak ditemukan pada perusahaan aktif.');
    }
    if (inv.state !== 'posted') {
      throw new Error(
        `Dokumen ${inv.invoiceNumber} berstatus "${inv.state}". Hanya dokumen Posted yang dapat dibayar.`
      );
    }

    // Ensure invoice already has its posting journal entry before recording payment
    let activeInv = inv;
    if (!activeInv.journalEntryId) {
      const generated = await generateJournalForInvoiceInTx(tx, userId, activeInv.id, ctx);
      if (generated?.invoice) {
        activeInv = generated.invoice;
      }
    }

    const paidSoFar = Math.max(0, Number(activeInv.amountPaid || 0));
    const residual =
      activeInv.residualAmount !== null && activeInv.residualAmount !== undefined
        ? Math.max(0, Number(activeInv.residualAmount))
        : Math.max(0, Number(activeInv.amount || 0) - paidSoFar);

    if (residual <= 0) {
      throw new Error(`Dokumen ${activeInv.invoiceNumber} sudah lunas (sisa tagihan Rp 0).`);
    }

    const payAmount =
      input?.amount !== undefined && input?.amount !== null
        ? Math.round(Number(input.amount))
        : residual;

    if (!Number.isFinite(payAmount) || payAmount <= 0) {
      throw new Error('Nominal pembayaran harus lebih besar dari 0.');
    }
    if (payAmount > residual) {
      throw new Error(
        `Nominal pembayaran (Rp ${payAmount.toLocaleString('id-ID')}) melebihi sisa tagihan (Rp ${residual.toLocaleString('id-ID')}).`
      );
    }

    const payDate = (input?.paymentDate || todayDate()).slice(0, 10);
    const payMethod = input?.paymentMethod || 'bank';
    const paymentNumber = await getNextCompanySequence(
      tx,
      companyId,
      'PAY',
      Number(payDate.slice(0, 4)) || new Date().getFullYear()
    );
    const isInbound = activeInv.moveType === 'out_invoice' || activeInv.moveType === 'in_refund';

    const [createdPay] = await tx
      .insert(payments)
      .values({
        companyId,
        paymentNumber,
        paymentType: isInbound ? 'inbound' : 'outbound',
        paymentMethod: payMethod,
        partnerId: activeInv.partnerId,
        journalId: input?.journalId ?? null,
        invoiceId: activeInv.id,
        amount: payAmount,
        paymentDate: payDate,
        reference: input?.reference?.trim() || activeInv.invoiceNumber,
        notes: input?.notes?.trim() || null,
        intercompanyTxId: activeInv.intercompanyTxId ?? null,
        state: 'posted',
        createdByUserId: ctx.actorUserId ?? userId,
      })
      .returning();

    const payJournal = await createPaymentJournalInTx(
      tx,
      userId,
      {
        invoice: activeInv,
        paymentId: createdPay.id,
        paymentNumber: createdPay.paymentNumber,
        payAmount,
        paymentDate: payDate,
        paymentMethod: payMethod,
        journalId: input?.journalId ?? null,
        reference: createdPay.reference,
      },
      ctx
    );

    const [updatedPay] = await tx
      .update(payments)
      .set({
        journalId: payJournal.journalId,
        coaAccountId: payJournal.coaAccountId,
        journalEntryId: payJournal.entry.id,
      })
      .where(eq(payments.id, createdPay.id))
      .returning();

    const nextPaid = paidSoFar + payAmount;
    const nextResidual = Math.max(0, Number(activeInv.amount || 0) - nextPaid);
    const isFullyPaid = nextResidual === 0;

    const [updatedInv] = await tx
      .update(invoices)
      .set({
        amountPaid: nextPaid,
        residualAmount: nextResidual,
        state: isFullyPaid ? 'paid' : 'posted',
      })
      .where(eq(invoices.id, activeInv.id))
      .returning();

    if (isFullyPaid) {
      // Mark AR/AP lines reconciled for the invoice & its payment entries
      const relPayments = await tx
        .select({ journalEntryId: payments.journalEntryId })
        .from(payments)
        .where(and(eq(payments.invoiceId, activeInv.id), eq(payments.companyId, companyId)));
      const jeIds = Array.from(
        new Set(
          [
            activeInv.journalEntryId,
            payJournal.entry.id,
            ...relPayments.map((p) => p.journalEntryId),
          ].filter((id): id is number => id !== null && Number.isInteger(id) && id > 0)
        )
      );
      if (jeIds.length > 0) {
        await tx
          .update(journalItems)
          .set({ reconciled: true, reconcileRef: updatedPay.paymentNumber })
          .where(
            and(
              eq(journalItems.companyId, companyId),
              inArray(journalItems.journalEntryId, jeIds),
              eq(journalItems.accountId, payJournal.counterpartCoaId)
            )
          );
      }

      if (updatedInv.salesOrderId && updatedInv.moveType === 'out_invoice') {
        await tx
          .update(salesOrders)
          .set({ dpPaid: true })
          .where(eq(salesOrders.id, updatedInv.salesOrderId));
      }
    }

    await writeAuditLog(tx, {
      companyId,
      userId: ctx.actorUserId ?? userId,
      action: ctx.isCrossCompanyFinanceSession ? 'cross_company_finance_payment' : 'register_payment',
      entityType: 'payment',
      entityId: updatedPay.id,
      summary: `${isFullyPaid ? 'Pelunasan' : 'Pembayaran parsial'} ${updatedPay.paymentNumber} untuk ${updatedInv.invoiceNumber} (Rp ${payAmount.toLocaleString('id-ID')})`,
      afterJson: JSON.stringify({
        paymentNumber: updatedPay.paymentNumber,
        invoiceNumber: updatedInv.invoiceNumber,
        amount: payAmount,
        amountPaid: nextPaid,
        residualAmount: nextResidual,
        state: updatedInv.state,
        journalEntryId: payJournal.entry.id,
      }),
    });

    return {
      invoice: updatedInv,
      payment: updatedPay,
      journalEntry: payJournal.entry,
      journalItems: payJournal.items,
    };
  });
}

export async function postInvoiceWithJournal(
  userId: number,
  invoiceId: number,
  ctx?: Step7Context
) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;

  return db.transaction(async (tx) => {
    const [inv] = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.companyId, companyId)))
      .for('update');

    if (!inv) {
      throw new Error('Dokumen akuntansi tidak ditemukan pada entitas perusahaan aktif.');
    }
    if (inv.state !== 'draft') {
      throw new Error(`Dokumen ${inv.invoiceNumber} berstatus "${inv.state}", hanya Draft yang dapat diposting.`);
    }

    const [posted] = await tx
      .update(invoices)
      .set({
        state: 'posted',
        validatedByUserId: ctx.actorUserId ?? userId,
        postedAt: new Date(),
        residualAmount: inv.residualAmount ?? inv.amount,
      })
      .where(eq(invoices.id, inv.id))
      .returning();

    const journalRes = await generateJournalForInvoiceInTx(tx, userId, posted.id, ctx);

    await writeAuditLog(tx, {
      companyId,
      userId: ctx.actorUserId ?? userId,
      action: ctx.isCrossCompanyFinanceSession ? 'cross_company_finance_post' : 'post_invoice',
      entityType: 'invoice',
      entityId: posted.id,
      summary: `Posting dokumen ${posted.invoiceNumber} + Auto-Journal ${journalRes?.entry.entryNumber || ''}`,
      afterJson: JSON.stringify({
        invoiceNumber: posted.invoiceNumber,
        moveType: posted.moveType,
        invoiceScope: posted.invoiceScope,
        amount: posted.amount,
        journalEntryId: journalRes?.entry.id ?? null,
      }),
    });

    return {
      invoice: journalRes?.invoice ?? posted,
      journalEntry: journalRes?.entry ?? null,
      journalItems: journalRes?.items ?? [],
    };
  });
}

export async function getCompanyAccountingSnapshot(userId: number, ctx?: Step7Context) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  const meta = await resolveCompanyMeta(db, companyId, ctx);
  await ensureCompanyAccountingDefaults(db, userId, companyId, meta.code, meta.companyRole);

  const [configRows, journalRows, taxRows, periodRows, bankRows, accountRows] = await runDbTasks([
    () =>
      db
        .select()
        .from(companyAccountingConfigs)
        .where(eq(companyAccountingConfigs.companyId, companyId))
        .limit(1),
    () =>
      db
        .select()
        .from(journals)
        .where(eq(journals.companyId, companyId))
        .orderBy(asc(journals.id)),
    () =>
      db
        .select()
        .from(taxConfigurations)
        .where(eq(taxConfigurations.companyId, companyId))
        .orderBy(asc(taxConfigurations.id)),
    () =>
      db
        .select()
        .from(fiscalPeriods)
        .where(eq(fiscalPeriods.companyId, companyId))
        .orderBy(asc(fiscalPeriods.year), asc(fiscalPeriods.month)),
    () =>
      db
        .select()
        .from(bankAccounts)
        .where(eq(bankAccounts.companyId, companyId))
        .orderBy(asc(bankAccounts.id)),
    () =>
      db
        .select()
        .from(chartOfAccounts)
        .where(eq(chartOfAccounts.companyId, companyId))
        .orderBy(asc(chartOfAccounts.code)),
  ]);

  return {
    config: configRows[0] ?? null,
    journals: journalRows,
    taxConfigurations: taxRows,
    fiscalPeriods: periodRows,
    bankAccounts: bankRows,
    accounts: accountRows,
  };
}

export async function updateCompanyAccountingConfig(
  userId: number,
  input: Partial<{
    arAccountId: number | null;
    arIntercompanyAccountId: number | null;
    apAccountId: number | null;
    apIntercompanyAccountId: number | null;
    salesRevenueAccountId: number | null;
    maklonRevenueAccountId: number | null;
    inventoryClearingAccountId: number | null;
    expenseDefaultAccountId: number | null;
    ppnOutAccountId: number | null;
    ppnInAccountId: number | null;
    bankDefaultAccountId: number | null;
    cashDefaultAccountId: number | null;
    cogsAccountId: number | null;
  }>,
  ctx?: Step7Context
) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  const meta = await resolveCompanyMeta(db, companyId, ctx);
  await ensureCompanyAccountingDefaults(db, userId, companyId, meta.code, meta.companyRole);

  const candidateIds = Object.values(input).filter(
    (v): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0
  );
  if (candidateIds.length > 0) {
    const valid = await db
      .select({ id: chartOfAccounts.id })
      .from(chartOfAccounts)
      .where(
        and(eq(chartOfAccounts.companyId, companyId), inArray(chartOfAccounts.id, candidateIds))
      );
    if (valid.length !== new Set(candidateIds).size) {
      throw new Error('Akun COA yang dipilih tidak berada dalam entitas perusahaan aktif.');
    }
  }

  const [updated] = await db
    .update(companyAccountingConfigs)
    .set({
      ...(input.arAccountId !== undefined ? { arAccountId: input.arAccountId } : {}),
      ...(input.arIntercompanyAccountId !== undefined
        ? { arIntercompanyAccountId: input.arIntercompanyAccountId }
        : {}),
      ...(input.apAccountId !== undefined ? { apAccountId: input.apAccountId } : {}),
      ...(input.apIntercompanyAccountId !== undefined
        ? { apIntercompanyAccountId: input.apIntercompanyAccountId }
        : {}),
      ...(input.salesRevenueAccountId !== undefined
        ? { salesRevenueAccountId: input.salesRevenueAccountId }
        : {}),
      ...(input.maklonRevenueAccountId !== undefined
        ? { maklonRevenueAccountId: input.maklonRevenueAccountId }
        : {}),
      ...(input.inventoryClearingAccountId !== undefined
        ? { inventoryClearingAccountId: input.inventoryClearingAccountId }
        : {}),
      ...(input.expenseDefaultAccountId !== undefined
        ? { expenseDefaultAccountId: input.expenseDefaultAccountId }
        : {}),
      ...(input.ppnOutAccountId !== undefined ? { ppnOutAccountId: input.ppnOutAccountId } : {}),
      ...(input.ppnInAccountId !== undefined ? { ppnInAccountId: input.ppnInAccountId } : {}),
      ...(input.bankDefaultAccountId !== undefined
        ? { bankDefaultAccountId: input.bankDefaultAccountId }
        : {}),
      ...(input.cashDefaultAccountId !== undefined
        ? { cashDefaultAccountId: input.cashDefaultAccountId }
        : {}),
      ...(input.cogsAccountId !== undefined ? { cogsAccountId: input.cogsAccountId } : {}),
      updatedAt: new Date(),
    })
    .where(eq(companyAccountingConfigs.companyId, companyId))
    .returning();

  await writeAuditLog(db, {
    companyId,
    userId: ctx.actorUserId ?? userId,
    action: 'update_accounting_config',
    entityType: 'company_accounting_config',
    entityId: updated?.id ?? null,
    summary: `Memperbarui pemetaan akun default perusahaan ${meta.code}`,
    afterJson: JSON.stringify(input),
  });

  return updated;
}

export async function createBankAccount(
  userId: number,
  input: {
    bankName: string;
    accountNumber: string;
    accountName: string;
    coaAccountId?: number | null;
    journalId?: number | null;
    isActive?: boolean;
  },
  ctx?: Step7Context
) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  const meta = await resolveCompanyMeta(db, companyId, ctx);
  await ensureCompanyAccountingDefaults(db, userId, companyId, meta.code, meta.companyRole);

  const bankName = String(input.bankName || '').trim().slice(0, 80);
  const accountNumber = String(input.accountNumber || '').trim().slice(0, 50);
  const accountName = String(input.accountName || '').trim().slice(0, 100);
  if (!bankName || !accountNumber || !accountName) {
    throw new Error('Nama bank, nomor rekening, dan nama pemilik rekening wajib diisi.');
  }

  const [dup] = await db
    .select({ id: bankAccounts.id })
    .from(bankAccounts)
    .where(and(eq(bankAccounts.companyId, companyId), eq(bankAccounts.accountNumber, accountNumber)))
    .limit(1);
  if (dup) {
    throw new Error(`Nomor rekening "${accountNumber}" sudah terdaftar pada perusahaan ini.`);
  }

  let coaAccountId: number | null =
    input.coaAccountId && Number.isInteger(Number(input.coaAccountId)) && Number(input.coaAccountId) > 0
      ? Number(input.coaAccountId)
      : null;
  if (coaAccountId) {
    const [coa] = await db
      .select({ id: chartOfAccounts.id })
      .from(chartOfAccounts)
      .where(and(eq(chartOfAccounts.id, coaAccountId), eq(chartOfAccounts.companyId, companyId)))
      .limit(1);
    if (!coa) {
      throw new Error('Akun COA yang dipilih tidak berada dalam entitas perusahaan aktif.');
    }
  } else {
    const [cfg] = await db
      .select({ bankDefaultAccountId: companyAccountingConfigs.bankDefaultAccountId })
      .from(companyAccountingConfigs)
      .where(eq(companyAccountingConfigs.companyId, companyId))
      .limit(1);
    coaAccountId = cfg?.bankDefaultAccountId ?? null;
  }

  const journalId: number | null =
    input.journalId && Number.isInteger(Number(input.journalId)) && Number(input.journalId) > 0
      ? Number(input.journalId)
      : null;
  if (journalId) {
    const [j] = await db
      .select({ id: journals.id })
      .from(journals)
      .where(and(eq(journals.id, journalId), eq(journals.companyId, companyId)))
      .limit(1);
    if (!j) {
      throw new Error('Jurnal yang dipilih tidak berada dalam entitas perusahaan aktif.');
    }
  }

  const [created] = await db
    .insert(bankAccounts)
    .values({
      companyId,
      bankName,
      accountNumber,
      accountName,
      coaAccountId,
      journalId,
      isActive: input.isActive !== false,
    })
    .returning();

  await writeAuditLog(db, {
    companyId,
    userId: ctx.actorUserId ?? userId,
    action: 'create_bank_account',
    entityType: 'bank_account',
    entityId: created.id,
    summary: `Menambah rekening bank ${created.bankName} (${created.accountNumber}) atas nama ${created.accountName}`,
    afterJson: JSON.stringify(created),
  });

  return created;
}

export async function updateBankAccount(
  userId: number,
  bankAccountId: number,
  input: {
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
    coaAccountId?: number | null;
    journalId?: number | null;
    isActive?: boolean;
  },
  ctx?: Step7Context
) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;

  const [existing] = await db
    .select()
    .from(bankAccounts)
    .where(and(eq(bankAccounts.id, bankAccountId), eq(bankAccounts.companyId, companyId)))
    .limit(1);

  if (!existing) {
    throw new Error('Rekening bank tidak ditemukan pada perusahaan aktif.');
  }

  const patch: Partial<typeof bankAccounts.$inferInsert> = {};

  if (input.bankName !== undefined) {
    const clean = String(input.bankName).trim().slice(0, 80);
    if (!clean) throw new Error('Nama bank wajib diisi.');
    patch.bankName = clean;
  }
  if (input.accountName !== undefined) {
    const clean = String(input.accountName).trim().slice(0, 100);
    if (!clean) throw new Error('Nama pemilik rekening wajib diisi.');
    patch.accountName = clean;
  }
  if (input.accountNumber !== undefined) {
    const clean = String(input.accountNumber).trim().slice(0, 50);
    if (!clean) throw new Error('Nomor rekening wajib diisi.');
    if (clean !== existing.accountNumber) {
      const [dup] = await db
        .select({ id: bankAccounts.id })
        .from(bankAccounts)
        .where(
          and(
            eq(bankAccounts.companyId, companyId),
            eq(bankAccounts.accountNumber, clean),
            ne(bankAccounts.id, bankAccountId)
          )
        )
        .limit(1);
      if (dup) {
        throw new Error(`Nomor rekening "${clean}" sudah digunakan rekening lain pada perusahaan ini.`);
      }
    }
    patch.accountNumber = clean;
  }

  if (input.coaAccountId !== undefined) {
    if (input.coaAccountId === null || Number(input.coaAccountId) <= 0) {
      patch.coaAccountId = null;
    } else {
      const cid = Number(input.coaAccountId);
      const [coa] = await db
        .select({ id: chartOfAccounts.id })
        .from(chartOfAccounts)
        .where(and(eq(chartOfAccounts.id, cid), eq(chartOfAccounts.companyId, companyId)))
        .limit(1);
      if (!coa) {
        throw new Error('Akun COA yang dipilih tidak berada dalam entitas perusahaan aktif.');
      }
      patch.coaAccountId = cid;
    }
  }

  if (input.journalId !== undefined) {
    if (input.journalId === null || Number(input.journalId) <= 0) {
      patch.journalId = null;
    } else {
      const jid = Number(input.journalId);
      const [j] = await db
        .select({ id: journals.id })
        .from(journals)
        .where(and(eq(journals.id, jid), eq(journals.companyId, companyId)))
        .limit(1);
      if (!j) {
        throw new Error('Jurnal yang dipilih tidak berada dalam entitas perusahaan aktif.');
      }
      patch.journalId = jid;
    }
  }

  if (input.isActive !== undefined) {
    patch.isActive = Boolean(input.isActive);
  }

  const [updated] = await db
    .update(bankAccounts)
    .set(patch)
    .where(and(eq(bankAccounts.id, bankAccountId), eq(bankAccounts.companyId, companyId)))
    .returning();

  await writeAuditLog(db, {
    companyId,
    userId: ctx.actorUserId ?? userId,
    action: 'update_bank_account',
    entityType: 'bank_account',
    entityId: updated.id,
    summary: `Memperbarui rekening bank ${updated.bankName} (${updated.accountNumber})`,
    beforeJson: JSON.stringify(existing),
    afterJson: JSON.stringify(updated),
  });

  return updated;
}

export async function updateTaxConfiguration(
  userId: number,
  taxId: number,
  input: {
    name?: string;
    rate?: number | string;
    taxAccountId?: number | null;
    isActive?: boolean;
  },
  ctx?: Step7Context
) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;

  const [existing] = await db
    .select()
    .from(taxConfigurations)
    .where(and(eq(taxConfigurations.id, taxId), eq(taxConfigurations.companyId, companyId)))
    .limit(1);

  if (!existing) {
    throw new Error('Konfigurasi pajak tidak ditemukan pada perusahaan aktif.');
  }

  const patch: Partial<typeof taxConfigurations.$inferInsert> = {};

  if (input.name !== undefined) {
    const clean = String(input.name).trim().slice(0, 80);
    if (!clean) throw new Error('Nama pajak wajib diisi.');
    patch.name = clean;
  }

  if (input.rate !== undefined) {
    const numRate = Number(input.rate);
    if (!Number.isFinite(numRate) || numRate < 0 || numRate > 30) {
      throw new Error('Tarif pajak harus antara 0% hingga 30%.');
    }
    patch.rate = numRate.toFixed(2);
  }

  if (input.taxAccountId !== undefined) {
    if (input.taxAccountId === null || Number(input.taxAccountId) <= 0) {
      patch.taxAccountId = null;
    } else {
      const aid = Number(input.taxAccountId);
      const [coa] = await db
        .select({ id: chartOfAccounts.id })
        .from(chartOfAccounts)
        .where(and(eq(chartOfAccounts.id, aid), eq(chartOfAccounts.companyId, companyId)))
        .limit(1);
      if (!coa) {
        throw new Error('Akun COA pajak yang dipilih tidak berada dalam entitas perusahaan aktif.');
      }
      patch.taxAccountId = aid;
    }
  }

  if (input.isActive !== undefined) {
    patch.isActive = Boolean(input.isActive);
  }

  const [updated] = await db
    .update(taxConfigurations)
    .set(patch)
    .where(and(eq(taxConfigurations.id, taxId), eq(taxConfigurations.companyId, companyId)))
    .returning();

  await writeAuditLog(db, {
    companyId,
    userId: ctx.actorUserId ?? userId,
    action: 'update_tax_configuration',
    entityType: 'tax_configuration',
    entityId: updated.id,
    summary: `Memperbarui pajak ${updated.code} (${updated.name}): tarif ${updated.rate}%, aktif=${updated.isActive}`,
    beforeJson: JSON.stringify(existing),
    afterJson: JSON.stringify(updated),
  });

  return updated;
}

export async function listJournalEntriesWithItems(
  ctx?: Step7Context,
  filters?: { state?: string; journalId?: number; dateFrom?: string; dateTo?: string; limit?: number }
) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  const conditions = [eq(journalEntries.companyId, companyId)];
  if (filters?.state) conditions.push(eq(journalEntries.state, filters.state));
  if (filters?.journalId) conditions.push(eq(journalEntries.journalId, filters.journalId));

  const entries = await db
    .select()
    .from(journalEntries)
    .where(and(...conditions))
    .orderBy(desc(journalEntries.entryDate), desc(journalEntries.id))
    .limit(filters?.limit ?? 200);

  const filteredEntries = entries.filter((e) => {
    if (filters?.dateFrom && e.entryDate < filters.dateFrom) return false;
    if (filters?.dateTo && e.entryDate > filters.dateTo) return false;
    return true;
  });

  const entryIds = filteredEntries.map((e) => e.id);
  const items =
    entryIds.length > 0
      ? await db
          .select()
          .from(journalItems)
          .where(and(eq(journalItems.companyId, companyId), inArray(journalItems.journalEntryId, entryIds)))
          .orderBy(asc(journalItems.id))
      : [];

  return { entries: filteredEntries, items };
}

export async function createManualJournalEntry(
  userId: number,
  input: {
    journalId?: number | null;
    entryDate?: string;
    ref?: string;
    notes?: string;
    autoPost?: boolean;
    lines: Array<{
      accountId: number;
      partnerId?: number | null;
      label: string;
      debit: number;
      credit: number;
    }>;
  },
  ctx?: Step7Context
) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;

  return db.transaction(async (tx) => {
    const meta = await resolveCompanyMeta(tx, companyId, ctx);
    const { journals: companyJournals } = await ensureCompanyAccountingDefaults(
      tx,
      userId,
      companyId,
      meta.code,
      meta.companyRole
    );

    const chosenJournal =
      (input.journalId ? companyJournals.find((j) => j.id === input.journalId) : undefined) ||
      companyJournals.find((j) => j.code === 'MISC' || j.journalType === 'general') ||
      companyJournals[0];

    const res = await createAndPostJournalEntryInTx(tx, {
      companyId,
      journalId: chosenJournal?.id ?? null,
      entryDate: input.entryDate || todayDate(),
      ref: input.ref || 'Memorial Manual',
      sourceDocType: 'manual_journal',
      sourceDocId: null,
      notes: input.notes || null,
      actorUserId: ctx.actorUserId ?? userId,
      autoPost: input.autoPost !== false,
      lines: input.lines,
    });

    await writeAuditLog(tx, {
      companyId,
      userId: ctx.actorUserId ?? userId,
      action: 'create_manual_journal',
      entityType: 'journal_entry',
      entityId: res.entry.id,
      summary: `Membuat jurnal manual ${res.entry.entryNumber} (${res.entry.state}) senilai Rp ${res.entry.totalDebit.toLocaleString('id-ID')}`,
      afterJson: JSON.stringify({
        entryNumber: res.entry.entryNumber,
        state: res.entry.state,
        totalDebit: res.entry.totalDebit,
      }),
    });

    return res;
  });
}

export async function postJournalEntry(
  userId: number,
  journalEntryId: number,
  ctx?: Step7Context
) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;

  return db.transaction(async (tx) => {
    const [je] = await tx
      .select()
      .from(journalEntries)
      .where(and(eq(journalEntries.id, journalEntryId), eq(journalEntries.companyId, companyId)))
      .for('update');

    if (!je) throw new Error('Jurnal tidak ditemukan pada entitas perusahaan aktif.');
    if (je.state === 'posted') return { entry: je };
    if (je.state !== 'draft') {
      throw new Error(`Jurnal ${je.entryNumber} berstatus "${je.state}" dan tidak dapat diposting.`);
    }

    const items = await tx
      .select()
      .from(journalItems)
      .where(eq(journalItems.journalEntryId, je.id));

    if (items.length < 2) {
      throw new Error(`Jurnal ${je.entryNumber} wajib memiliki minimal 2 baris item.`);
    }
    const totD = items.reduce((s, i) => s + Number(i.debit || 0), 0);
    const totC = items.reduce((s, i) => s + Number(i.credit || 0), 0);
    if (totD <= 0 || totD !== totC) {
      throw new Error(`Jurnal ${je.entryNumber} tidak seimbang: Debit ${totD} != Credit ${totC}.`);
    }

    const fiscalPeriodId = await assertOpenFiscalPeriod(tx, companyId, je.entryDate);
    const [posted] = await tx
      .update(journalEntries)
      .set({
        state: 'posted',
        fiscalPeriodId,
        totalDebit: totD,
        totalCredit: totC,
        postedByUserId: ctx.actorUserId ?? userId,
        postedAt: new Date(),
      })
      .where(eq(journalEntries.id, je.id))
      .returning();

    await writeAuditLog(tx, {
      companyId,
      userId: ctx.actorUserId ?? userId,
      action: 'post_journal_entry',
      entityType: 'journal_entry',
      entityId: posted.id,
      summary: `Posting jurnal ${posted.entryNumber} (Rp ${totD.toLocaleString('id-ID')})`,
    });

    return { entry: posted, items };
  });
}

export async function reverseJournalEntry(
  userId: number,
  journalEntryId: number,
  input?: { entryDate?: string; reason?: string },
  ctx?: Step7Context
) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;

  return db.transaction(async (tx) => {
    const [orig] = await tx
      .select()
      .from(journalEntries)
      .where(and(eq(journalEntries.id, journalEntryId), eq(journalEntries.companyId, companyId)))
      .for('update');

    if (!orig) throw new Error('Jurnal tidak ditemukan pada perusahaan aktif.');
    if (orig.state === 'reversed') {
      throw new Error(`Jurnal ${orig.entryNumber} sudah pernah dibatalkan/direverse sebelumnya.`);
    }
    if (orig.state !== 'posted') {
      throw new Error(`Hanya jurnal berstatus Posted yang dapat di-reverse.`);
    }

    const origItems = await tx
      .select()
      .from(journalItems)
      .where(eq(journalItems.journalEntryId, orig.id))
      .orderBy(asc(journalItems.id));

    const revDate = (input?.entryDate || todayDate()).slice(0, 10);
    const revRes = await createAndPostJournalEntryInTx(tx, {
      companyId,
      journalId: orig.journalId,
      entryDate: revDate,
      ref: `REV ${orig.entryNumber}${orig.ref ? ` · ${orig.ref}` : ''}`,
      sourceDocType: orig.sourceDocType ? `${orig.sourceDocType}_reversal` : 'reversal',
      sourceDocId: orig.sourceDocId,
      intercompanyTxId: orig.intercompanyTxId,
      reversalOfId: orig.id,
      notes: input?.reason?.trim() || `Pembalikan jurnal ${orig.entryNumber}`,
      actorUserId: ctx.actorUserId ?? userId,
      autoPost: true,
      lines: origItems.map((it) => ({
        accountId: it.accountId,
        partnerId: it.partnerId,
        label: `[Pembalikan] ${it.label}`,
        debit: it.credit,
        credit: it.debit,
      })),
    });

    const [markedOrig] = await tx
      .update(journalEntries)
      .set({ state: 'reversed' })
      .where(eq(journalEntries.id, orig.id))
      .returning();

    if (orig.sourceDocType === 'invoice' && orig.sourceDocId) {
      await tx
        .update(invoices)
        .set({ reversalEntryId: revRes.entry.id })
        .where(and(eq(invoices.id, orig.sourceDocId), eq(invoices.companyId, companyId)));
    }

    await writeAuditLog(tx, {
      companyId,
      userId: ctx.actorUserId ?? userId,
      action: 'reverse_journal_entry',
      entityType: 'journal_entry',
      entityId: revRes.entry.id,
      summary: `Membalik jurnal ${orig.entryNumber} -> ${revRes.entry.entryNumber}`,
      afterJson: JSON.stringify({
        originalEntryId: orig.id,
        reversalEntryId: revRes.entry.id,
        reversalNumber: revRes.entry.entryNumber,
      }),
    });

    return { originalEntry: markedOrig, reversalEntry: revRes.entry, reversalItems: revRes.items };
  });
}

export async function backfillMissingJournalsForCompany(userId: number, ctx?: Step7Context) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;

  return db.transaction(async (tx) => {
    const meta = await resolveCompanyMeta(tx, companyId, ctx);
    await ensureCompanyAccountingDefaults(tx, userId, companyId, meta.code, meta.companyRole);

    const unjournaledInvoices = await tx
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.companyId, companyId),
          inArray(invoices.state, ['posted', 'paid']),
          isNull(invoices.journalEntryId)
        )
      )
      .orderBy(asc(invoices.id));

    let generatedInvoiceJournals = 0;
    for (const inv of unjournaledInvoices) {
      const res = await generateJournalForInvoiceInTx(tx, userId, inv.id, ctx);
      if (res?.entry) generatedInvoiceJournals += 1;
    }

    // Also backfill missing payment journals for historical paid invoices or unjournaled payments
    const unjournaledPayments = await tx
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.companyId, companyId),
          eq(payments.state, 'posted'),
          isNull(payments.journalEntryId)
        )
      )
      .orderBy(asc(payments.id));

    let generatedPaymentJournals = 0;
    for (const pay of unjournaledPayments) {
      if (!pay.invoiceId) continue;
      const [inv] = await tx
        .select()
        .from(invoices)
        .where(and(eq(invoices.id, pay.invoiceId), eq(invoices.companyId, companyId)))
        .limit(1);
      if (!inv) continue;
      const pj = await createPaymentJournalInTx(
        tx,
        userId,
        {
          invoice: inv,
          paymentId: pay.id,
          paymentNumber: pay.paymentNumber,
          payAmount: pay.amount,
          paymentDate: pay.paymentDate,
          paymentMethod: (pay.paymentMethod as 'bank' | 'cash' | 'transfer' | 'giro') || 'bank',
          journalId: pay.journalId,
          reference: pay.reference,
        },
        ctx
      );
      await tx
        .update(payments)
        .set({
          journalId: pj.journalId,
          coaAccountId: pj.coaAccountId,
          journalEntryId: pj.entry.id,
        })
        .where(eq(payments.id, pay.id));
      generatedPaymentJournals += 1;
    }

    // Historical paid invoices that had no payments row at all -> create non-destructive synthetic settlement payment+JE
    const paidInvoicesNoPay = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.companyId, companyId), eq(invoices.state, 'paid')))
      .orderBy(asc(invoices.id));

    for (const inv of paidInvoicesNoPay) {
      if (inv.amount <= 0) continue;
      const existingPays = await tx
        .select({ id: payments.id })
        .from(payments)
        .where(and(eq(payments.invoiceId, inv.id), eq(payments.companyId, companyId)))
        .limit(1);
      if (existingPays.length > 0) continue;

      const payDate = inv.postedAt ? toDateStr(inv.postedAt) : todayDate();
      const paymentNumber = await getNextCompanySequence(
        tx,
        companyId,
        'PAY',
        Number(payDate.slice(0, 4)) || new Date().getFullYear()
      );
      const isInbound = inv.moveType === 'out_invoice' || inv.moveType === 'in_refund';
      const [createdPay] = await tx
        .insert(payments)
        .values({
          companyId,
          paymentNumber,
          paymentType: isInbound ? 'inbound' : 'outbound',
          paymentMethod: 'bank',
          partnerId: inv.partnerId,
          invoiceId: inv.id,
          amount: inv.amount,
          paymentDate: payDate,
          reference: inv.invoiceNumber,
          notes: 'Backfill pelunasan historis',
          intercompanyTxId: inv.intercompanyTxId ?? null,
          state: 'posted',
          createdByUserId: ctx.actorUserId ?? userId,
        })
        .returning();

      const pj = await createPaymentJournalInTx(
        tx,
        userId,
        {
          invoice: inv,
          paymentId: createdPay.id,
          paymentNumber: createdPay.paymentNumber,
          payAmount: inv.amount,
          paymentDate: payDate,
          paymentMethod: 'bank',
          reference: inv.invoiceNumber,
        },
        ctx
      );
      await tx
        .update(payments)
        .set({
          journalId: pj.journalId,
          coaAccountId: pj.coaAccountId,
          journalEntryId: pj.entry.id,
        })
        .where(eq(payments.id, createdPay.id));
      await tx
        .update(invoices)
        .set({ amountPaid: inv.amount, residualAmount: 0 })
        .where(eq(invoices.id, inv.id));
      generatedPaymentJournals += 1;
    }

    return {
      companyId,
      generatedInvoiceJournals,
      generatedPaymentJournals,
    };
  });
}

// ============================================================================
// REAL LEDGER FINANCIAL REPORTING (PURE COMPUTE + DB LOADER)
// ============================================================================

export type AccountingReportType =
  | 'trial_balance'
  | 'profit_loss'
  | 'balance_sheet'
  | 'ar_aging'
  | 'ap_aging'
  | 'general_ledger'
  | 'cash_flow';

export interface LedgerReportInputData {
  companyId: number;
  accounts: Array<{
    id: number;
    code: string;
    name: string;
    accountType: string;
    allowReconcile?: boolean;
  }>;
  entries: Array<{
    id: number;
    companyId: number;
    journalId: number | null;
    entryNumber: string;
    entryDate: string;
    ref: string | null;
    state: string;
    sourceDocType?: string | null;
    sourceDocId?: number | null;
  }>;
  items: Array<{
    id: number;
    companyId: number;
    journalEntryId: number;
    accountId: number;
    partnerId: number | null;
    label: string;
    debit: number;
    credit: number;
    reconciled?: boolean;
    entryDate?: string | null;
  }>;
  invoices: Array<{
    id: number;
    companyId?: number | null;
    invoiceNumber: string;
    invoiceScope?: string | null;
    moveType: string;
    partnerId: number;
    amount: number;
    taxAmount?: number;
    amountPaid?: number;
    residualAmount?: number | null;
    state: string;
    dueDate: string;
    tradingPoRef?: string | null;
  }>;
  partners: Array<{ id: number; name: string }>;
}

function classifyAccountCategory(acc: { code: string; accountType: string }):
  | 'asset'
  | 'liability'
  | 'equity'
  | 'revenue'
  | 'other_revenue'
  | 'cogs'
  | 'expense'
  | 'other_expense' {
  const t = (acc.accountType || '').toLowerCase();
  const c = acc.code || '';
  if (t === 'pendapatan lainnya' || c.startsWith('81')) return 'other_revenue';
  if (t === 'pendapatan' || c.startsWith('4')) return 'revenue';
  if (t === 'harga pokok penjualan' || c.startsWith('5')) return 'cogs';
  if (t === 'pengeluaran lainnya' || c.startsWith('82')) return 'other_expense';
  if (t === 'beban' || t === 'depresiasi' || c.startsWith('6')) return 'expense';
  if (
    t === 'utang' ||
    t === 'kartu kredit' ||
    t === 'kewajiban lancar' ||
    t === 'kewajiban tidak lancar' ||
    c.startsWith('2')
  ) {
    return 'liability';
  }
  if (t === 'ekuitas' || t === 'penghasilan tahun berjalan' || c.startsWith('3') || c.startsWith('91')) {
    return 'equity';
  }
  return 'asset';
}

export function computeAccountingReportFromData(
  data: LedgerReportInputData,
  reportType: AccountingReportType,
  filters?: { dateFrom?: string; dateTo?: string; accountId?: number | null }
) {
  const today = todayDate();
  const dateFrom = filters?.dateFrom || `${today.slice(0, 4)}-01-01`;
  const dateTo = filters?.dateTo || today;
  const companyId = data.companyId;

  const postedEntries = data.entries.filter(
    (e) => e.companyId === companyId && e.state === 'posted' && e.entryDate <= dateTo
  );
  const entryMap = new Map(postedEntries.map((e) => [e.id, e]));
  const partnerMap = new Map(data.partners.map((p) => [p.id, p.name]));
  const accountMap = new Map(data.accounts.map((a) => [a.id, a]));

  const postedItems = data.items.filter(
    (it) => it.companyId === companyId && entryMap.has(it.journalEntryId)
  );

  if (reportType === 'trial_balance') {
    const byAcc = new Map<
      number,
      {
        accountId: number;
        code: string;
        name: string;
        accountType: string;
        openingDebit: number;
        openingCredit: number;
        periodDebit: number;
        periodCredit: number;
      }
    >();

    for (const acc of data.accounts) {
      byAcc.set(acc.id, {
        accountId: acc.id,
        code: acc.code,
        name: acc.name,
        accountType: acc.accountType,
        openingDebit: 0,
        openingCredit: 0,
        periodDebit: 0,
        periodCredit: 0,
      });
    }

    for (const it of postedItems) {
      const je = entryMap.get(it.journalEntryId)!;
      const eDate = it.entryDate || je.entryDate;
      const row = byAcc.get(it.accountId);
      if (!row) continue;
      if (eDate < dateFrom) {
        row.openingDebit += Number(it.debit || 0);
        row.openingCredit += Number(it.credit || 0);
      } else {
        row.periodDebit += Number(it.debit || 0);
        row.periodCredit += Number(it.credit || 0);
      }
    }

    const rows = Array.from(byAcc.values())
      .map((r) => {
        const netEnd = r.openingDebit - r.openingCredit + (r.periodDebit - r.periodCredit);
        return {
          ...r,
          endingDebit: netEnd > 0 ? netEnd : 0,
          endingCredit: netEnd < 0 ? Math.abs(netEnd) : 0,
        };
      })
      .filter(
        (r) =>
          r.openingDebit !== 0 ||
          r.openingCredit !== 0 ||
          r.periodDebit !== 0 ||
          r.periodCredit !== 0
      )
      .sort((a, b) => a.code.localeCompare(b.code));

    const totals = rows.reduce(
      (acc, r) => ({
        openingDebit: acc.openingDebit + r.openingDebit,
        openingCredit: acc.openingCredit + r.openingCredit,
        periodDebit: acc.periodDebit + r.periodDebit,
        periodCredit: acc.periodCredit + r.periodCredit,
        endingDebit: acc.endingDebit + r.endingDebit,
        endingCredit: acc.endingCredit + r.endingCredit,
      }),
      {
        openingDebit: 0,
        openingCredit: 0,
        periodDebit: 0,
        periodCredit: 0,
        endingDebit: 0,
        endingCredit: 0,
      }
    );

    return {
      reportType,
      companyId,
      dateFrom,
      dateTo,
      rows,
      totals,
      isBalanced:
        totals.periodDebit === totals.periodCredit && totals.endingDebit === totals.endingCredit,
    };
  }

  if (reportType === 'profit_loss') {
    const periodItems = postedItems.filter((it) => {
      const eDate = it.entryDate || entryMap.get(it.journalEntryId)!.entryDate;
      return eDate >= dateFrom && eDate <= dateTo;
    });

    const netByAccount = new Map<number, { debit: number; credit: number }>();
    for (const it of periodItems) {
      const cur = netByAccount.get(it.accountId) || { debit: 0, credit: 0 };
      cur.debit += Number(it.debit || 0);
      cur.credit += Number(it.credit || 0);
      netByAccount.set(it.accountId, cur);
    }

    const revenueRows: Array<{ accountId: number; code: string; name: string; amount: number }> = [];
    const cogsRows: Array<{ accountId: number; code: string; name: string; amount: number }> = [];
    const expenseRows: Array<{ accountId: number; code: string; name: string; amount: number }> = [];
    const otherIncomeRows: Array<{ accountId: number; code: string; name: string; amount: number }> = [];
    const otherExpenseRows: Array<{ accountId: number; code: string; name: string; amount: number }> = [];

    for (const acc of data.accounts) {
      const m = netByAccount.get(acc.id);
      if (!m) continue;
      const cat = classifyAccountCategory(acc);
      if (cat === 'revenue') {
        const amt = m.credit - m.debit;
        if (amt !== 0) revenueRows.push({ accountId: acc.id, code: acc.code, name: acc.name, amount: amt });
      } else if (cat === 'other_revenue') {
        const amt = m.credit - m.debit;
        if (amt !== 0) otherIncomeRows.push({ accountId: acc.id, code: acc.code, name: acc.name, amount: amt });
      } else if (cat === 'cogs') {
        const amt = m.debit - m.credit;
        if (amt !== 0) cogsRows.push({ accountId: acc.id, code: acc.code, name: acc.name, amount: amt });
      } else if (cat === 'expense') {
        const amt = m.debit - m.credit;
        if (amt !== 0) expenseRows.push({ accountId: acc.id, code: acc.code, name: acc.name, amount: amt });
      } else if (cat === 'other_expense') {
        const amt = m.debit - m.credit;
        if (amt !== 0) otherExpenseRows.push({ accountId: acc.id, code: acc.code, name: acc.name, amount: amt });
      }
    }

    const totalRevenue = revenueRows.reduce((s, r) => s + r.amount, 0);
    const totalCogs = cogsRows.reduce((s, r) => s + r.amount, 0);
    const grossProfit = totalRevenue - totalCogs;
    const totalOperatingExpense = expenseRows.reduce((s, r) => s + r.amount, 0);
    const operatingProfit = grossProfit - totalOperatingExpense;
    const totalOtherIncome = otherIncomeRows.reduce((s, r) => s + r.amount, 0);
    const totalOtherExpense = otherExpenseRows.reduce((s, r) => s + r.amount, 0);
    const netProfit = operatingProfit + totalOtherIncome - totalOtherExpense;

    return {
      reportType,
      companyId,
      dateFrom,
      dateTo,
      revenueRows,
      cogsRows,
      expenseRows,
      otherIncomeRows,
      otherExpenseRows,
      totalRevenue,
      totalCogs,
      grossProfit,
      totalOperatingExpense,
      operatingProfit,
      totalOtherIncome,
      totalOtherExpense,
      netProfit,
    };
  }

  if (reportType === 'balance_sheet') {
    const netByAccount = new Map<number, { debit: number; credit: number }>();
    for (const it of postedItems) {
      const cur = netByAccount.get(it.accountId) || { debit: 0, credit: 0 };
      cur.debit += Number(it.debit || 0);
      cur.credit += Number(it.credit || 0);
      netByAccount.set(it.accountId, cur);
    }

    const assetRows: Array<{ accountId: number; code: string; name: string; accountType: string; balance: number }> = [];
    const liabilityRows: Array<{ accountId: number; code: string; name: string; accountType: string; balance: number }> = [];
    const equityRows: Array<{ accountId: number; code: string; name: string; accountType: string; balance: number }> = [];
    let currentYearEarnings = 0;

    for (const acc of data.accounts) {
      const m = netByAccount.get(acc.id);
      if (!m) continue;
      const cat = classifyAccountCategory(acc);
      if (cat === 'asset') {
        const bal = m.debit - m.credit;
        if (bal !== 0) assetRows.push({ accountId: acc.id, code: acc.code, name: acc.name, accountType: acc.accountType, balance: bal });
      } else if (cat === 'liability') {
        const bal = m.credit - m.debit;
        if (bal !== 0) liabilityRows.push({ accountId: acc.id, code: acc.code, name: acc.name, accountType: acc.accountType, balance: bal });
      } else if (cat === 'equity') {
        const bal = m.credit - m.debit;
        if (bal !== 0) equityRows.push({ accountId: acc.id, code: acc.code, name: acc.name, accountType: acc.accountType, balance: bal });
      } else if (cat === 'revenue' || cat === 'other_revenue') {
        currentYearEarnings += m.credit - m.debit;
      } else {
        currentYearEarnings -= m.debit - m.credit;
      }
    }

    if (currentYearEarnings !== 0) {
      equityRows.push({
        accountId: -1,
        code: '39999999',
        name: 'Laba/Rugi Tahun Berjalan (Ledger Otomatis)',
        accountType: 'Penghasilan Tahun Berjalan',
        balance: currentYearEarnings,
      });
    }

    const totalAssets = assetRows.reduce((s, r) => s + r.balance, 0);
    const totalLiabilities = liabilityRows.reduce((s, r) => s + r.balance, 0);
    const totalEquity = equityRows.reduce((s, r) => s + r.balance, 0);

    return {
      reportType,
      companyId,
      asOfDate: dateTo,
      assetRows,
      liabilityRows,
      equityRows,
      currentYearEarnings,
      totalAssets,
      totalLiabilities,
      totalEquity,
      totalLiabilitiesAndEquity: totalLiabilities + totalEquity,
      isBalanced: totalAssets === totalLiabilities + totalEquity,
    };
  }

  if (reportType === 'ar_aging' || reportType === 'ap_aging') {
    const isAr = reportType === 'ar_aging';
    const targetMoveTypes = isAr ? new Set(['out_invoice']) : new Set(['in_bill']);
    const asOfMs = new Date(`${dateTo}T00:00:00Z`).getTime();

    const openDocs = data.invoices.filter((inv) => {
      if (inv.companyId && inv.companyId !== companyId) return false;
      if (!targetMoveTypes.has(inv.moveType)) return false;
      if (inv.state !== 'posted') return false;
      const residual =
        inv.residualAmount !== null && inv.residualAmount !== undefined
          ? Math.max(0, Number(inv.residualAmount))
          : Math.max(0, Number(inv.amount || 0) - Number(inv.amountPaid || 0));
      return residual > 0;
    });

    const partnerBuckets = new Map<
      number,
      {
        partnerId: number;
        partnerName: string;
        current: number;
        days1_30: number;
        days31_60: number;
        days61_90: number;
        over90: number;
        total: number;
        documents: Array<{
          invoiceId: number;
          invoiceNumber: string;
          invoiceScope: string | null;
          isIntercompany: boolean;
          dueDate: string;
          daysOverdue: number;
          totalAmount: number;
          amountPaid: number;
          residualAmount: number;
          bucket: 'current' | '1_30' | '31_60' | '61_90' | 'over_90';
        }>;
      }
    >();

    for (const inv of openDocs) {
      const residual =
        inv.residualAmount !== null && inv.residualAmount !== undefined
          ? Math.max(0, Number(inv.residualAmount))
          : Math.max(0, Number(inv.amount || 0) - Number(inv.amountPaid || 0));
      const dueMs = new Date(`${(inv.dueDate || dateTo).slice(0, 10)}T00:00:00Z`).getTime();
      const daysOverdue = Math.max(0, Math.floor((asOfMs - dueMs) / 86400000));
      const bucket: 'current' | '1_30' | '31_60' | '61_90' | 'over_90' =
        daysOverdue <= 0
          ? 'current'
          : daysOverdue <= 30
            ? '1_30'
            : daysOverdue <= 60
              ? '31_60'
              : daysOverdue <= 90
                ? '61_90'
                : 'over_90';

      let row = partnerBuckets.get(inv.partnerId);
      if (!row) {
        row = {
          partnerId: inv.partnerId,
          partnerName: partnerMap.get(inv.partnerId) || `Partner #${inv.partnerId}`,
          current: 0,
          days1_30: 0,
          days31_60: 0,
          days61_90: 0,
          over90: 0,
          total: 0,
          documents: [],
        };
        partnerBuckets.set(inv.partnerId, row);
      }

      if (bucket === 'current') row.current += residual;
      else if (bucket === '1_30') row.days1_30 += residual;
      else if (bucket === '31_60') row.days31_60 += residual;
      else if (bucket === '61_90') row.days61_90 += residual;
      else row.over90 += residual;
      row.total += residual;

      row.documents.push({
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        invoiceScope: inv.invoiceScope ?? null,
        isIntercompany:
          inv.invoiceScope === 'shi_maklon_service' ||
          inv.invoiceScope === 'intercompany_maklon_bill',
        dueDate: inv.dueDate,
        daysOverdue,
        totalAmount: inv.amount,
        amountPaid: Number(inv.amountPaid || 0),
        residualAmount: residual,
        bucket,
      });
    }

    const rows = Array.from(partnerBuckets.values()).sort((a, b) => b.total - a.total);
    const totals = rows.reduce(
      (acc, r) => ({
        current: acc.current + r.current,
        days1_30: acc.days1_30 + r.days1_30,
        days31_60: acc.days31_60 + r.days31_60,
        days61_90: acc.days61_90 + r.days61_90,
        over90: acc.over90 + r.over90,
        total: acc.total + r.total,
      }),
      { current: 0, days1_30: 0, days31_60: 0, days61_90: 0, over90: 0, total: 0 }
    );

    return {
      reportType,
      companyId,
      asOfDate: dateTo,
      rows,
      totals,
    };
  }

  if (reportType === 'cash_flow') {
    const liquidityAcctIds = new Set(
      data.accounts
        .filter(
          (a) =>
            a.code.startsWith('1111') ||
            a.code.startsWith('1112') ||
            (a.accountType || '').toLowerCase() === 'kas dan bank'
        )
        .map((a) => a.id)
    );

    let openingCash = 0;
    const movements: Array<{
      id: number;
      entryId: number;
      entryNumber: string;
      entryDate: string;
      ref: string | null;
      accountCode: string;
      accountName: string;
      partnerName: string | null;
      label: string;
      inflow: number;
      outflow: number;
      netChange: number;
      category: 'operating' | 'intercompany' | 'other';
    }> = [];

    for (const it of postedItems) {
      if (!liquidityAcctIds.has(it.accountId)) continue;
      const je = entryMap.get(it.journalEntryId);
      if (!je) continue;
      const eDate = (it.entryDate || je.entryDate || '').slice(0, 10);
      const debit = Number(it.debit || 0);
      const credit = Number(it.credit || 0);
      const net = debit - credit;
      if (eDate < dateFrom) {
        openingCash += net;
        continue;
      }
      if (eDate <= dateTo) {
        const acc = accountMap.get(it.accountId);
        const isIc =
          je.sourceDocType === 'intercompany' ||
          (it.label || '').toLowerCase().includes('maklon') ||
          (je.ref || '').toLowerCase().includes('ic');
        movements.push({
          id: it.id,
          entryId: je.id,
          entryNumber: je.entryNumber,
          entryDate: eDate,
          ref: je.ref,
          accountCode: acc?.code || '',
          accountName: acc?.name || '',
          partnerName: it.partnerId ? partnerMap.get(it.partnerId) || null : null,
          label: it.label,
          inflow: debit,
          outflow: credit,
          netChange: net,
          category: isIc ? 'intercompany' : je.sourceDocType ? 'operating' : 'other',
        });
      }
    }

    movements.sort(
      (a, b) => a.entryDate.localeCompare(b.entryDate) || a.id - b.id
    );
    const totalInflow = movements.reduce((s, m) => s + m.inflow, 0);
    const totalOutflow = movements.reduce((s, m) => s + m.outflow, 0);
    const netCashChange = totalInflow - totalOutflow;
    const endingCash = openingCash + netCashChange;

    return {
      reportType: 'cash_flow' as const,
      companyId,
      dateFrom,
      dateTo,
      openingCash,
      totalInflow,
      totalOutflow,
      netCashChange,
      endingCash,
      rows: movements,
    };
  }

  // general_ledger
  const ledgerLines = postedItems
    .filter((it) => {
      if (filters?.accountId && it.accountId !== filters.accountId) return false;
      const eDate = it.entryDate || entryMap.get(it.journalEntryId)!.entryDate;
      return eDate >= dateFrom && eDate <= dateTo;
    })
    .map((it) => {
      const je = entryMap.get(it.journalEntryId)!;
      const acc = accountMap.get(it.accountId);
      return {
        id: it.id,
        accountId: it.accountId,
        accountCode: acc?.code || '',
        accountName: acc?.name || '',
        entryId: je.id,
        entryNumber: je.entryNumber,
        entryDate: it.entryDate || je.entryDate,
        ref: je.ref,
        partnerName: it.partnerId ? partnerMap.get(it.partnerId) || null : null,
        label: it.label,
        debit: Number(it.debit || 0),
        credit: Number(it.credit || 0),
        reconciled: Boolean(it.reconciled),
      };
    })
    .sort((a, b) => a.accountCode.localeCompare(b.accountCode) || a.entryDate.localeCompare(b.entryDate) || a.id - b.id);

  return {
    reportType: 'general_ledger' as const,
    companyId,
    dateFrom,
    dateTo,
    rows: ledgerLines,
    totalDebit: ledgerLines.reduce((s, r) => s + r.debit, 0),
    totalCredit: ledgerLines.reduce((s, r) => s + r.credit, 0),
  };
}

export async function generateAccountingReport(
  userId: number,
  reportType: AccountingReportType,
  filters?: { dateFrom?: string; dateTo?: string; accountId?: number | null },
  ctx?: Step7Context
) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  const meta = await resolveCompanyMeta(db, companyId, ctx);
  await ensureCompanyAccountingDefaults(db, userId, companyId, meta.code, meta.companyRole);

  const [acctRows, jeRows, jiRows, invRows, partnerRows] = await runDbTasks([
    () =>
      db
        .select()
        .from(chartOfAccounts)
        .where(eq(chartOfAccounts.companyId, companyId))
        .orderBy(asc(chartOfAccounts.code)),
    () =>
      db
        .select()
        .from(journalEntries)
        .where(and(eq(journalEntries.companyId, companyId), eq(journalEntries.state, 'posted')))
        .orderBy(asc(journalEntries.entryDate), asc(journalEntries.id)),
    () =>
      db
        .select()
        .from(journalItems)
        .where(eq(journalItems.companyId, companyId))
        .orderBy(asc(journalItems.id)),
    () =>
      db
        .select()
        .from(invoices)
        .where(eq(invoices.companyId, companyId)),
    () =>
      db
        .select({ id: partners.id, name: partners.name })
        .from(partners)
        .where(
          and(
            eq(partners.userId, userId),
            or(eq(partners.companyId, companyId), eq(partners.isShared, true), isNull(partners.companyId))
          )
        ),
  ]);

  return computeAccountingReportFromData(
    {
      companyId,
      accounts: acctRows,
      entries: jeRows,
      items: jiRows,
      invoices: invRows,
      partners: partnerRows,
    },
    reportType,
    filters
  );
}

export async function updateFiscalPeriodStatus(
  userId: number,
  periodId: number,
  status: 'open' | 'locked' | 'closed',
  ctx?: Step7Context
) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  if (!['open', 'locked', 'closed'].includes(status)) {
    throw new Error('Status periode fiskal harus open, locked, atau closed.');
  }

  const [existing] = await db
    .select()
    .from(fiscalPeriods)
    .where(and(eq(fiscalPeriods.id, periodId), eq(fiscalPeriods.companyId, companyId)))
    .limit(1);

  if (!existing) {
    throw new Error('Periode fiskal tidak ditemukan pada perusahaan aktif.');
  }

  const [updated] = await db
    .update(fiscalPeriods)
    .set({ status })
    .where(and(eq(fiscalPeriods.id, periodId), eq(fiscalPeriods.companyId, companyId)))
    .returning();

  await writeAuditLog(db, {
    companyId,
    userId: ctx.actorUserId ?? userId,
    action: 'update_fiscal_period',
    entityType: 'fiscal_period',
    entityId: updated.id,
    summary: `Mengubah status periode fiskal ${updated.name} menjadi ${status}`,
    afterJson: JSON.stringify({ periodId: updated.id, name: updated.name, status }),
  });

  return updated;
}

