import { ErpWorkspace } from '../types/erp';

export type LedgerCategory =
  | 'asset'
  | 'liability'
  | 'equity'
  | 'revenue'
  | 'other_revenue'
  | 'cogs'
  | 'expense'
  | 'other_expense';

export function classifyAccountCategory(acc: { code: string; accountType: string }): LedgerCategory {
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

function getActiveCompanyLedgerScope(data: ErpWorkspace) {
  const companyId = data.activeCompany?.id ?? null;
  const accounts = (data.accounts || []).filter((a) => !companyId || !a.companyId || a.companyId === companyId);
  const entries = (data.journalEntries || []).filter(
    (e) => (!companyId || e.companyId === companyId) && e.state === 'posted'
  );
  const entryMap = new Map(entries.map((e) => [e.id, e]));
  const items = (data.journalItems || []).filter(
    (it) => (!companyId || it.companyId === companyId) && entryMap.has(it.journalEntryId)
  );
  const invoices = (data.invoices || []).filter((i) => !companyId || !i.companyId || i.companyId === companyId);
  const payments = (data.payments || []).filter((p) => !companyId || p.companyId === companyId);
  return { companyId, accounts, entries, entryMap, items, invoices, payments };
}

export function computeLedgerCashAndLiquidity(data: ErpWorkspace) {
  const { accounts, items, invoices, payments } = getActiveCompanyLedgerScope(data);
  const liquidityAcctIds = new Set(
    accounts
      .filter(
        (a) =>
          a.code.startsWith('1111') ||
          a.code.startsWith('1112') ||
          a.accountType.toLowerCase() === 'kas dan bank'
      )
      .map((a) => a.id)
  );

  let ledgerLiquidity = 0;
  let hasLiquidityMoves = false;
  for (const it of items) {
    if (liquidityAcctIds.has(it.accountId)) {
      hasLiquidityMoves = true;
      ledgerLiquidity += Number(it.debit || 0) - Number(it.credit || 0);
    }
  }

  if (hasLiquidityMoves) {
    return { balance: ledgerLiquidity, fromLedger: true };
  }

  const paidIn = payments
    .filter((p) => p.state === 'posted' && p.paymentType === 'inbound')
    .reduce((s, p) => s + Number(p.amount || 0), 0);
  const paidOut = payments
    .filter((p) => p.state === 'posted' && p.paymentType === 'outbound')
    .reduce((s, p) => s + Number(p.amount || 0), 0);
  if (payments.length > 0) {
    return { balance: paidIn - paidOut, fromLedger: false };
  }

  const fallbackIn = invoices
    .filter((i) => i.moveType === 'out_invoice' && i.state === 'paid')
    .reduce((s, i) => s + Number(i.amount || 0), 0);
  const fallbackOut = invoices
    .filter((i) => i.moveType === 'in_bill' && i.state === 'paid')
    .reduce((s, i) => s + Number(i.amount || 0), 0);
  return { balance: fallbackIn - fallbackOut, fromLedger: false };
}

export function computeTaxSummaryFromLedger(data: ErpWorkspace) {
  const { accounts, items, invoices } = getActiveCompanyLedgerScope(data);
  const cfg = data.accountingConfig;
  const ppnOutAcctId =
    cfg?.ppnOutAccountId || accounts.find((a) => a.code === '21210010')?.id || null;
  const ppnInAcctId =
    cfg?.ppnInAccountId || accounts.find((a) => a.code === '11210030')?.id || null;

  let ledgerPpnOut = 0;
  let ledgerPpnIn = 0;
  for (const it of items) {
    if (ppnOutAcctId && it.accountId === ppnOutAcctId) {
      ledgerPpnOut += Number(it.credit || 0) - Number(it.debit || 0);
    }
    if (ppnInAcctId && it.accountId === ppnInAcctId) {
      ledgerPpnIn += Number(it.debit || 0) - Number(it.credit || 0);
    }
  }

  const postedSales = invoices.filter(
    (i) => i.moveType === 'out_invoice' && (i.state === 'posted' || i.state === 'paid')
  );
  const postedBills = invoices.filter(
    (i) => i.moveType === 'in_bill' && (i.state === 'posted' || i.state === 'paid')
  );

  const dppSales = postedSales.reduce(
    (s, i) => s + Math.max(0, Number(i.amount || 0) - Number(i.taxAmount || 0)),
    0
  );
  const dppBills = postedBills.reduce(
    (s, i) => s + Math.max(0, Number(i.amount || 0) - Number(i.taxAmount || 0)),
    0
  );

  const hasTaxLedger = items.some(
    (it) => (ppnOutAcctId && it.accountId === ppnOutAcctId) || (ppnInAcctId && it.accountId === ppnInAcctId)
  );
  const ppnKeluaran = hasTaxLedger
    ? ledgerPpnOut
    : postedSales.reduce((s, i) => s + Number(i.taxAmount || 0), 0);
  const ppnMasukan = hasTaxLedger
    ? ledgerPpnIn
    : postedBills.reduce((s, i) => s + Number(i.taxAmount || 0), 0);

  return {
    dppSales,
    dppBills,
    ppnKeluaran,
    ppnMasukan,
    ppnNet: ppnKeluaran - ppnMasukan,
    salesCount: postedSales.length,
    billsCount: postedBills.length,
    fromLedger: hasTaxLedger,
  };
}

export function computeTrialBalanceFromWorkspace(
  data: ErpWorkspace,
  dateFrom: string,
  dateTo: string
) {
  const { accounts, entries, entryMap, items } = getActiveCompanyLedgerScope(data);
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

  for (const acc of accounts) {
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

  for (const it of items) {
    const je = entryMap.get(it.journalEntryId);
    if (!je) continue;
    const eDate = (it.entryDate || je.entryDate || '').slice(0, 10);
    if (eDate > dateTo) continue;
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
    postedEntryCount: entries.filter((e) => e.entryDate <= dateTo).length,
    rows,
    totals,
    isBalanced:
      totals.periodDebit === totals.periodCredit && totals.endingDebit === totals.endingCredit,
  };
}

export function computeProfitAndLossFromWorkspace(
  data: ErpWorkspace,
  dateFrom: string,
  dateTo: string
) {
  const { accounts, entryMap, items } = getActiveCompanyLedgerScope(data);
  const netByAccount = new Map<number, { debit: number; credit: number }>();

  for (const it of items) {
    const je = entryMap.get(it.journalEntryId);
    if (!je) continue;
    const eDate = (it.entryDate || je.entryDate || '').slice(0, 10);
    if (eDate < dateFrom || eDate > dateTo) continue;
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

  for (const acc of [...accounts].sort((a, b) => a.code.localeCompare(b.code))) {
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

export function computeBalanceSheetFromWorkspace(data: ErpWorkspace, asOfDate: string) {
  const { accounts, entryMap, items } = getActiveCompanyLedgerScope(data);
  const netByAccount = new Map<number, { debit: number; credit: number }>();

  for (const it of items) {
    const je = entryMap.get(it.journalEntryId);
    if (!je) continue;
    const eDate = (it.entryDate || je.entryDate || '').slice(0, 10);
    if (eDate > asOfDate) continue;
    const cur = netByAccount.get(it.accountId) || { debit: 0, credit: 0 };
    cur.debit += Number(it.debit || 0);
    cur.credit += Number(it.credit || 0);
    netByAccount.set(it.accountId, cur);
  }

  const assetRows: Array<{ accountId: number; code: string; name: string; accountType: string; balance: number }> = [];
  const liabilityRows: Array<{ accountId: number; code: string; name: string; accountType: string; balance: number }> = [];
  const equityRows: Array<{ accountId: number; code: string; name: string; accountType: string; balance: number }> = [];
  let currentYearEarnings = 0;

  for (const acc of [...accounts].sort((a, b) => a.code.localeCompare(b.code))) {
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
    asOfDate,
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

export function computeAgingFromWorkspace(
  data: ErpWorkspace,
  kind: 'ar_aging' | 'ap_aging',
  asOfDate: string
) {
  const { invoices } = getActiveCompanyLedgerScope(data);
  const partnerMap = new Map((data.partners || []).map((p) => [p.id, p.name]));
  const targetMoveType = kind === 'ar_aging' ? 'out_invoice' : 'in_bill';
  const asOfMs = new Date(`${asOfDate}T00:00:00Z`).getTime();

  const openDocs = invoices.filter((inv) => {
    if (inv.moveType !== targetMoveType || inv.state !== 'posted') return false;
    const residual =
      inv.residualAmount !== null && inv.residualAmount !== undefined
        ? Math.max(0, Number(inv.residualAmount))
        : Math.max(0, Number(inv.amount || 0) - Number(inv.amountPaid || 0));
    return residual > 0;
  });

  const byPartner = new Map<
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
      hasIntercompany: boolean;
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
      }>;
    }
  >();

  for (const inv of openDocs) {
    const residual =
      inv.residualAmount !== null && inv.residualAmount !== undefined
        ? Math.max(0, Number(inv.residualAmount))
        : Math.max(0, Number(inv.amount || 0) - Number(inv.amountPaid || 0));
    const dueMs = new Date(`${(inv.dueDate || asOfDate).slice(0, 10)}T00:00:00Z`).getTime();
    const daysOverdue = Math.max(0, Math.floor((asOfMs - dueMs) / 86400000));
    const isIntercompany =
      inv.invoiceScope === 'shi_maklon_service' ||
      inv.invoiceScope === 'intercompany_maklon_bill';

    let row = byPartner.get(inv.partnerId);
    if (!row) {
      row = {
        partnerId: inv.partnerId,
        partnerName: partnerMap.get(inv.partnerId) || `Mitra #${inv.partnerId}`,
        current: 0,
        days1_30: 0,
        days31_60: 0,
        days61_90: 0,
        over90: 0,
        total: 0,
        hasIntercompany: false,
        documents: [],
      };
      byPartner.set(inv.partnerId, row);
    }

    if (isIntercompany) row.hasIntercompany = true;
    if (daysOverdue <= 0) row.current += residual;
    else if (daysOverdue <= 30) row.days1_30 += residual;
    else if (daysOverdue <= 60) row.days31_60 += residual;
    else if (daysOverdue <= 90) row.days61_90 += residual;
    else row.over90 += residual;
    row.total += residual;

    row.documents.push({
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      invoiceScope: inv.invoiceScope ?? null,
      isIntercompany,
      dueDate: inv.dueDate,
      daysOverdue,
      totalAmount: inv.amount,
      amountPaid: Number(inv.amountPaid || 0),
      residualAmount: residual,
    });
  }

  const rows = Array.from(byPartner.values()).sort((a, b) => b.total - a.total);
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

  return { rows, totals };
}

export function computeCashFlowFromWorkspace(
  data: ErpWorkspace,
  dateFrom: string,
  dateTo: string
) {
  const { accounts, entryMap, items } = getActiveCompanyLedgerScope(data);
  const partnerMap = new Map((data.partners || []).map((p) => [p.id, p.name]));
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const liquidityAcctIds = new Set(
    accounts
      .filter(
        (a) =>
          a.code.startsWith('1111') ||
          a.code.startsWith('1112') ||
          (a.accountType || '').toLowerCase() === 'kas dan bank'
      )
      .map((a) => a.id)
  );

  let openingCash = 0;
  const rows: Array<{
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

  for (const it of items) {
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
      rows.push({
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

  rows.sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.id - b.id);
  const totalInflow = rows.reduce((s, r) => s + r.inflow, 0);
  const totalOutflow = rows.reduce((s, r) => s + r.outflow, 0);
  const netCashChange = totalInflow - totalOutflow;
  return {
    dateFrom,
    dateTo,
    openingCash,
    totalInflow,
    totalOutflow,
    netCashChange,
    endingCash: openingCash + netCashChange,
    rows,
  };
}

