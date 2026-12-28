import type PDFDocumentType from 'pdfkit';
import { and, asc, eq, inArray, or } from 'drizzle-orm';
import { db, runDbTasks } from '../db/index.ts';
import { getDocumentPrintTemplateForPdf } from '../db/documentPrintTemplates.ts';
import {
  buildDefaultDocumentPrintTemplate,
  DocumentPrintTemplateConfig,
  normalizeDocumentPrintTemplate,
  PrintTableColumnKey,
  PrintTextBlockStyle,
  TemplateDocumentType,
} from './documentPrintTemplates.ts';
import { buildDocumentQrMatrix } from './qrMatrix.ts';
import {
  bankAccounts,
  boms,
  companies,
  companyAccountingConfigs,
  companySettings,
  customerDeliveryOrderLines,
  customerDeliveryOrders,
  deliveryInstructionLines,
  deliveryInstructions,
  expenseCategories,
  expenseReports,
  expenses,
  internalWarehouseDoLines,
  internalWarehouseDos,
  invoiceLines,
  invoices,
  journalEntries,
  partners,
  payments,
  pricelists,
  products,
  purchaseOrderLines,
  purchaseOrders,
  repairOrderLines,
  repairOrderOperations,
  repairOrders,
  salesOrderLines,
  salesOrders,
  userCompanies,
  users,
} from '../db/schema.ts';
import type { CompanyAccessInfo } from '../db/companies.ts';
import type {
  PreferenceDateFormat,
  PreferenceLanguage,
  PreferenceNumberFormat,
} from '../types/erp.ts';
import {
  ActiveFormattingConfig,
  formatDate,
  formatDateTime,
  formatDocumentCurrency,
  formatQty,
  getDocumentFormattingConfig,
  getStateLabel,
  INVOICE_STATE_LABEL,
  PO_STATE_LABEL,
  SO_STATE_LABEL,
} from './format.ts';
import { docT, translateDefaultTemplateText } from './documentI18n.ts';
import { isExternalDocumentType } from './documentLanguage.ts';

export const VALID_PRINTABLE_DOCUMENT_TYPES = [
  'sales_order',
  'purchase_order',
  'delivery_instruction',
  'internal_do',
  'customer_do',
  'invoice',
  'payment_receipt',
  'shipping_label',
  'expense_claim',
  'expense_report',
  'repair_order',
] as const;

export type PrintableDocumentType = (typeof VALID_PRINTABLE_DOCUMENT_TYPES)[number];

export class DocumentPdfError extends Error {
  status: number;
  code: string;

  constructor(code: string, status: number, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export interface DocumentPdfRequestContext {
  workspaceUserId: number;
  actorUserId: number;
  activeCompany: CompanyAccessInfo;
  allowedCompanies: CompanyAccessInfo[];
  allowedCompanyIds: number[];
  userRole: string;
  preferences: {
    language: PreferenceLanguage;
    numberFormat: PreferenceNumberFormat;
    dateFormat: PreferenceDateFormat;
  };
}

interface PdfTableColumn {
  key: string;
  label: string;
  width: number;
  align?: 'left' | 'right' | 'center';
  mono?: boolean;
}

interface PdfTableRow {
  kind?: 'item' | 'section' | 'note';
  cells: Record<string, string>;
}

interface PdfMetaLine {
  label: string;
  value: string;
  mono?: boolean;
  bold?: boolean;
}

interface PdfSummaryLine {
  label: string;
  value: string;
  bold?: boolean;
  highlight?: boolean;
}

interface PdfRenderPayload {
  templateDocType: TemplateDocumentType;
  filename: string;
  docNumber: string;
  ownerCompany: {
    id: number;
    code: string;
    legalName: string;
    shortName: string;
    companyRole: string;
    npwp: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    bpomFacilityCode: string | null;
    logoUrl: string | null;
  };
  accentHex: string;
  categoryLabel: string;
  title: string;
  statusText: string;
  leftCardTitle: string;
  leftCardLines: PdfMetaLine[];
  rightCardTitle: string;
  rightCardLines: PdfMetaLine[];
  columns: PdfTableColumn[];
  rows: PdfTableRow[];
  summaryLines?: PdfSummaryLine[];
  bankBox?: {
    title: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    dueDateText?: string | null;
  } | null;
  docDateDisplay?: string;
  dueDateDisplay?: string | null;
  recipientInfo?: {
    name: string;
    phone?: string | null;
    address: string;
  } | null;
  expeditionInfo?: {
    carrierName?: string | null;
    vehiclePlate?: string | null;
    driverName?: string | null;
    trackingNumber?: string | null;
  } | null;
  totalKoli?: number | null;
  notesTitle?: string;
  notesText?: string | null;
  footerNote?: string | null;
  signatures: string[];
  lang: PreferenceLanguage;
}

const STANDARD_COLUMN_LAYOUT: Record<
  PrintTableColumnKey,
  { width: number; align: 'left' | 'right' | 'center'; mono?: boolean }
> = {
  no: { width: 24, align: 'center', mono: true },
  sku: { width: 64, align: 'left', mono: true },
  description: { width: 165, align: 'left' },
  batchNumber: { width: 68, align: 'left', mono: true },
  expiredDate: { width: 58, align: 'center', mono: true },
  qty: { width: 46, align: 'right', mono: true },
  uom: { width: 40, align: 'center' },
  unitPrice: { width: 68, align: 'right', mono: true },
  discount: { width: 44, align: 'right', mono: true },
  tax: { width: 50, align: 'right', mono: true },
  subtotal: { width: 74, align: 'right', mono: true },
  notes: { width: 80, align: 'left' },
};

function sanitizePdfText(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u2192/g, '->')
    .replace(/[^\x09\x0A\x20-\xFF]/g, ' ');
}

function sanitizeFilename(raw: string): string {
  return (
    raw
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'document'
  );
}

function hasPerm(
  ctx: DocumentPdfRequestContext,
  moduleKey: string,
  actionKey: string,
  requireCrossCompanyFinanceIfHomeShi = false
): boolean {
  if (ctx.activeCompany.role === 'admin' || ctx.userRole === 'admin') {
    return true;
  }
  if (!ctx.activeCompany.allowedModules.includes(moduleKey)) {
    return false;
  }
  const actions = ctx.activeCompany.allowedActions?.[moduleKey] || [];
  if (!actions.includes(actionKey)) {
    return false;
  }
  if (requireCrossCompanyFinanceIfHomeShi) {
    const homeCompany =
      ctx.allowedCompanies.find((c) => c.isDefault) ?? ctx.allowedCompanies[0];
    const isShiFinanceWorkingInTrading =
      homeCompany &&
      homeCompany.id !== ctx.activeCompany.id &&
      homeCompany.companyRole === 'manufacturer_maklon' &&
      ctx.activeCompany.companyRole === 'trading';
    if (isShiFinanceWorkingInTrading && !ctx.activeCompany.canCrossCompanyFinance) {
      return false;
    }
  }
  return true;
}

function isSupportedPdfKitImageBuffer(buf: Buffer): boolean {
  if (!Buffer.isBuffer(buf) || buf.length < 8) return false;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return true;
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return true;
  }
  return false;
}

async function fetchCompanyLogoBuffer(logoUrl: string | null | undefined): Promise<Buffer | null> {
  if (!logoUrl || typeof logoUrl !== 'string') return null;
  const trimmed = logoUrl.trim();
  if (!trimmed) return null;

  try {
    if (trimmed.startsWith('data:image/')) {
      const commaIdx = trimmed.indexOf(',');
      if (commaIdx === -1) return null;
      const header = trimmed.slice(0, commaIdx).toLowerCase();
      if (!header.includes('base64')) return null;
      const b64 = trimmed.slice(commaIdx + 1);
      const buf = Buffer.from(b64, 'base64');
      return isSupportedPdfKitImageBuffer(buf) ? buf : null;
    }

    if (!/^https?:\/\//i.test(trimmed)) {
      return null;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    try {
      const resp = await fetch(trimmed, {
        signal: controller.signal,
        headers: { Accept: 'image/png,image/jpeg,image/*' },
      });
      if (!resp.ok) return null;
      const arrayBuf = await resp.arrayBuffer();
      if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 2_500_000) {
        return null;
      }
      const buf = Buffer.from(arrayBuf);
      return isSupportedPdfKitImageBuffer(buf) ? buf : null;
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return null;
  }
}

const DI_STATUS_LABELS: Record<string, { id: string; en: string }> = {
  draft: { id: 'Draft DI', en: 'Draft DI' },
  sent_to_warehouse: { id: 'Dikirim ke Gudang', en: 'Sent to Warehouse' },
  in_progress: { id: 'Proses Picking', en: 'Picking In Progress' },
  completed: { id: 'Selesai Dikirim', en: 'Completed' },
  cancelled: { id: 'Dibatalkan', en: 'Cancelled' },
};

const INT_DO_STATUS_LABELS: Record<string, { id: string; en: string }> = {
  draft: { id: 'Draft DO Internal', en: 'Draft Internal DO' },
  picking: { id: 'Sedang Picking', en: 'Picking' },
  ready: { id: 'Siap Validasi Gudang', en: 'Ready for Validation' },
  done: { id: 'Tervalidasi (Stok Dipotong 1x)', en: 'Validated (Stock Deducted 1x)' },
  cancelled: { id: 'Dibatalkan', en: 'Cancelled' },
};

const CUST_DO_TRACKING_LABELS: Record<string, { id: string; en: string }> = {
  preparing: { id: 'Disiapkan', en: 'Preparing' },
  dispatched: { id: 'Berangkat', en: 'Dispatched' },
  in_transit: { id: 'Dalam Perjalanan', en: 'In Transit' },
  delivered_to_customer: { id: 'Diterima Customer', en: 'Delivered to Customer' },
  cancelled: { id: 'Dibatalkan', en: 'Cancelled' },
};

function labelText(
  lang: PreferenceLanguage,
  idText: string,
  enText: string
): string {
  return lang === 'en' ? enText : idText;
}

function fmtMoney(amount: string | number | null | undefined, lang: PreferenceLanguage): string {
  return formatDocumentCurrency(amount, lang);
}

function resolveEffectiveDocLang(
  docType: string,
  ctx: DocumentPdfRequestContext,
  requestedLang?: PreferenceLanguage
): PreferenceLanguage {
  if (requestedLang === 'id' || requestedLang === 'en') {
    return requestedLang;
  }
  if (isExternalDocumentType(docType)) {
    return 'id';
  }
  return ctx.preferences.language === 'en' ? 'en' : 'id';
}

async function loadCompanyContextBundle(companyId: number) {
  const [companyRows, settingRows, acctCfgRows, bankRows] = await runDbTasks([
    () => db.select().from(companies).where(eq(companies.id, companyId)).limit(1),
    () => db.select().from(companySettings).where(eq(companySettings.companyId, companyId)).limit(1),
    () =>
      db
        .select()
        .from(companyAccountingConfigs)
        .where(eq(companyAccountingConfigs.companyId, companyId))
        .limit(1),
    () =>
      db
        .select()
        .from(bankAccounts)
        .where(and(eq(bankAccounts.companyId, companyId), eq(bankAccounts.isActive, true)))
        .orderBy(asc(bankAccounts.id)),
  ]);

  const company = companyRows[0];
  if (!company) {
    throw new DocumentPdfError(
      'COMPANY_NOT_FOUND',
      404,
      'Data entitas perusahaan pemilik dokumen tidak ditemukan.'
    );
  }
  return {
    company,
    settings: settingRows[0] ?? null,
    accountingConfig: acctCfgRows[0] ?? null,
    activeBanks: bankRows,
  };
}

function getAccentHex(companyRole: string, settingsAccent?: string | null): string {
  if (settingsAccent && /^#[0-9a-fA-F]{6}$/.test(settingsAccent)) {
    return settingsAccent;
  }
  return companyRole === 'trading' ? '#017E84' : '#2E7D32';
}

async function buildInvoicePayload(
  invoiceId: number,
  ctx: DocumentPdfRequestContext,
  fmtCfg: ActiveFormattingConfig
): Promise<PdfRenderPayload> {
  const lang = fmtCfg.language;
  const [inv] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), eq(invoices.userId, ctx.workspaceUserId)))
    .limit(1);

  if (!inv) {
    throw new DocumentPdfError('DOCUMENT_NOT_FOUND', 404, 'Dokumen faktur/tagihan tidak ditemukan.');
  }

  const isBill = inv.moveType === 'in_bill' || inv.moveType === 'in_refund';
  const allowed = isBill
    ? hasPerm(ctx, 'invoicing', 'view', true) || hasPerm(ctx, 'purchase', 'view')
    : hasPerm(ctx, 'invoicing', 'view', true) || hasPerm(ctx, 'sales', 'view');

  if (!allowed) {
    throw new DocumentPdfError(
      'PERMISSION_DENIED',
      403,
      `Anda tidak memiliki hak akses untuk melihat/mencetak ${isBill ? 'Vendor Bill' : 'Faktur'} ini.`
    );
  }

  if (!inv.companyId || inv.companyId !== ctx.activeCompany.id) {
    throw new DocumentPdfError(
      'COMPANY_ISOLATION_DENIED',
      403,
      'Akses ditolak: Dokumen ini milik entitas perusahaan lain. Pindah ke perusahaan pemilik dokumen untuk mencetak.'
    );
  }

  const bundle = await loadCompanyContextBundle(inv.companyId);
  const [partnerRows, invLineRows, soRows, poRows, intDoRows, custDoRows] =
    await runDbTasks([
      () => db.select().from(partners).where(eq(partners.id, inv.partnerId)).limit(1),
      () =>
        db
          .select()
          .from(invoiceLines)
          .where(eq(invoiceLines.invoiceId, inv.id))
          .orderBy(asc(invoiceLines.lineOrder), asc(invoiceLines.id)),
      () =>
        inv.salesOrderId
          ? db.select().from(salesOrders).where(eq(salesOrders.id, inv.salesOrderId)).limit(1)
          : Promise.resolve([]),
      () =>
        inv.purchaseOrderId
          ? db.select().from(purchaseOrders).where(eq(purchaseOrders.id, inv.purchaseOrderId)).limit(1)
          : Promise.resolve([]),
      () =>
        inv.internalWarehouseDoId
          ? db
              .select()
              .from(internalWarehouseDos)
              .where(eq(internalWarehouseDos.id, inv.internalWarehouseDoId))
              .limit(1)
          : Promise.resolve([]),
      () =>
        inv.customerDoId
          ? db
              .select()
              .from(customerDeliveryOrders)
              .where(eq(customerDeliveryOrders.id, inv.customerDoId))
              .limit(1)
          : Promise.resolve([]),
    ]);

  const partner = partnerRows[0] ?? null;
  const so = soRows[0] ?? null;
  const po = poRows[0] ?? null;
  const intDo = intDoRows[0] ?? null;
  const custDo = custDoRows[0] ?? null;

  const productList = await db.select().from(products);
  const productMap = new Map(productList.map((p) => [p.id, p]));

  // Fallback lines for Vendor Bill from PO if invoice_lines is empty
  let tableRows: PdfTableRow[] = [];
  if (invLineRows.length > 0) {
    tableRows = invLineRows.map((line, idx) => {
      const prod = line.productId ? productMap.get(line.productId) : null;
      return {
        kind: 'item',
        cells: {
          no: String(idx + 1),
          sku: sanitizePdfText(prod?.sku || '-'),
          description: sanitizePdfText(line.description),
          batchNumber: '-',
          expiredDate: '-',
          qty: formatQty(line.qty, fmtCfg),
          uom: sanitizePdfText(line.uom || prod?.uom || 'Unit'),
          unitPrice: fmtMoney(line.unitPrice, lang),
          discount: '0%',
          tax:
            Number(line.taxRate || 0) > 0 || Number(line.taxAmount || 0) > 0
              ? `${fmtMoney(line.taxAmount, lang)} (${Number(line.taxRate || 0)}%)`
              : '-',
          subtotal: fmtMoney(line.subtotal, lang),
          notes: '-',
        },
      };
    });
  } else if (isBill && inv.purchaseOrderId) {
    const poLines = await db
      .select()
      .from(purchaseOrderLines)
      .where(eq(purchaseOrderLines.purchaseOrderId, inv.purchaseOrderId))
      .orderBy(asc(purchaseOrderLines.lineOrder), asc(purchaseOrderLines.id));

    if (poLines.length > 0) {
      tableRows = poLines.map((pl, idx) => {
        const prod = pl.productId ? productMap.get(pl.productId) : null;
        return {
          kind: 'item',
          cells: {
            no: String(idx + 1),
            sku: sanitizePdfText(prod?.sku || '-'),
            description: sanitizePdfText(pl.description),
            batchNumber: '-',
            expiredDate: '-',
            qty: formatQty(pl.qtyOrdered, fmtCfg),
            uom: sanitizePdfText(pl.uom || prod?.uom || 'Unit'),
            unitPrice: fmtMoney(pl.unitCost, lang),
            discount: '0%',
            tax: Number(pl.taxRate || 0) > 0 ? `${Number(pl.taxRate)}%` : '-',
            subtotal: fmtMoney(pl.subtotal, lang),
            notes: '-',
          },
        };
      });
    } else if (po) {
      const poProd = po.productId ? productMap.get(po.productId) ?? null : null;
      tableRows = [
        {
          kind: 'item',
          cells: {
            no: '1',
            sku: sanitizePdfText(poProd?.sku || '-'),
            description: sanitizePdfText(poProd ? poProd.name : inv.description),
            batchNumber: '-',
            expiredDate: '-',
            qty: formatQty(po.qty, fmtCfg),
            uom: sanitizePdfText(poProd?.uom || 'Unit'),
            unitPrice: fmtMoney(po.unitCost, lang),
            discount: '0%',
            tax: Number(inv.taxAmount || 0) > 0 ? fmtMoney(inv.taxAmount, lang) : '-',
            subtotal: fmtMoney(Math.max(0, inv.amount - (inv.taxAmount || 0)), lang),
            notes: '-',
          },
        },
      ];
    }
  }

  if (tableRows.length === 0) {
    const dpp = Math.max(0, Number(inv.amount || 0) - Number(inv.taxAmount || 0));
    tableRows = [
      {
        kind: 'item',
        cells: {
          no: '1',
          sku: '-',
          description: sanitizePdfText(inv.description),
          batchNumber: '-',
          expiredDate: '-',
          qty: '1',
          uom: 'Lot',
          unitPrice: fmtMoney(dpp, lang),
          discount: '0%',
          tax: Number(inv.taxAmount || 0) > 0 ? fmtMoney(inv.taxAmount, lang) : '-',
          subtotal: fmtMoney(dpp, lang),
          notes: '-',
        },
      },
    ];
  }

  const totalAmount = Number(inv.amount || 0);
  const taxAmount = Number(inv.taxAmount || 0);
  const untaxedAmount =
    invLineRows.length > 0
      ? invLineRows.reduce((s, l) => s + Number(l.subtotal || 0), 0)
      : Math.max(0, totalAmount - taxAmount);
  const amountPaid = Number(inv.amountPaid || 0);
  const residualAmount =
    inv.residualAmount !== null && inv.residualAmount !== undefined
      ? Number(inv.residualAmount)
      : Math.max(0, totalAmount - amountPaid);

  const stateEntry = getStateLabel(INVOICE_STATE_LABEL, inv.state, lang);
  const docDateRaw = inv.postedAt || inv.createdAt || inv.dueDate;

  let title: string;
  let categoryLabel: string;
  if (inv.moveType === 'in_bill') {
    categoryLabel = labelText(lang, 'AKUNTANSI PEMBELIAN', 'ACCOUNTS PAYABLE');
    title = labelText(lang, 'VENDOR BILL / TAGIHAN PEMASOK', 'VENDOR BILL');
  } else if (inv.moveType === 'out_refund') {
    categoryLabel = labelText(lang, 'NOTA KREDIT', 'CREDIT NOTE');
    title = labelText(lang, 'NOTA KREDIT PELANGGAN', 'CUSTOMER CREDIT NOTE');
  } else if (inv.invoiceScope === 'shi_maklon_service') {
    categoryLabel = labelText(lang, 'TAGIHAN JASA MAKLON', 'MAKLON SERVICE BILLING');
    title = labelText(lang, 'INVOICE JASA MAKLON', 'MAKLON SERVICE INVOICE');
  } else {
    categoryLabel = labelText(lang, 'FAKTUR PENJUALAN', 'ACCOUNTS RECEIVABLE');
    title = labelText(lang, 'FAKTUR PENJUALAN', 'SALES INVOICE');
  }

  const leftCardLines: PdfMetaLine[] = [
    {
      label: labelText(lang, 'Nama Mitra', 'Name'),
      value: partner?.name || '-',
      bold: true,
    },
    ...(partner?.address
      ? [{ label: labelText(lang, 'Alamat', 'Address'), value: partner.address }]
      : []),
    ...(partner?.npwp ? [{ label: 'NPWP', value: partner.npwp, mono: true }] : []),
    ...(partner?.phone || partner?.email
      ? [
          {
            label: labelText(lang, 'Kontak', 'Contact'),
            value: [partner.phone, partner.email].filter(Boolean).join(' · '),
          },
        ]
      : []),
    ...(isBill && inv.shippingAddress
      ? [
          {
            label: labelText(lang, 'Tujuan Ship-To', 'Ship-To'),
            value: inv.shippingAddress,
          },
        ]
      : []),
  ];

  const rightCardLines: PdfMetaLine[] = [
    {
      label: labelText(lang, 'No. Dokumen', 'Document No.'),
      value: inv.invoiceNumber,
      mono: true,
      bold: true,
    },
    {
      label: labelText(lang, 'Tanggal', 'Date'),
      value: formatDate(docDateRaw, fmtCfg),
      mono: true,
    },
    {
      label: labelText(lang, 'Jatuh Tempo', 'Due Date'),
      value: formatDate(inv.dueDate, fmtCfg),
      mono: true,
    },
    ...(inv.paymentTerm
      ? [{ label: labelText(lang, 'Termin', 'Payment Term'), value: inv.paymentTerm }]
      : []),
    ...(so
      ? [
          {
            label: labelText(lang, 'Ref. Sales Order', 'Sales Order Ref.'),
            value: so.orderNumber,
            mono: true,
          },
        ]
      : []),
    ...(custDo
      ? [
          {
            label: labelText(lang, 'Ref. Surat Jalan', 'Delivery Order Ref.'),
            value: custDo.suratJalanNumber,
            mono: true,
          },
        ]
      : []),
    ...(intDo
      ? [
          {
            label: labelText(lang, 'Ref. Internal DO', 'Internal DO Ref.'),
            value: intDo.doNumber,
            mono: true,
          },
        ]
      : []),
    ...(inv.tradingPoRef || po
      ? [
          {
            label: labelText(lang, 'Ref. PO', 'PO Ref.'),
            value: inv.tradingPoRef || po?.poNumber || '-',
            mono: true,
          },
        ]
      : []),
  ];

  // Default Bank Account for Outgoing Invoices (and available as fallback for bills if enabled)
  let bankBox: PdfRenderPayload['bankBox'] = null;
  if (bundle.activeBanks.length > 0) {
    const defaultCoaId = bundle.accountingConfig?.bankDefaultAccountId ?? null;
    const preferredBank =
      (defaultCoaId
        ? bundle.activeBanks.find((b) => b.coaAccountId === defaultCoaId)
        : undefined) ?? bundle.activeBanks[0];
    if (preferredBank) {
      bankBox = {
        title: labelText(lang, 'INFORMASI BANK & PEMBAYARAN', 'BANK & PAYMENT DETAILS'),
        bankName: preferredBank.bankName,
        accountNumber: preferredBank.accountNumber,
        accountName: preferredBank.accountName,
        dueDateText: inv.dueDate ? formatDate(inv.dueDate, fmtCfg) : null,
      };
    }
  }

  return {
    templateDocType: isBill ? 'vendor_bill' : 'invoice',
    filename: `${sanitizeFilename(inv.invoiceNumber)}.pdf`,
    docNumber: inv.invoiceNumber,
    docDateDisplay: formatDate(docDateRaw, fmtCfg),
    dueDateDisplay: inv.dueDate ? formatDate(inv.dueDate, fmtCfg) : null,
    ownerCompany: bundle.company,
    accentHex: getAccentHex(bundle.company.companyRole, bundle.settings?.accentColor),
    categoryLabel,
    title,
    statusText: stateEntry.label,
    leftCardTitle: isBill
      ? labelText(lang, 'PEMASOK / VENDOR', 'VENDOR / SUPPLIER')
      : labelText(lang, 'DITAGIHKAN KEPADA', 'BILL TO'),
    leftCardLines,
    rightCardTitle: labelText(lang, 'INFORMASI DOKUMEN', 'DOCUMENT DETAILS'),
    rightCardLines,
    recipientInfo: {
      name: partner?.name || '-',
      phone: partner?.phone || null,
      address: (isBill && inv.shippingAddress) || partner?.address || '-',
    },
    expeditionInfo: custDo
      ? {
          carrierName: custDo.carrierName,
          vehiclePlate: custDo.vehiclePlate,
          driverName: custDo.driverName,
          trackingNumber: custDo.trackingNumber,
        }
      : null,
    columns: [
      { key: 'no', label: 'No', ...STANDARD_COLUMN_LAYOUT.no },
      { key: 'sku', label: 'SKU', ...STANDARD_COLUMN_LAYOUT.sku },
      {
        key: 'description',
        label: labelText(lang, 'Deskripsi Item / Jasa', 'Item / Service Description'),
        ...STANDARD_COLUMN_LAYOUT.description,
      },
      { key: 'batchNumber', label: 'No. Batch', ...STANDARD_COLUMN_LAYOUT.batchNumber },
      { key: 'expiredDate', label: 'Exp. Date', ...STANDARD_COLUMN_LAYOUT.expiredDate },
      { key: 'qty', label: 'Qty', ...STANDARD_COLUMN_LAYOUT.qty },
      { key: 'uom', label: labelText(lang, 'Satuan', 'UoM'), ...STANDARD_COLUMN_LAYOUT.uom },
      {
        key: 'unitPrice',
        label: labelText(lang, 'Harga Satuan', 'Unit Price'),
        ...STANDARD_COLUMN_LAYOUT.unitPrice,
      },
      { key: 'discount', label: labelText(lang, 'Diskon', 'Disc.'), ...STANDARD_COLUMN_LAYOUT.discount },
      { key: 'tax', label: labelText(lang, 'Pajak', 'Tax'), ...STANDARD_COLUMN_LAYOUT.tax },
      { key: 'subtotal', label: 'Subtotal', ...STANDARD_COLUMN_LAYOUT.subtotal },
      { key: 'notes', label: labelText(lang, 'Keterangan', 'Notes'), ...STANDARD_COLUMN_LAYOUT.notes },
    ],
    rows: tableRows,
    summaryLines: [
      {
        label: labelText(lang, 'Subtotal (DPP)', 'Untaxed Amount'),
        value: fmtMoney(untaxedAmount, lang),
      },
      {
        label: labelText(lang, 'Pajak (PPN)', 'Tax'),
        value: fmtMoney(taxAmount, lang),
      },
      {
        label: labelText(lang, 'Total Tagihan', 'Grand Total'),
        value: fmtMoney(totalAmount, lang),
        bold: true,
        highlight: true,
      },
      ...(amountPaid > 0
        ? [
            {
              label: labelText(lang, 'Sudah Dibayar', 'Amount Paid'),
              value: fmtMoney(amountPaid, lang),
            },
            {
              label: labelText(lang, 'Sisa Tagihan', 'Balance Due'),
              value: fmtMoney(residualAmount, lang),
              bold: true,
            },
          ]
        : []),
    ],
    bankBox,
    notesTitle: labelText(lang, 'Keterangan', 'Notes'),
    notesText: inv.description,
    footerNote: bundle.settings?.invoiceFooterNote || null,
    signatures: isBill
      ? [
          labelText(lang, 'Dibuat Oleh (Purchasing / Admin)', 'Prepared By'),
          labelText(lang, 'Disetujui (Finance)', 'Approved By (Finance)'),
        ]
      : [
          labelText(lang, 'Hormat Kami (Finance)', 'Authorized Signature'),
          labelText(lang, 'Penerima / Pelanggan', 'Customer Acknowledgment'),
        ],
    lang,
  };
}

async function buildCustomerDoPayload(
  customerDoId: number,
  ctx: DocumentPdfRequestContext,
  fmtCfg: ActiveFormattingConfig
): Promise<PdfRenderPayload> {
  const lang = fmtCfg.language;
  const allowed =
    hasPerm(ctx, 'sales', 'view') ||
    hasPerm(ctx, 'inventory', 'view') ||
    hasPerm(ctx, 'invoicing', 'view');

  if (!allowed) {
    throw new DocumentPdfError(
      'PERMISSION_DENIED',
      403,
      'Anda tidak memiliki hak akses untuk melihat/mencetak Surat Jalan Customer.'
    );
  }

  const [cdo] = await db
    .select()
    .from(customerDeliveryOrders)
    .where(eq(customerDeliveryOrders.id, customerDoId))
    .limit(1);

  if (!cdo) {
    throw new DocumentPdfError('DOCUMENT_NOT_FOUND', 404, 'Surat Jalan Customer tidak ditemukan.');
  }

  if (cdo.companyId !== ctx.activeCompany.id) {
    throw new DocumentPdfError(
      'COMPANY_ISOLATION_DENIED',
      403,
      'Akses ditolak: Surat Jalan ini milik entitas perusahaan lain.'
    );
  }

  const bundle = await loadCompanyContextBundle(cdo.companyId);
  const [partnerRows, lineRows, trdSoRows, intDoRows, soLineRows] = await runDbTasks([
    () =>
      cdo.customerId
        ? db.select().from(partners).where(eq(partners.id, cdo.customerId)).limit(1)
        : Promise.resolve([]),
    () =>
      db
        .select()
        .from(customerDeliveryOrderLines)
        .where(eq(customerDeliveryOrderLines.customerDoId, cdo.id))
        .orderBy(asc(customerDeliveryOrderLines.id)),
    () =>
      cdo.tradingSalesOrderId
        ? db.select().from(salesOrders).where(eq(salesOrders.id, cdo.tradingSalesOrderId)).limit(1)
        : Promise.resolve([]),
    () =>
      db
        .select()
        .from(internalWarehouseDos)
        .where(eq(internalWarehouseDos.id, cdo.internalWarehouseDoId))
        .limit(1),
    () =>
      cdo.tradingSalesOrderId
        ? db
            .select()
            .from(salesOrderLines)
            .where(eq(salesOrderLines.salesOrderId, cdo.tradingSalesOrderId))
        : Promise.resolve([]),
  ]);

  const productList = await db.select().from(products);
  const productMap = new Map(productList.map((p) => [p.id, p]));

  const customer = partnerRows[0] ?? null;
  const trdSo = trdSoRows[0] ?? null;
  const intDo = intDoRows[0] ?? null;

  const soPriceByProductId = new Map<number, number>();
  for (const sl of soLineRows) {
    if (sl.productId && !soPriceByProductId.has(sl.productId)) {
      soPriceByProductId.set(sl.productId, Number(sl.unitPrice || 0));
    }
  }
  if (trdSo?.productId && !soPriceByProductId.has(trdSo.productId)) {
    soPriceByProductId.set(trdSo.productId, Number(trdSo.unitPrice || 0));
  }

  const statusEntry = CUST_DO_TRACKING_LABELS[cdo.trackingStatus] || {
    id: cdo.trackingStatus,
    en: cdo.trackingStatus,
  };

  const intDoLineRows = intDo
    ? await db
        .select()
        .from(internalWarehouseDoLines)
        .where(eq(internalWarehouseDoLines.internalDoId, intDo.id))
    : [];
  const expiryByProductBatch = new Map<string, string>();
  for (const il of intDoLineRows) {
    if (il.expiryDate) {
      expiryByProductBatch.set(`${il.productId}:${il.batchNumber || ''}`, il.expiryDate);
    }
  }

  let totalValue = 0;
  const rows: PdfTableRow[] = lineRows.map((line, idx) => {
    const prod = productMap.get(line.productId);
    const unitPrice = soPriceByProductId.get(line.productId) ?? 0;
    const lineSub = Math.round(Number(line.qtyDelivered || 0) * unitPrice);
    totalValue += lineSub;
    const rawExp = expiryByProductBatch.get(`${line.productId}:${line.batchNumber || ''}`) || null;
    const desc = sanitizePdfText(prod?.name || docT(lang, 'lbl.productFallback', { id: line.productId }));
    return {
      kind: 'item',
      cells: {
        no: String(idx + 1),
        sku: sanitizePdfText(prod?.sku || '-'),
        description: desc,
        product: desc,
        batchNumber: sanitizePdfText(line.batchNumber || '-'),
        expiredDate: rawExp ? formatDate(rawExp, fmtCfg) : '-',
        qty: formatQty(line.qtyDelivered, fmtCfg),
        uom: sanitizePdfText(prod?.uom || 'Unit'),
        unitPrice: unitPrice > 0 ? fmtMoney(unitPrice, lang) : '-',
        discount: '-',
        tax: '-',
        subtotal: lineSub > 0 ? fmtMoney(lineSub, lang) : '-',
        notes: sanitizePdfText(intDo ? `Ref: ${intDo.doNumber}` : '-'),
      },
    };
  });

  const totalQty = lineRows.reduce((s, l) => s + Number(l.qtyDelivered || 0), 0);
  const bankInfo = bundle.activeBanks[0]
    ? {
        title: labelText(lang, 'INFORMASI BANK & PEMBAYARAN', 'BANK & PAYMENT DETAILS'),
        bankName: bundle.activeBanks[0].bankName,
        accountNumber: bundle.activeBanks[0].accountNumber,
        accountName: bundle.activeBanks[0].accountName,
        dueDateText: null,
      }
    : null;

  return {
    templateDocType: 'customer_do',
    filename: `${sanitizeFilename(cdo.suratJalanNumber)}.pdf`,
    docNumber: cdo.suratJalanNumber,
    docDateDisplay: formatDate(cdo.issuedAt, fmtCfg),
    ownerCompany: bundle.company,
    accentHex: getAccentHex(bundle.company.companyRole, bundle.settings?.accentColor),
    categoryLabel: labelText(lang, 'DOKUMEN PENGIRIMAN RESMI', 'OFFICIAL DELIVERY NOTE'),
    title: labelText(lang, 'SURAT JALAN', 'CUSTOMER DELIVERY ORDER'),
    statusText: lang === 'en' ? statusEntry.en : statusEntry.id,
    leftCardTitle: labelText(lang, 'KEPADA / TUJUAN PENGIRIMAN', 'DELIVER TO'),
    leftCardLines: [
      {
        label: labelText(lang, 'Pelanggan', 'Customer'),
        value: customer?.name || '-',
        bold: true,
      },
      {
        label: labelText(lang, 'Alamat Kirim', 'Shipping Address'),
        value: cdo.shippingAddress || customer?.address || '-',
      },
      ...(customer?.phone
        ? [{ label: labelText(lang, 'Telepon', 'Phone'), value: customer.phone }]
        : []),
    ],
    rightCardTitle: labelText(lang, 'DETAIL SURAT JALAN', 'DELIVERY DETAILS'),
    rightCardLines: [
      {
        label: labelText(lang, 'No. Surat Jalan', 'DO Number'),
        value: cdo.suratJalanNumber,
        mono: true,
        bold: true,
      },
      {
        label: labelText(lang, 'Tanggal Terbit', 'Issue Date'),
        value: formatDate(cdo.issuedAt, fmtCfg),
        mono: true,
      },
      ...(trdSo
        ? [
            {
              label: labelText(lang, 'No. Sales Order', 'Sales Order No.'),
              value: trdSo.orderNumber,
              mono: true,
            },
          ]
        : []),
      ...(trdSo?.customerOrderRef
        ? [
            {
              label: labelText(lang, 'Ref. PO Customer', 'Customer PO Ref.'),
              value: trdSo.customerOrderRef,
              mono: true,
            },
          ]
        : []),
      ...(intDo
        ? [
            {
              label: labelText(lang, 'Ref. Internal DO', 'Internal DO Ref.'),
              value: intDo.doNumber,
              mono: true,
            },
          ]
        : []),
      ...(cdo.trackingNumber
        ? [
            {
              label: labelText(lang, 'No. Resi / AWB', 'Tracking No.'),
              value: cdo.trackingNumber,
              mono: true,
            },
          ]
        : []),
    ],
    recipientInfo: {
      name: customer?.name || '-',
      phone: customer?.phone || null,
      address: cdo.shippingAddress || customer?.address || '-',
    },
    expeditionInfo: {
      carrierName: cdo.carrierName,
      vehiclePlate: cdo.vehiclePlate,
      driverName: cdo.driverName,
      trackingNumber: cdo.trackingNumber,
    },
    columns: [
      { key: 'no', label: 'No', ...STANDARD_COLUMN_LAYOUT.no },
      { key: 'sku', label: 'SKU', ...STANDARD_COLUMN_LAYOUT.sku },
      {
        key: 'description',
        label: labelText(lang, 'Nama Barang / Produk', 'Product Description'),
        ...STANDARD_COLUMN_LAYOUT.description,
      },
      { key: 'batchNumber', label: labelText(lang, 'No. Batch / Lot', 'Batch / Lot'), ...STANDARD_COLUMN_LAYOUT.batchNumber },
      { key: 'expiredDate', label: 'Exp. Date', ...STANDARD_COLUMN_LAYOUT.expiredDate },
      { key: 'qty', label: labelText(lang, 'Qty Kirim', 'Qty Delivered'), ...STANDARD_COLUMN_LAYOUT.qty },
      { key: 'uom', label: labelText(lang, 'Satuan', 'UoM'), ...STANDARD_COLUMN_LAYOUT.uom },
      {
        key: 'unitPrice',
        label: labelText(lang, 'Harga Satuan', 'Unit Price'),
        ...STANDARD_COLUMN_LAYOUT.unitPrice,
      },
      { key: 'discount', label: labelText(lang, 'Diskon', 'Disc.'), ...STANDARD_COLUMN_LAYOUT.discount },
      { key: 'tax', label: labelText(lang, 'Pajak', 'Tax'), ...STANDARD_COLUMN_LAYOUT.tax },
      {
        key: 'subtotal',
        label: labelText(lang, 'Total Harga', 'Subtotal'),
        ...STANDARD_COLUMN_LAYOUT.subtotal,
      },
      { key: 'notes', label: labelText(lang, 'Keterangan', 'Notes'), ...STANDARD_COLUMN_LAYOUT.notes },
    ],
    rows,
    summaryLines: [
      {
        label: labelText(lang, 'Total Baris Item', 'Total Line Items'),
        value: String(rows.length),
      },
      {
        label: labelText(lang, 'Total Kuantitas', 'Total Quantity'),
        value: formatQty(totalQty, fmtCfg),
        bold: true,
        highlight: true,
      },
      ...(totalValue > 0
        ? [
            {
              label: labelText(lang, 'Total Nilai Barang', 'Total Value'),
              value: fmtMoney(totalValue, lang),
              bold: true,
            },
          ]
        : []),
    ],
    bankBox: bankInfo,
    notesTitle: labelText(lang, 'Catatan Pengiriman', 'Delivery Notes'),
    notesText:
      cdo.notes ||
      labelText(
        lang,
        'Harap periksa kesesuaian jumlah dan nomor batch saat barang diterima.',
        'Please inspect item quantities and batch numbers upon receipt.'
      ),
    signatures: [
      labelText(lang, 'Pengirim', 'Shipped By'),
      labelText(lang, 'Pengemudi / Ekspedisi', 'Driver / Carrier'),
      labelText(lang, 'Penerima (Customer)', 'Received By'),
    ],
    lang,
  };
}

async function buildSalesOrderPayload(
  salesOrderId: number,
  ctx: DocumentPdfRequestContext,
  fmtCfg: ActiveFormattingConfig
): Promise<PdfRenderPayload> {
  const lang = fmtCfg.language;
  const allowed = hasPerm(ctx, 'sales', 'view') || hasPerm(ctx, 'invoicing', 'view');
  if (!allowed) {
    throw new DocumentPdfError(
      'PERMISSION_DENIED',
      403,
      'Anda tidak memiliki hak akses untuk melihat/mencetak Sales Order.'
    );
  }

  const [so] = await db
    .select()
    .from(salesOrders)
    .where(and(eq(salesOrders.id, salesOrderId), eq(salesOrders.userId, ctx.workspaceUserId)))
    .limit(1);

  if (!so) {
    throw new DocumentPdfError('DOCUMENT_NOT_FOUND', 404, 'Sales Order tidak ditemukan.');
  }

  if (!so.companyId || so.companyId !== ctx.activeCompany.id) {
    throw new DocumentPdfError(
      'COMPANY_ISOLATION_DENIED',
      403,
      'Akses ditolak: Sales Order ini milik entitas perusahaan lain.'
    );
  }

  const bundle = await loadCompanyContextBundle(so.companyId);
  const [partnerRows, soLines] = await runDbTasks([
    () => db.select().from(partners).where(eq(partners.id, so.clientId)).limit(1),
    () =>
      db
        .select()
        .from(salesOrderLines)
        .where(eq(salesOrderLines.salesOrderId, so.id))
        .orderBy(asc(salesOrderLines.lineOrder), asc(salesOrderLines.id)),
  ]);

  const productList = await db.select().from(products);
  const productMap = new Map(productList.map((p) => [p.id, p]));

  const partner = partnerRows[0] ?? null;
  let tableRows: PdfTableRow[] = [];
  let untaxedTotal = 0;
  let taxTotal = 0;

  if (soLines.length > 0) {
    let itemIdx = 0;
    for (const line of soLines) {
      if (line.lineType === 'section') {
        tableRows.push({
          kind: 'section',
          cells: {
            description: sanitizePdfText(line.description),
          },
        });
      } else if (line.lineType === 'note') {
        tableRows.push({
          kind: 'note',
          cells: {
            description: sanitizePdfText(line.description),
          },
        });
      } else {
        itemIdx += 1;
        const prod = line.productId ? productMap.get(line.productId) : null;
        const sub = Number(line.subtotal || 0);
        const rate = Number(line.taxRate || 0);
        const lineTax = Math.round((sub * rate) / 100);
        untaxedTotal += sub;
        taxTotal += lineTax;
        tableRows.push({
          kind: 'item',
          cells: {
            no: String(itemIdx),
            sku: sanitizePdfText(prod?.sku || '-'),
            description: sanitizePdfText(line.description),
            batchNumber: '-',
            expiredDate: '-',
            qty: formatQty(line.qtyOrdered, fmtCfg),
            uom: sanitizePdfText(line.uom || prod?.uom || 'Unit'),
            unitPrice: fmtMoney(line.unitPrice, lang),
            discount: '0%',
            tax: rate > 0 ? `${rate}%` : '-',
            subtotal: fmtMoney(sub, lang),
            notes: '-',
          },
        });
      }
    }
  } else {
    const prod = so.productId ? productMap.get(so.productId) ?? null : null;
    const bom = so.bomId
      ? await db.select().from(boms).where(eq(boms.id, so.bomId)).limit(1).then((r) => r[0])
      : null;
    const sub = Math.round(Number(so.qtyOrdered || 0) * Number(so.unitPrice || 0));
    untaxedTotal = sub > 0 ? sub : Number(so.totalAmount || 0);
    taxTotal = Math.max(0, Number(so.totalAmount || 0) - untaxedTotal);
    tableRows = [
      {
        kind: 'item',
        cells: {
          no: '1',
          sku: sanitizePdfText(prod?.sku || '-'),
          description: sanitizePdfText(
            prod
              ? `${prod.name}${bom ? ` (${bom.code})` : ''}`
              : docT(lang, 'lbl.soItemFallback', { num: so.orderNumber })
          ),
          batchNumber: '-',
          expiredDate: '-',
          qty: formatQty(so.qtyOrdered, fmtCfg),
          uom: sanitizePdfText(prod?.uom || 'Unit'),
          unitPrice: fmtMoney(so.unitPrice, lang),
          discount: '0%',
          tax: '-',
          subtotal: fmtMoney(untaxedTotal, lang),
          notes: '-',
        },
      },
    ];
  }

  const grandTotal = Number(so.totalAmount || untaxedTotal + taxTotal);
  const effectiveTax = taxTotal > 0 ? taxTotal : Math.max(0, grandTotal - untaxedTotal);
  const stateEntry = getStateLabel(SO_STATE_LABEL, so.state, lang);
  const isDraft = so.state === 'draft';
  const isMaklon = so.soScope === 'shi_maklon_service';
  const bankInfo = bundle.activeBanks[0]
    ? {
        title: labelText(lang, 'INFORMASI BANK & PEMBAYARAN', 'BANK & PAYMENT DETAILS'),
        bankName: bundle.activeBanks[0].bankName,
        accountNumber: bundle.activeBanks[0].accountNumber,
        accountName: bundle.activeBanks[0].accountName,
        dueDateText: so.expiryDate ? formatDate(so.expiryDate, fmtCfg) : null,
      }
    : null;

  return {
    templateDocType: 'sales_order',
    filename: `${sanitizeFilename(so.orderNumber)}.pdf`,
    docNumber: so.orderNumber,
    docDateDisplay: formatDate(so.orderDate, fmtCfg),
    dueDateDisplay: so.expiryDate ? formatDate(so.expiryDate, fmtCfg) : null,
    ownerCompany: bundle.company,
    accentHex: getAccentHex(bundle.company.companyRole, bundle.settings?.accentColor),
    categoryLabel: isMaklon
      ? labelText(lang, 'ORDER JASA MAKLON', 'MAKLON SERVICE ORDER')
      : labelText(lang, 'PENJUALAN PELANGGAN', 'CUSTOMER SALES'),
    title: isDraft
      ? labelText(lang, 'PENAWARAN HARGA / QUOTATION', 'SALES QUOTATION')
      : labelText(lang, 'SALES ORDER', 'SALES ORDER'),
    statusText: stateEntry.label,
    leftCardTitle: isMaklon
      ? labelText(lang, 'PEMESAN / TRADING PARTNER', 'CLIENT / TRADING ENTITY')
      : labelText(lang, 'PELANGGAN', 'CUSTOMER'),
    leftCardLines: [
      { label: labelText(lang, 'Nama', 'Name'), value: partner?.name || '-', bold: true },
      ...(partner?.address
        ? [{ label: labelText(lang, 'Alamat', 'Address'), value: partner.address }]
        : []),
      ...(partner?.npwp ? [{ label: 'NPWP', value: partner.npwp, mono: true }] : []),
      ...(partner?.phone || partner?.email
        ? [
            {
              label: labelText(lang, 'Kontak', 'Contact'),
              value: [partner.phone, partner.email].filter(Boolean).join(' · '),
            },
          ]
        : []),
    ],
    rightCardTitle: labelText(lang, 'DETAIL ORDER', 'ORDER DETAILS'),
    rightCardLines: [
      {
        label: labelText(lang, 'No. Order', 'Order No.'),
        value: so.orderNumber,
        mono: true,
        bold: true,
      },
      {
        label: labelText(lang, 'Tgl Order', 'Order Date'),
        value: formatDate(so.orderDate, fmtCfg),
        mono: true,
      },
      {
        label: labelText(lang, 'Target Kirim', 'Commitment Date'),
        value: formatDate(so.commitmentDate, fmtCfg),
        mono: true,
      },
      ...(so.expiryDate
        ? [
            {
              label: labelText(lang, 'Berlaku s/d', 'Valid Until'),
              value: formatDate(so.expiryDate, fmtCfg),
              mono: true,
            },
          ]
        : []),
      ...(so.paymentTerm
        ? [{ label: labelText(lang, 'Termin', 'Payment Term'), value: so.paymentTerm }]
        : []),
      ...(so.dpPercent > 0
        ? [
            {
              label: labelText(lang, 'Uang Muka (DP)', 'Down Payment'),
              value: `${so.dpPercent}% (${so.dpPaid ? labelText(lang, 'Lunas', 'Paid') : labelText(lang, 'Belum', 'Unpaid')})`,
            },
          ]
        : []),
      ...(so.customerOrderRef
        ? [{ label: labelText(lang, 'Ref. PO Pelanggan', 'Customer Ref.'), value: so.customerOrderRef, mono: true }]
        : []),
      ...(so.tradingPoRef
        ? [{ label: labelText(lang, 'Ref. PO Maklon', 'Maklon PO Ref.'), value: so.tradingPoRef, mono: true }]
        : []),
    ],
    recipientInfo: {
      name: partner?.name || '-',
      phone: partner?.phone || null,
      address: partner?.address || '-',
    },
    columns: [
      { key: 'no', label: 'No', ...STANDARD_COLUMN_LAYOUT.no },
      { key: 'sku', label: 'SKU', ...STANDARD_COLUMN_LAYOUT.sku },
      {
        key: 'description',
        label: labelText(lang, 'Produk / Deskripsi', 'Product / Description'),
        ...STANDARD_COLUMN_LAYOUT.description,
      },
      { key: 'batchNumber', label: 'No. Batch', ...STANDARD_COLUMN_LAYOUT.batchNumber },
      { key: 'expiredDate', label: 'Exp. Date', ...STANDARD_COLUMN_LAYOUT.expiredDate },
      { key: 'qty', label: 'Qty', ...STANDARD_COLUMN_LAYOUT.qty },
      { key: 'uom', label: labelText(lang, 'Satuan', 'UoM'), ...STANDARD_COLUMN_LAYOUT.uom },
      {
        key: 'unitPrice',
        label: labelText(lang, 'Harga Satuan', 'Unit Price'),
        ...STANDARD_COLUMN_LAYOUT.unitPrice,
      },
      { key: 'discount', label: labelText(lang, 'Diskon', 'Disc.'), ...STANDARD_COLUMN_LAYOUT.discount },
      { key: 'tax', label: labelText(lang, 'Pajak', 'Tax'), ...STANDARD_COLUMN_LAYOUT.tax },
      { key: 'subtotal', label: 'Subtotal', ...STANDARD_COLUMN_LAYOUT.subtotal },
      { key: 'notes', label: labelText(lang, 'Keterangan', 'Notes'), ...STANDARD_COLUMN_LAYOUT.notes },
    ],
    rows: tableRows,
    summaryLines: [
      {
        label: labelText(lang, 'Subtotal (DPP)', 'Untaxed Amount'),
        value: fmtMoney(untaxedTotal, lang),
      },
      {
        label: labelText(lang, 'Pajak (PPN)', 'Taxes'),
        value: fmtMoney(effectiveTax, lang),
      },
      {
        label: labelText(lang, 'Total Order', 'Grand Total'),
        value: fmtMoney(grandTotal, lang),
        bold: true,
        highlight: true,
      },
    ],
    bankBox: bankInfo,
    notesTitle: labelText(lang, 'Syarat & Catatan', 'Terms & Notes'),
    notesText: so.notes || null,
    footerNote: bundle.settings?.invoiceFooterNote || null,
    signatures: [
      labelText(lang, 'Disetujui Oleh (Sales / Manajemen)', 'Authorized By'),
      labelText(lang, 'Persetujuan Pelanggan', 'Customer Confirmation'),
    ],
    lang,
  };
}

async function buildInternalDoPayload(
  internalDoId: number,
  ctx: DocumentPdfRequestContext,
  fmtCfg: ActiveFormattingConfig
): Promise<PdfRenderPayload> {
  const lang = fmtCfg.language;
  const allowed = hasPerm(ctx, 'inventory', 'view') || hasPerm(ctx, 'sales', 'view');
  if (!allowed) {
    throw new DocumentPdfError(
      'PERMISSION_DENIED',
      403,
      'Anda tidak memiliki hak akses untuk melihat/mencetak Internal Warehouse DO.'
    );
  }

  const [intDo] = await db
    .select()
    .from(internalWarehouseDos)
    .where(eq(internalWarehouseDos.id, internalDoId))
    .limit(1);

  if (!intDo) {
    throw new DocumentPdfError(
      'DOCUMENT_NOT_FOUND',
      404,
      'Internal Warehouse DO tidak ditemukan.'
    );
  }

  const canAccess =
    intDo.companyId === ctx.activeCompany.id || intDo.ownerCompanyId === ctx.activeCompany.id;
  if (!canAccess) {
    throw new DocumentPdfError(
      'COMPANY_ISOLATION_DENIED',
      403,
      'Akses ditolak: Internal Warehouse DO ini bukan milik atau terkait dengan perusahaan aktif Anda.'
    );
  }

  // Always render Kop using owner entity intDo.companyId (PT SHI)
  const bundle = await loadCompanyContextBundle(intDo.companyId);
  const [lineRows, customerRows, diRows, shiSoRows, trdSoRows, ownerCoRows] =
    await runDbTasks([
      () =>
        db
          .select()
          .from(internalWarehouseDoLines)
          .where(eq(internalWarehouseDoLines.internalDoId, intDo.id))
          .orderBy(asc(internalWarehouseDoLines.id)),
      () =>
        intDo.customerId
          ? db.select().from(partners).where(eq(partners.id, intDo.customerId)).limit(1)
          : Promise.resolve([]),
      () =>
        intDo.deliveryInstructionId
          ? db
              .select()
              .from(deliveryInstructions)
              .where(eq(deliveryInstructions.id, intDo.deliveryInstructionId))
              .limit(1)
          : Promise.resolve([]),
      () => db.select().from(salesOrders).where(eq(salesOrders.id, intDo.salesOrderId)).limit(1),
      () =>
        intDo.tradingSalesOrderId
          ? db
              .select()
              .from(salesOrders)
              .where(eq(salesOrders.id, intDo.tradingSalesOrderId))
              .limit(1)
          : Promise.resolve([]),
      () =>
        intDo.ownerCompanyId
          ? db.select().from(companies).where(eq(companies.id, intDo.ownerCompanyId)).limit(1)
          : Promise.resolve([]),
    ]);

  const productList = await db.select().from(products);
  const productMap = new Map(productList.map((p) => [p.id, p]));

  const customer = customerRows[0] ?? null;
  const di = diRows[0] ?? null;
  const shiSo = shiSoRows[0] ?? null;
  const trdSo = trdSoRows[0] ?? null;
  const stockOwner = ownerCoRows[0] ?? null;

  const statusEntry = INT_DO_STATUS_LABELS[intDo.status] || {
    id: intDo.status,
    en: intDo.status,
  };

  const rows: PdfTableRow[] = lineRows.map((line, idx) => {
    const prod = productMap.get(line.productId);
    const issued = Number(line.qtyIssuedActual || 0);
    const qtyShown = issued > 0 ? issued : Number(line.qtyPlanned || 0);
    const desc = sanitizePdfText(prod?.name || docT(lang, 'lbl.productFallback', { id: line.productId }));
    return {
      kind: 'item',
      cells: {
        no: String(idx + 1),
        sku: sanitizePdfText(prod?.sku || '-'),
        description: desc,
        batchNumber: sanitizePdfText(line.batchNumber || '-'),
        expiredDate: line.expiryDate ? formatDate(line.expiryDate, fmtCfg) : '-',
        qty: formatQty(qtyShown, fmtCfg),
        uom: sanitizePdfText(prod?.uom || 'Unit'),
        unitPrice: '-',
        discount: '-',
        tax: '-',
        subtotal: '-',
        notes: sanitizePdfText(
          `${line.warehouseLocation || 'WH-SHI/FG'} · ${docT(lang, 'lbl.plannedQty', {
            qty: formatQty(line.qtyPlanned, fmtCfg),
          })}`
        ),
      },
    };
  });

  const totalPlanned = lineRows.reduce((s, l) => s + Number(l.qtyPlanned || 0), 0);
  const totalActual = lineRows.reduce((s, l) => s + Number(l.qtyIssuedActual || 0), 0);

  return {
    templateDocType: 'internal_do',
    filename: `${sanitizeFilename(intDo.doNumber)}.pdf`,
    docNumber: intDo.doNumber,
    docDateDisplay: formatDate(intDo.scheduledDate, fmtCfg),
    ownerCompany: bundle.company,
    accentHex: getAccentHex(bundle.company.companyRole, bundle.settings?.accentColor),
    categoryLabel: labelText(lang, 'LOGISTIK GUDANG FISIK', 'PHYSICAL WAREHOUSE LOGISTICS'),
    title: labelText(lang, 'INTERNAL WAREHOUSE DO', 'INTERNAL WAREHOUSE DO'),
    statusText: lang === 'en' ? statusEntry.en : statusEntry.id,
    leftCardTitle: labelText(lang, 'PEMILIK STOK & TUJUAN', 'STOCK OWNER & DESTINATION'),
    leftCardLines: [
      {
        label: labelText(lang, 'Pemilik Stok', 'Stock Owner'),
        value: stockOwner?.legalName || stockOwner?.shortName || '-',
        bold: true,
      },
      {
        label: labelText(lang, 'Pelanggan Akhir', 'End Customer'),
        value: customer?.name || '-',
      },
      {
        label: labelText(lang, 'Alamat Kirim', 'Ship-To Address'),
        value: intDo.shippingAddress || customer?.address || '-',
      },
      {
        label: labelText(lang, 'Potong Stok Gudang', 'Stock Deducted'),
        value: intDo.stockDeducted
          ? labelText(lang, 'Ya (WH-SHI/FG)', 'Yes (WH-SHI/FG)')
          : labelText(lang, 'Belum', 'Pending'),
      },
    ],
    rightCardTitle: labelText(lang, 'REFERENSI DOKUMEN', 'DOCUMENT REFERENCES'),
    rightCardLines: [
      {
        label: labelText(lang, 'No. Internal DO', 'Internal DO No.'),
        value: intDo.doNumber,
        mono: true,
        bold: true,
      },
      {
        label: labelText(lang, 'Tgl Rencana', 'Scheduled Date'),
        value: formatDate(intDo.scheduledDate, fmtCfg),
        mono: true,
      },
      ...(intDo.validatedAt
        ? [
            {
              label: labelText(lang, 'Waktu Validasi', 'Validated At'),
              value: formatDateTime(intDo.validatedAt, fmtCfg),
              mono: true,
            },
          ]
        : []),
      ...(di
        ? [{ label: labelText(lang, 'Ref. DI', 'DI Ref.'), value: di.diNumber, mono: true }]
        : []),
      ...(shiSo
        ? [{ label: 'SO SHI', value: shiSo.orderNumber, mono: true }]
        : []),
      ...(trdSo
        ? [{ label: 'SO Trading', value: trdSo.orderNumber, mono: true }]
        : []),
    ],
    recipientInfo: {
      name: customer?.name || '-',
      phone: customer?.phone || null,
      address: intDo.shippingAddress || customer?.address || '-',
    },
    columns: [
      { key: 'no', label: 'No', ...STANDARD_COLUMN_LAYOUT.no },
      { key: 'sku', label: 'SKU', ...STANDARD_COLUMN_LAYOUT.sku },
      {
        key: 'description',
        label: labelText(lang, 'Nama Produk', 'Product Name'),
        ...STANDARD_COLUMN_LAYOUT.description,
      },
      { key: 'batchNumber', label: 'No. Batch', ...STANDARD_COLUMN_LAYOUT.batchNumber },
      { key: 'expiredDate', label: 'Exp. Date', ...STANDARD_COLUMN_LAYOUT.expiredDate },
      { key: 'qty', label: labelText(lang, 'Qty Keluar', 'Qty Issued'), ...STANDARD_COLUMN_LAYOUT.qty },
      { key: 'uom', label: labelText(lang, 'Satuan', 'UoM'), ...STANDARD_COLUMN_LAYOUT.uom },
      { key: 'unitPrice', label: labelText(lang, 'Harga Satuan', 'Unit Price'), ...STANDARD_COLUMN_LAYOUT.unitPrice },
      { key: 'discount', label: labelText(lang, 'Diskon', 'Disc.'), ...STANDARD_COLUMN_LAYOUT.discount },
      { key: 'tax', label: labelText(lang, 'Pajak', 'Tax'), ...STANDARD_COLUMN_LAYOUT.tax },
      { key: 'subtotal', label: 'Subtotal', ...STANDARD_COLUMN_LAYOUT.subtotal },
      { key: 'notes', label: labelText(lang, 'Lokasi & Rencana', 'Location & Planned'), ...STANDARD_COLUMN_LAYOUT.notes },
    ],
    rows,
    summaryLines: [
      {
        label: labelText(lang, 'Total Rencana', 'Total Planned'),
        value: formatQty(totalPlanned, fmtCfg),
      },
      {
        label: labelText(lang, 'Total Aktual Keluar', 'Total Issued'),
        value: formatQty(totalActual, fmtCfg),
        bold: true,
        highlight: true,
      },
    ],
    notesTitle: labelText(lang, 'Catatan Gudang', 'Warehouse Notes'),
    notesText: intDo.notes || null,
    signatures: [
      labelText(lang, 'Picker / Admin Gudang FG', 'Warehouse Picker'),
      labelText(lang, 'Kepala Gudang SHI', 'Warehouse Head'),
      labelText(lang, 'Serah Terima / Ekspedisi', 'Handover / Courier'),
    ],
    lang,
  };
}

async function buildDeliveryInstructionPayload(
  diId: number,
  ctx: DocumentPdfRequestContext,
  fmtCfg: ActiveFormattingConfig
): Promise<PdfRenderPayload> {
  const lang = fmtCfg.language;
  const allowed = hasPerm(ctx, 'sales', 'view') || hasPerm(ctx, 'inventory', 'view');
  if (!allowed) {
    throw new DocumentPdfError(
      'PERMISSION_DENIED',
      403,
      'Anda tidak memiliki hak akses untuk melihat/mencetak Delivery Instruction.'
    );
  }

  const [di] = await db
    .select()
    .from(deliveryInstructions)
    .where(eq(deliveryInstructions.id, diId))
    .limit(1);

  if (!di) {
    throw new DocumentPdfError(
      'DOCUMENT_NOT_FOUND',
      404,
      'Delivery Instruction tidak ditemukan.'
    );
  }

  const canAccess =
    di.companyId === ctx.activeCompany.id || di.tradingCompanyId === ctx.activeCompany.id;
  if (!canAccess) {
    throw new DocumentPdfError(
      'COMPANY_ISOLATION_DENIED',
      403,
      'Akses ditolak: Delivery Instruction ini bukan milik atau terkait dengan perusahaan aktif Anda.'
    );
  }

  const bundle = await loadCompanyContextBundle(di.companyId);
  const [lineRows, customerRows, shiSoRows, trdSoRows, trdCoRows] = await runDbTasks([
    () =>
      db
        .select()
        .from(deliveryInstructionLines)
        .where(eq(deliveryInstructionLines.deliveryInstructionId, di.id))
        .orderBy(asc(deliveryInstructionLines.id)),
    () =>
      di.customerId
        ? db.select().from(partners).where(eq(partners.id, di.customerId)).limit(1)
        : Promise.resolve([]),
    () => db.select().from(salesOrders).where(eq(salesOrders.id, di.salesOrderId)).limit(1),
    () =>
      di.tradingSalesOrderId
        ? db
            .select()
            .from(salesOrders)
            .where(eq(salesOrders.id, di.tradingSalesOrderId))
            .limit(1)
        : Promise.resolve([]),
    () =>
      di.tradingCompanyId
        ? db.select().from(companies).where(eq(companies.id, di.tradingCompanyId)).limit(1)
        : Promise.resolve([]),
  ]);

  const productList = await db.select().from(products);
  const productMap = new Map(productList.map((p) => [p.id, p]));

  const customer = customerRows[0] ?? null;
  const shiSo = shiSoRows[0] ?? null;
  const trdSo = trdSoRows[0] ?? null;
  const trdCo = trdCoRows[0] ?? null;

  const statusEntry = DI_STATUS_LABELS[di.status] || { id: di.status, en: di.status };

  const rows: PdfTableRow[] = lineRows.map((line, idx) => {
    const prod = productMap.get(line.productId);
    return {
      kind: 'item',
      cells: {
        no: String(idx + 1),
        sku: sanitizePdfText(prod?.sku || '-'),
        description: sanitizePdfText(prod?.name || docT(lang, 'lbl.productFallback', { id: line.productId })),
        batchNumber: sanitizePdfText(line.preferredBatchNumber || '-'),
        expiredDate: '-',
        qty: formatQty(line.qtyInstructed, fmtCfg),
        uom: sanitizePdfText(prod?.uom || 'Unit'),
        unitPrice: '-',
        discount: '-',
        tax: '-',
        subtotal: '-',
        notes: `${labelText(lang, 'Terpenuhi', 'Fulfilled')}: ${formatQty(line.qtyFulfilled, fmtCfg)}`,
      },
    };
  });

  const totalInstructed = lineRows.reduce((s, l) => s + Number(l.qtyInstructed || 0), 0);
  const totalFulfilled = lineRows.reduce((s, l) => s + Number(l.qtyFulfilled || 0), 0);

  return {
    templateDocType: 'delivery_instruction',
    filename: `${sanitizeFilename(di.diNumber)}.pdf`,
    docNumber: di.diNumber,
    docDateDisplay: formatDate(di.requestedShipDate, fmtCfg),
    ownerCompany: bundle.company,
    accentHex: getAccentHex(bundle.company.companyRole, bundle.settings?.accentColor),
    categoryLabel: labelText(lang, 'INSTRUKSI RILIS BARANG JADI', 'FINISHED GOODS DISPATCH ORDER'),
    title: labelText(lang, 'DELIVERY INSTRUCTION', 'DELIVERY INSTRUCTION'),
    statusText: lang === 'en' ? statusEntry.en : statusEntry.id,
    leftCardTitle: labelText(lang, 'TUJUAN & PENERIMA', 'DESTINATION & RECIPIENT'),
    leftCardLines: [
      ...(trdCo
        ? [
            {
              label: labelText(lang, 'Entitas Pemilik', 'Owner Entity'),
              value: trdCo.legalName || trdCo.shortName,
            },
          ]
        : []),
      {
        label: labelText(lang, 'Customer', 'Customer'),
        value: customer?.name || di.recipientName || '-',
        bold: true,
      },
      ...(di.recipientName && customer?.name && di.recipientName !== customer.name
        ? [{ label: labelText(lang, 'PIC Penerima', 'Recipient'), value: di.recipientName }]
        : []),
      ...(di.recipientPhone
        ? [{ label: labelText(lang, 'Telepon', 'Phone'), value: di.recipientPhone }]
        : []),
      {
        label: labelText(lang, 'Alamat Kirim', 'Shipping Address'),
        value: di.shippingAddress || '-',
      },
    ],
    rightCardTitle: labelText(lang, 'DETAIL INSTRUKSI', 'INSTRUCTION DETAILS'),
    rightCardLines: [
      {
        label: labelText(lang, 'No. DI', 'DI Number'),
        value: di.diNumber,
        mono: true,
        bold: true,
      },
      {
        label: labelText(lang, 'Tgl Diminta Kirim', 'Requested Ship Date'),
        value: formatDate(di.requestedShipDate, fmtCfg),
        mono: true,
      },
      ...(shiSo ? [{ label: 'SO SHI', value: shiSo.orderNumber, mono: true }] : []),
      ...(trdSo ? [{ label: 'SO Trading', value: trdSo.orderNumber, mono: true }] : []),
      ...(di.sentAt
        ? [
            {
              label: labelText(lang, 'Dikirim ke Gudang', 'Sent At'),
              value: formatDateTime(di.sentAt, fmtCfg),
              mono: true,
            },
          ]
        : []),
    ],
    recipientInfo: {
      name: customer?.name || di.recipientName || '-',
      phone: di.recipientPhone || customer?.phone || null,
      address: di.shippingAddress || customer?.address || '-',
    },
    columns: [
      { key: 'no', label: 'No', ...STANDARD_COLUMN_LAYOUT.no },
      { key: 'sku', label: 'SKU', ...STANDARD_COLUMN_LAYOUT.sku },
      {
        key: 'description',
        label: labelText(lang, 'Nama Produk', 'Product Name'),
        ...STANDARD_COLUMN_LAYOUT.description,
      },
      { key: 'batchNumber', label: labelText(lang, 'Pref. Batch', 'Pref. Batch'), ...STANDARD_COLUMN_LAYOUT.batchNumber },
      { key: 'expiredDate', label: 'Exp. Date', ...STANDARD_COLUMN_LAYOUT.expiredDate },
      { key: 'qty', label: labelText(lang, 'Instruksi', 'Instructed'), ...STANDARD_COLUMN_LAYOUT.qty },
      { key: 'uom', label: labelText(lang, 'Satuan', 'UoM'), ...STANDARD_COLUMN_LAYOUT.uom },
      { key: 'unitPrice', label: labelText(lang, 'Harga Satuan', 'Unit Price'), ...STANDARD_COLUMN_LAYOUT.unitPrice },
      { key: 'discount', label: labelText(lang, 'Diskon', 'Disc.'), ...STANDARD_COLUMN_LAYOUT.discount },
      { key: 'tax', label: labelText(lang, 'Pajak', 'Tax'), ...STANDARD_COLUMN_LAYOUT.tax },
      { key: 'subtotal', label: 'Subtotal', ...STANDARD_COLUMN_LAYOUT.subtotal },
      { key: 'notes', label: labelText(lang, 'Terpenuhi', 'Fulfilled'), ...STANDARD_COLUMN_LAYOUT.notes },
    ],
    rows,
    summaryLines: [
      {
        label: labelText(lang, 'Total Diinstruksikan', 'Total Instructed'),
        value: formatQty(totalInstructed, fmtCfg),
        bold: true,
        highlight: true,
      },
      {
        label: labelText(lang, 'Total Terpenuhi', 'Total Fulfilled'),
        value: formatQty(totalFulfilled, fmtCfg),
      },
    ],
    notesTitle: labelText(lang, 'Catatan Instruksi', 'Instruction Notes'),
    notesText: di.instructionNotes || null,
    signatures: [
      labelText(lang, 'Diterbitkan Oleh (Sales / PPIC)', 'Issued By (Sales / PPIC)'),
      labelText(lang, 'Diterima Oleh (Gudang FG SHI)', 'Received By (Warehouse)'),
    ],
    lang,
  };
}

async function buildPurchaseOrderPayload(
  poId: number,
  ctx: DocumentPdfRequestContext,
  fmtCfg: ActiveFormattingConfig
): Promise<PdfRenderPayload> {
  const lang = fmtCfg.language;
  const allowed = hasPerm(ctx, 'purchase', 'view') || hasPerm(ctx, 'invoicing', 'view');
  if (!allowed) {
    throw new DocumentPdfError(
      'PERMISSION_DENIED',
      403,
      'Anda tidak memiliki hak akses untuk melihat/mencetak Purchase Order.'
    );
  }

  const [po] = await db
    .select()
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.id, poId), eq(purchaseOrders.userId, ctx.workspaceUserId)))
    .limit(1);

  if (!po) {
    throw new DocumentPdfError('DOCUMENT_NOT_FOUND', 404, 'Purchase Order tidak ditemukan.');
  }

  if (!po.companyId || po.companyId !== ctx.activeCompany.id) {
    throw new DocumentPdfError(
      'COMPANY_ISOLATION_DENIED',
      403,
      'Akses ditolak: Purchase Order ini milik entitas perusahaan lain.'
    );
  }

  const bundle = await loadCompanyContextBundle(po.companyId);
  const [supplierRows, poLines, productList] = await runDbTasks([
    () =>
      po.supplierId
        ? db.select().from(partners).where(eq(partners.id, po.supplierId)).limit(1)
        : Promise.resolve([]),
    () =>
      db
        .select()
        .from(purchaseOrderLines)
        .where(eq(purchaseOrderLines.purchaseOrderId, po.id))
        .orderBy(asc(purchaseOrderLines.lineOrder), asc(purchaseOrderLines.id)),
    () => db.select().from(products),
  ]);

  const supplier = supplierRows[0] ?? null;
  const productMap = new Map(productList.map((p) => [p.id, p]));

  let tableRows: PdfTableRow[] = [];
  let untaxedTotal = 0;
  let taxTotal = 0;

  if (poLines.length > 0) {
    poLines.forEach((line, idx) => {
      const prod = line.productId ? productMap.get(line.productId) : null;
      const sub = Number(line.subtotal || 0);
      const rate = Number(line.taxRate || 0);
      const lineTax = Math.round((sub * rate) / 100);
      untaxedTotal += sub;
      taxTotal += lineTax;
      tableRows.push({
        kind: 'item',
        cells: {
          no: String(idx + 1),
          sku: sanitizePdfText(prod?.sku || '-'),
          description: sanitizePdfText(line.description),
          batchNumber: '-',
          expiredDate: '-',
          qty: formatQty(line.qtyOrdered, fmtCfg),
          uom: sanitizePdfText(line.uom || prod?.uom || 'Unit'),
          unitPrice: fmtMoney(line.unitCost, lang),
          discount: '0%',
          tax: rate > 0 ? `${rate}%` : '-',
          subtotal: fmtMoney(sub, lang),
          notes: sanitizePdfText(line.notes || '-'),
        },
      });
    });
  } else {
    const prod = po.productId ? productMap.get(po.productId) ?? null : null;
    const sub = Math.round(Number(po.qty || 0) * Number(po.unitCost || 0));
    untaxedTotal = sub > 0 ? sub : Number(po.totalCost || 0);
    taxTotal = Math.max(0, Number(po.totalCost || 0) - untaxedTotal);
    tableRows = [
      {
        kind: 'item',
        cells: {
          no: '1',
          sku: sanitizePdfText(prod?.sku || '-'),
          description: sanitizePdfText(prod?.name || docT(lang, 'lbl.poItemFallback', { num: po.poNumber })),
          batchNumber: '-',
          expiredDate: '-',
          qty: formatQty(po.qty, fmtCfg),
          uom: sanitizePdfText(prod?.uom || 'Unit'),
          unitPrice: fmtMoney(po.unitCost, lang),
          discount: '0%',
          tax: '-',
          subtotal: fmtMoney(untaxedTotal, lang),
          notes: '-',
        },
      },
    ];
  }

  const grandTotal = Number(po.totalCost || untaxedTotal + taxTotal);
  const effectiveTax = taxTotal > 0 ? taxTotal : Math.max(0, grandTotal - untaxedTotal);
  const stateEntry = getStateLabel(PO_STATE_LABEL, po.state, lang);
  const poOrderDateRaw = po.createdAt || po.expectedDate;

  return {
    templateDocType: 'purchase_order',
    filename: `${sanitizeFilename(po.poNumber)}.pdf`,
    docNumber: po.poNumber,
    docDateDisplay: formatDate(poOrderDateRaw, fmtCfg),
    dueDateDisplay: po.expectedDate ? formatDate(po.expectedDate, fmtCfg) : null,
    ownerCompany: bundle.company,
    accentHex: getAccentHex(bundle.company.companyRole, bundle.settings?.accentColor),
    categoryLabel: labelText(lang, 'PENGADAAN & PEMBELIAN', 'PROCUREMENT / PURCHASING'),
    title: 'PURCHASE ORDER (PO)',
    statusText: stateEntry.label,
    leftCardTitle: labelText(lang, 'KEPADA SUPPLIER / VENDOR', 'VENDOR / SUPPLIER'),
    leftCardLines: [
      { label: labelText(lang, 'Nama Vendor', 'Vendor'), value: supplier?.name || '-', bold: true },
      ...(supplier?.address
        ? [{ label: labelText(lang, 'Alamat', 'Address'), value: supplier.address }]
        : []),
      ...(supplier?.npwp ? [{ label: 'NPWP', value: supplier.npwp, mono: true }] : []),
      ...(po.shippingAddress
        ? [{ label: labelText(lang, 'Kirim Ke (Ship-To)', 'Ship-To'), value: po.shippingAddress }]
        : []),
    ],
    rightCardTitle: labelText(lang, 'DETAIL PURCHASE ORDER', 'PO DETAILS'),
    rightCardLines: [
      { label: 'No. PO', value: po.poNumber, mono: true, bold: true },
      { label: labelText(lang, 'Tgl Order', 'Order Date'), value: formatDate(poOrderDateRaw, fmtCfg), mono: true },
      ...(po.expectedDate
        ? [{ label: labelText(lang, 'Target Tiba', 'Expected Date'), value: formatDate(po.expectedDate, fmtCfg), mono: true }]
        : []),
      ...(po.vendorRef
        ? [{ label: labelText(lang, 'Ref. Vendor', 'Vendor Ref.'), value: po.vendorRef, mono: true }]
        : []),
    ],
    recipientInfo: {
      name: supplier?.name || '-',
      phone: supplier?.phone || null,
      address: supplier?.address || '-',
    },
    columns: [
      { key: 'no', label: 'No', ...STANDARD_COLUMN_LAYOUT.no },
      { key: 'sku', label: 'SKU', ...STANDARD_COLUMN_LAYOUT.sku },
      { key: 'description', label: labelText(lang, 'Nama Barang / Jasa', 'Item Description'), ...STANDARD_COLUMN_LAYOUT.description },
      { key: 'batchNumber', label: 'No. Batch', ...STANDARD_COLUMN_LAYOUT.batchNumber },
      { key: 'expiredDate', label: 'Exp. Date', ...STANDARD_COLUMN_LAYOUT.expiredDate },
      { key: 'qty', label: 'Qty', ...STANDARD_COLUMN_LAYOUT.qty },
      { key: 'uom', label: labelText(lang, 'Satuan', 'UoM'), ...STANDARD_COLUMN_LAYOUT.uom },
      { key: 'unitPrice', label: labelText(lang, 'Harga Satuan', 'Unit Price'), ...STANDARD_COLUMN_LAYOUT.unitPrice },
      { key: 'discount', label: labelText(lang, 'Diskon', 'Disc.'), ...STANDARD_COLUMN_LAYOUT.discount },
      { key: 'tax', label: labelText(lang, 'Pajak', 'Tax'), ...STANDARD_COLUMN_LAYOUT.tax },
      { key: 'subtotal', label: 'Subtotal', ...STANDARD_COLUMN_LAYOUT.subtotal },
      { key: 'notes', label: labelText(lang, 'Keterangan', 'Notes'), ...STANDARD_COLUMN_LAYOUT.notes },
    ],
    rows: tableRows,
    summaryLines: [
      { label: labelText(lang, 'Subtotal (DPP)', 'Untaxed Amount'), value: fmtMoney(untaxedTotal, lang) },
      { label: labelText(lang, 'Pajak (PPN)', 'Taxes'), value: fmtMoney(effectiveTax, lang) },
      { label: labelText(lang, 'Total PO', 'Total PO'), value: fmtMoney(grandTotal, lang), bold: true, highlight: true },
    ],
    notesTitle: labelText(lang, 'Catatan Pembelian', 'Purchase Notes'),
    notesText: po.notes || null,
    signatures: [
      labelText(lang, 'Dibuat Oleh (Purchasing)', 'Prepared By'),
      labelText(lang, 'Disetujui (Manajemen)', 'Approved By'),
      labelText(lang, 'Konfirmasi Supplier', 'Vendor Confirmation'),
    ],
    lang,
  };
}

async function buildPaymentReceiptPayload(
  paymentId: number,
  ctx: DocumentPdfRequestContext,
  fmtCfg: ActiveFormattingConfig
): Promise<PdfRenderPayload> {
  const lang = fmtCfg.language;
  const allowed = hasPerm(ctx, 'invoicing', 'view', true);
  if (!allowed) {
    throw new DocumentPdfError(
      'PERMISSION_DENIED',
      403,
      'Anda tidak memiliki hak akses untuk mencetak Tanda Terima / Kwitansi.'
    );
  }

  const [pay] = await db
    .select()
    .from(payments)
    .where(eq(payments.id, paymentId))
    .limit(1);

  if (!pay) {
    throw new DocumentPdfError('DOCUMENT_NOT_FOUND', 404, 'Dokumen pembayaran tidak ditemukan.');
  }

  if (pay.companyId !== ctx.activeCompany.id) {
    throw new DocumentPdfError(
      'COMPANY_ISOLATION_DENIED',
      403,
      'Akses ditolak: Dokumen pembayaran ini milik entitas perusahaan lain.'
    );
  }

  const bundle = await loadCompanyContextBundle(pay.companyId);
  const [partnerRows, invRows] = await runDbTasks([
    () =>
      pay.partnerId
        ? db.select().from(partners).where(eq(partners.id, pay.partnerId)).limit(1)
        : Promise.resolve([]),
    () =>
      pay.invoiceId
        ? db.select().from(invoices).where(eq(invoices.id, pay.invoiceId)).limit(1)
        : Promise.resolve([]),
  ]);

  const partner = partnerRows[0] ?? null;
  const linkedInv = invRows[0] ?? null;
  const isInbound = pay.paymentType === 'inbound';
  const bankInfo = bundle.activeBanks[0]
    ? {
        title: labelText(lang, 'INFORMASI REKENING PEMBAYARAN', 'PAYMENT BANK ACCOUNT'),
        bankName: bundle.activeBanks[0].bankName,
        accountNumber: bundle.activeBanks[0].accountNumber,
        accountName: bundle.activeBanks[0].accountName,
        dueDateText: null,
      }
    : null;

  return {
    templateDocType: 'payment_receipt',
    filename: `${sanitizeFilename(pay.paymentNumber)}.pdf`,
    docNumber: pay.paymentNumber,
    docDateDisplay: formatDate(pay.paymentDate, fmtCfg),
    ownerCompany: bundle.company,
    accentHex: getAccentHex(bundle.company.companyRole, bundle.settings?.accentColor),
    categoryLabel: isInbound
      ? labelText(lang, 'BUKTI PENERIMAAN PEMBAYARAN', 'OFFICIAL PAYMENT RECEIPT')
      : labelText(lang, 'BUKTI PENGELUARAN KAS / BANK', 'PAYMENT VOUCHER'),
    title: labelText(lang, 'TANDA TERIMA / KWITANSI', 'PAYMENT RECEIPT'),
    statusText:
      pay.state === 'posted'
        ? labelText(lang, 'LUNAS / TERPOSTING', 'POSTED')
        : pay.state === 'draft'
          ? docT(lang, 'lbl.draft')
          : pay.state === 'reversed'
            ? docT(lang, 'lbl.reversed')
            : pay.state,
    leftCardTitle: isInbound
      ? labelText(lang, 'DITERIMA DARI', 'RECEIVED FROM')
      : labelText(lang, 'DIBAYARKAN KEPADA', 'PAID TO'),
    leftCardLines: [
      { label: labelText(lang, 'Nama Mitra', 'Partner'), value: partner?.name || '-', bold: true },
      ...(partner?.address
        ? [{ label: labelText(lang, 'Alamat', 'Address'), value: partner.address }]
        : []),
      ...(partner?.npwp ? [{ label: 'NPWP', value: partner.npwp, mono: true }] : []),
    ],
    rightCardTitle: labelText(lang, 'DETAIL TRANSAKSI', 'PAYMENT DETAILS'),
    rightCardLines: [
      { label: labelText(lang, 'No. Kwitansi', 'Receipt No.'), value: pay.paymentNumber, mono: true, bold: true },
      { label: labelText(lang, 'Tanggal Bayar', 'Payment Date'), value: formatDate(pay.paymentDate, fmtCfg), mono: true },
      { label: labelText(lang, 'Metode', 'Method'), value: String(pay.paymentMethod || 'bank').toUpperCase() },
      ...(linkedInv
        ? [{ label: labelText(lang, 'Ref. Faktur', 'Invoice Ref.'), value: linkedInv.invoiceNumber, mono: true }]
        : []),
      ...(pay.reference
        ? [{ label: labelText(lang, 'No. Referensi', 'Reference'), value: pay.reference, mono: true }]
        : []),
    ],
    recipientInfo: {
      name: partner?.name || '-',
      phone: partner?.phone || null,
      address: partner?.address || '-',
    },
    columns: [
      { key: 'no', label: 'No', ...STANDARD_COLUMN_LAYOUT.no },
      { key: 'sku', label: 'Ref', ...STANDARD_COLUMN_LAYOUT.sku },
      { key: 'description', label: labelText(lang, 'Keterangan Pembayaran', 'Payment Description'), ...STANDARD_COLUMN_LAYOUT.description },
      { key: 'batchNumber', label: 'Batch', ...STANDARD_COLUMN_LAYOUT.batchNumber },
      { key: 'expiredDate', label: 'Exp', ...STANDARD_COLUMN_LAYOUT.expiredDate },
      { key: 'qty', label: 'Qty', ...STANDARD_COLUMN_LAYOUT.qty },
      { key: 'uom', label: docT(lang, 'col.uom'), ...STANDARD_COLUMN_LAYOUT.uom },
      { key: 'unitPrice', label: labelText(lang, 'Nominal', 'Amount'), ...STANDARD_COLUMN_LAYOUT.unitPrice },
      { key: 'discount', label: docT(lang, 'col.discount'), ...STANDARD_COLUMN_LAYOUT.discount },
      { key: 'tax', label: docT(lang, 'col.tax'), ...STANDARD_COLUMN_LAYOUT.tax },
      { key: 'subtotal', label: labelText(lang, 'Jumlah Dibayar', 'Paid Amount'), ...STANDARD_COLUMN_LAYOUT.subtotal },
      { key: 'notes', label: labelText(lang, 'Catatan', 'Notes'), ...STANDARD_COLUMN_LAYOUT.notes },
    ],
    rows: [
      {
        kind: 'item',
        cells: {
          no: '1',
          sku: sanitizePdfText(linkedInv?.invoiceNumber || pay.paymentNumber),
          description: sanitizePdfText(
            linkedInv
              ? docT(lang, 'lbl.paymentForInvoice', { num: linkedInv.invoiceNumber })
              : docT(lang, 'lbl.paymentTrx', { num: pay.paymentNumber })
          ),
          batchNumber: '-',
          expiredDate: '-',
          qty: '1',
          uom: 'Trx',
          unitPrice: fmtMoney(pay.amount, lang),
          discount: '0%',
          tax: '-',
          subtotal: fmtMoney(pay.amount, lang),
          notes: sanitizePdfText(pay.notes || pay.reference || '-'),
        },
      },
    ],
    summaryLines: [
      {
        label: labelText(lang, 'Total Diterima / Dibayar', 'Total Paid'),
        value: fmtMoney(pay.amount, lang),
        bold: true,
        highlight: true,
      },
    ],
    bankBox: bankInfo,
    notesTitle: labelText(lang, 'Catatan Pembayaran', 'Payment Notes'),
    notesText: pay.notes || null,
    signatures: [
      labelText(lang, 'Diterima / Dibayarkan Oleh', 'Paid / Received By'),
      labelText(lang, 'Kasir / Finance', 'Cashier / Finance'),
    ],
    lang,
  };
}

async function buildShippingLabelPayload(
  customerDoId: number,
  ctx: DocumentPdfRequestContext,
  fmtCfg: ActiveFormattingConfig
): Promise<PdfRenderPayload> {
  const basePayload = await buildCustomerDoPayload(customerDoId, ctx, fmtCfg);
  return {
    ...basePayload,
    templateDocType: 'shipping_label',
    filename: `LABEL-${sanitizeFilename(basePayload.docNumber)}.pdf`,
    title: labelText(fmtCfg.language, 'LABEL PENGIRIMAN', 'SHIPPING LABEL'),
  };
}

function deriveExpenseComputedState(row: {
  approvalState: string;
  journalEntryId: number | null;
  reversalEntryId: number | null;
  paymentId: number | null;
}): 'draft' | 'submitted' | 'approved' | 'posted' | 'paid' | 'refused' {
  if (row.approvalState === 'refused') return 'refused';
  if (row.reversalEntryId) return 'draft';
  if (row.paymentId) return 'paid';
  if (row.journalEntryId) return 'posted';
  if (row.approvalState === 'approved') return 'approved';
  if (row.approvalState === 'submitted') return 'submitted';
  return 'draft';
}

function getExpenseStateDisplayLabel(
  state: 'draft' | 'submitted' | 'approved' | 'posted' | 'paid' | 'refused',
  lang: PreferenceLanguage
): string {
  const labels: Record<typeof state, { id: string; en: string }> = {
    draft: { id: 'DRAFT', en: 'DRAFT' },
    submitted: { id: 'DIAJUKAN', en: 'SUBMITTED' },
    approved: { id: 'DISETUJUI', en: 'APPROVED' },
    posted: { id: 'DIPOSTING', en: 'POSTED' },
    paid: { id: 'DIBAYAR', en: 'PAID' },
    refused: { id: 'DITOLAK', en: 'REFUSED' },
  };
  return lang === 'en' ? labels[state].en : labels[state].id;
}

function buildExpenseClaimTemplate(
  baseTemplate: DocumentPrintTemplateConfig,
  lang: PreferenceLanguage
): DocumentPrintTemplateConfig {
  return normalizeDocumentPrintTemplate(baseTemplate.companyId, 'payment_receipt', {
    ...baseTemplate,
    headerConfig: {
      ...baseTemplate.headerConfig,
      showExpeditionInfo: false,
      showBpom: false,
    },
    footerConfig: {
      ...baseTemplate.footerConfig,
      showBankAccount: false,
      showPaymentDueDate: false,
      showTotalKoli: false,
      customNotes: '',
    },
    tableConfig: {
      columns: [
        { key: 'no', label: 'No', visible: true },
        { key: 'sku', label: labelText(lang, 'Kategori', 'Category'), visible: true },
        { key: 'description', label: labelText(lang, 'Deskripsi Biaya', 'Description'), visible: true },
        { key: 'batchNumber', label: 'Batch', visible: false },
        { key: 'expiredDate', label: 'Exp', visible: false },
        { key: 'qty', label: labelText(lang, 'Jml', 'Qty'), visible: true },
        { key: 'uom', label: 'UoM', visible: false },
        { key: 'unitPrice', label: labelText(lang, 'Harga Satuan', 'Unit Amount'), visible: true },
        { key: 'discount', label: labelText(lang, 'Diskon', 'Disc'), visible: false },
        { key: 'tax', label: labelText(lang, 'Pajak', 'Tax'), visible: true },
        { key: 'subtotal', label: labelText(lang, 'Total', 'Total'), visible: true },
        { key: 'notes', label: labelText(lang, 'Ref / Catatan', 'Ref / Notes'), visible: true },
      ],
    },
    signatureConfig: {
      enabled: true,
      columns: [
        { label: labelText(lang, 'Karyawan', 'Employee'), visible: true },
        { label: labelText(lang, 'Approver', 'Approver'), visible: true },
        { label: labelText(lang, 'Akuntan', 'Accountant'), visible: true },
      ],
    },
  });
}

async function assertExpensePdfReadAccess(
  ctx: DocumentPdfRequestContext,
  row: typeof expenses.$inferSelect
): Promise<void> {
  if (row.companyId !== ctx.activeCompany.id) {
    throw new DocumentPdfError(
      'COMPANY_ISOLATION_DENIED',
      403,
      'Akses ditolak: Dokumen klaim biaya ini milik entitas perusahaan lain.'
    );
  }
  const canSeeAll =
    ctx.activeCompany.role === 'admin' ||
    ctx.userRole === 'admin' ||
    hasPerm(ctx, 'expenses', 'approve_all') ||
    hasPerm(ctx, 'expenses', 'post') ||
    hasPerm(ctx, 'expenses', 'pay') ||
    hasPerm(ctx, 'expenses', 'configure');
  if (canSeeAll) return;

  if (row.employeeUserId === ctx.actorUserId) {
    if (
      hasPerm(ctx, 'expenses', 'view_own') ||
      hasPerm(ctx, 'expenses', 'approve_team')
    ) {
      return;
    }
  }

  if (hasPerm(ctx, 'expenses', 'approve_team')) {
    if (row.approverUserId === ctx.actorUserId) return;
    const [member] = await db
      .select({ expenseApproverUserId: userCompanies.expenseApproverUserId })
      .from(userCompanies)
      .where(
        and(
          eq(userCompanies.companyId, row.companyId),
          eq(userCompanies.userId, row.employeeUserId),
          eq(userCompanies.isActive, true)
        )
      )
      .limit(1);
    if (member?.expenseApproverUserId === ctx.actorUserId) return;
  }

  throw new DocumentPdfError(
    'PERMISSION_DENIED',
    403,
    'Anda tidak memiliki hak akses untuk mencetak Bukti Klaim Biaya ini.'
  );
}

interface LoadedExpensePdfBundle {
  row: typeof expenses.$inferSelect;
  categoryName: string;
  employeeName: string;
  approverName: string | null;
  journalEntryNumber: string | null;
  paymentNumber: string | null;
  state: 'draft' | 'submitted' | 'approved' | 'posted' | 'paid' | 'refused';
}

async function loadAuthorizedExpenseBundles(
  expenseIds: number[],
  ctx: DocumentPdfRequestContext
): Promise<LoadedExpensePdfBundle[]> {
  const rows = await db
    .select()
    .from(expenses)
    .where(and(inArray(expenses.id, expenseIds), eq(expenses.companyId, ctx.activeCompany.id)));

  const rowMap = new Map(rows.map((r) => [r.id, r]));
  const orderedRows: Array<typeof expenses.$inferSelect> = [];
  for (const id of expenseIds) {
    const r = rowMap.get(id);
    if (!r) {
      throw new DocumentPdfError(
        'DOCUMENT_NOT_FOUND',
        404,
        'Dokumen klaim biaya tidak ditemukan pada perusahaan aktif.'
      );
    }
    await assertExpensePdfReadAccess(ctx, r);
    orderedRows.push(r);
  }

  const catIds = Array.from(new Set(orderedRows.map((r) => r.categoryId)));
  const userIds = Array.from(
    new Set(
      orderedRows.flatMap((r) =>
        r.approverUserId ? [r.employeeUserId, r.approverUserId] : [r.employeeUserId]
      )
    )
  );
  const jeIds = Array.from(
    new Set(orderedRows.map((r) => r.journalEntryId).filter((v): v is number => Boolean(v)))
  );
  const payIds = Array.from(
    new Set(orderedRows.map((r) => r.paymentId).filter((v): v is number => Boolean(v)))
  );

  const [catRows, userRows, jeRows, payRows] = await runDbTasks([
    () =>
      catIds.length > 0
        ? db.select().from(expenseCategories).where(inArray(expenseCategories.id, catIds))
        : Promise.resolve([]),
    () =>
      userIds.length > 0
        ? db
            .select({ id: users.id, displayName: users.displayName, email: users.email })
            .from(users)
            .where(inArray(users.id, userIds))
        : Promise.resolve([]),
    () =>
      jeIds.length > 0
        ? db
            .select({ id: journalEntries.id, entryNumber: journalEntries.entryNumber })
            .from(journalEntries)
            .where(and(inArray(journalEntries.id, jeIds), eq(journalEntries.companyId, ctx.activeCompany.id)))
        : Promise.resolve([]),
    () =>
      payIds.length > 0
        ? db
            .select({ id: payments.id, paymentNumber: payments.paymentNumber })
            .from(payments)
            .where(and(inArray(payments.id, payIds), eq(payments.companyId, ctx.activeCompany.id)))
        : Promise.resolve([]),
  ]);

  const catMap = new Map(catRows.map((c) => [c.id, c.name]));
  const userMap = new Map(userRows.map((u) => [u.id, u.displayName || u.email]));
  const jeMap = new Map(jeRows.map((j) => [j.id, j.entryNumber]));
  const payMap = new Map(payRows.map((p) => [p.id, p.paymentNumber]));

  return orderedRows.map((row) => ({
    row,
    categoryName: catMap.get(row.categoryId) || '-',
    employeeName: userMap.get(row.employeeUserId) || `User #${row.employeeUserId}`,
    approverName: row.approverUserId ? userMap.get(row.approverUserId) ?? null : null,
    journalEntryNumber: row.journalEntryId ? jeMap.get(row.journalEntryId) ?? null : null,
    paymentNumber: row.paymentId ? payMap.get(row.paymentId) ?? null : null,
    state: deriveExpenseComputedState(row),
  }));
}

function buildExpenseVoucherPayloadFromBundles(
  items: LoadedExpensePdfBundle[],
  bundle: Awaited<ReturnType<typeof loadCompanyContextBundle>>,
  fmtCfg: ActiveFormattingConfig
): PdfRenderPayload {
  const lang = fmtCfg.language;
  const first = items[0];
  const isGrouped = items.length > 1;
  const docNumber = isGrouped
    ? first.journalEntryNumber || `${first.row.expenseNumber}+${items.length - 1}`
    : first.row.expenseNumber;

  const totalUntaxed = items.reduce((s, it) => s + (it.row.totalAmount - it.row.taxAmount), 0);
  const totalTax = items.reduce((s, it) => s + it.row.taxAmount, 0);
  const totalGrand = items.reduce((s, it) => s + it.row.totalAmount, 0);

  const uniqueModes = Array.from(new Set(items.map((it) => it.row.paymentMode)));
  const paymentModeText = uniqueModes
    .map((m) =>
      m === 'company_account'
        ? labelText(lang, 'Kas / Kartu Perusahaan', 'Company Account')
        : labelText(lang, 'Reimburse Karyawan (Talangan)', 'Employee Reimbursement')
    )
    .join(', ');

  const uniqueApprovers = Array.from(
    new Set(items.map((it) => it.approverName).filter((v): v is string => Boolean(v)))
  );
  const latestApprovedAt = items
    .map((it) => it.row.approvedAt)
    .filter((v): v is Date => v instanceof Date)
    .sort((a, b) => b.getTime() - a.getTime())[0] ?? null;

  const allStates = Array.from(new Set(items.map((it) => it.state)));
  const statusText = allStates.map((s) => getExpenseStateDisplayLabel(s, lang)).join(' / ');

  const uniqueJournals = Array.from(
    new Set(items.map((it) => it.journalEntryNumber).filter((v): v is string => Boolean(v)))
  );
  const uniquePayments = Array.from(
    new Set(items.map((it) => it.paymentNumber).filter((v): v is string => Boolean(v)))
  );

  const notesList = items
    .map((it) => {
      const parts: string[] = [];
      if (it.row.refuseReason) {
        parts.push(`[${it.row.expenseNumber} ${labelText(lang, 'Ditolak', 'Refused')}: ${it.row.refuseReason}]`);
      }
      if (it.row.notes) {
        parts.push(isGrouped ? `${it.row.expenseNumber}: ${it.row.notes}` : it.row.notes);
      }
      return parts.join(' ');
    })
    .filter(Boolean);

  return {
    templateDocType: 'payment_receipt',
    filename: isGrouped
      ? `Bukti_Klaim_Biaya_${sanitizeFilename(docNumber)}.pdf`
      : `Bukti_Klaim_${sanitizeFilename(first.row.expenseNumber)}.pdf`,
    docNumber,
    docDateDisplay: formatDate(first.row.expenseDate, fmtCfg),
    ownerCompany: bundle.company,
    accentHex: getAccentHex(bundle.company.companyRole, bundle.settings?.accentColor),
    categoryLabel: isGrouped
      ? labelText(lang, 'REKAP BUKTI KLAIM BIAYA (PER JURNAL)', 'COMBINED EXPENSE CLAIM VOUCHER')
      : labelText(lang, 'DOKUMEN INTERNAL KLAIM BIAYA', 'INTERNAL EXPENSE CLAIM VOUCHER'),
    title: labelText(lang, 'BUKTI KLAIM BIAYA', 'EXPENSE CLAIM VOUCHER'),
    statusText,
    leftCardTitle: labelText(lang, 'INFORMASI KARYAWAN & KLAIM', 'EMPLOYEE & CLAIM INFO'),
    leftCardLines: [
      { label: labelText(lang, 'Karyawan', 'Employee'), value: first.employeeName, bold: true },
      { label: labelText(lang, 'Perusahaan', 'Company'), value: bundle.company.legalName },
      { label: labelText(lang, 'Cara Bayar', 'Payment Mode'), value: paymentModeText },
      { label: labelText(lang, 'Jumlah Item', 'Line Count'), value: String(items.length), mono: true },
    ],
    rightCardTitle: labelText(lang, 'RINGKASAN & PERSETUJUAN', 'APPROVAL & POSTING'),
    rightCardLines: [
      {
        label: isGrouped
          ? labelText(lang, 'No. Referensi', 'Voucher Ref.')
          : labelText(lang, 'No. Klaim', 'Claim No.'),
        value: docNumber,
        mono: true,
        bold: true,
      },
      {
        label: labelText(lang, 'Tanggal', 'Date'),
        value: formatDate(first.row.expenseDate, fmtCfg),
        mono: true,
      },
      {
        label: labelText(lang, 'Status', 'Status'),
        value: statusText,
        bold: true,
      },
      {
        label: labelText(lang, 'Approver', 'Approver'),
        value:
          uniqueApprovers.length > 0
            ? uniqueApprovers.join(', ')
            : labelText(lang, 'Auto-Approve', 'Auto-Approved'),
      },
      ...(latestApprovedAt
        ? [
            {
              label: labelText(lang, 'Tgl. Approve', 'Approved At'),
              value: formatDateTime(latestApprovedAt.toISOString(), fmtCfg),
              mono: true,
            },
          ]
        : []),
      ...(uniqueJournals.length > 0
        ? [
            {
              label: labelText(lang, 'No. Jurnal', 'Journal No.'),
              value: uniqueJournals.join(', '),
              mono: true,
              bold: true,
            },
          ]
        : []),
      ...(uniquePayments.length > 0
        ? [
            {
              label: labelText(lang, 'No. Bayar', 'Payment No.'),
              value: uniquePayments.join(', '),
              mono: true,
            },
          ]
        : []),
    ],
    columns: [
      { key: 'no', label: 'No', ...STANDARD_COLUMN_LAYOUT.no },
      { key: 'sku', label: labelText(lang, 'Kategori', 'Category'), ...STANDARD_COLUMN_LAYOUT.sku },
      { key: 'description', label: labelText(lang, 'Deskripsi Biaya', 'Description'), ...STANDARD_COLUMN_LAYOUT.description },
      { key: 'batchNumber', label: 'Batch', ...STANDARD_COLUMN_LAYOUT.batchNumber },
      { key: 'expiredDate', label: 'Exp', ...STANDARD_COLUMN_LAYOUT.expiredDate },
      { key: 'qty', label: labelText(lang, 'Jml', 'Qty'), ...STANDARD_COLUMN_LAYOUT.qty },
      { key: 'uom', label: 'UoM', ...STANDARD_COLUMN_LAYOUT.uom },
      { key: 'unitPrice', label: labelText(lang, 'Harga Satuan', 'Unit Amount'), ...STANDARD_COLUMN_LAYOUT.unitPrice },
      { key: 'discount', label: labelText(lang, 'Diskon', 'Disc'), ...STANDARD_COLUMN_LAYOUT.discount },
      { key: 'tax', label: labelText(lang, 'Pajak', 'Tax'), ...STANDARD_COLUMN_LAYOUT.tax },
      { key: 'subtotal', label: labelText(lang, 'Total', 'Total'), ...STANDARD_COLUMN_LAYOUT.subtotal },
      { key: 'notes', label: labelText(lang, 'Ref / Catatan', 'Ref / Notes'), ...STANDARD_COLUMN_LAYOUT.notes },
    ],
    rows: items.map((it, idx) => ({
      kind: 'item' as const,
      cells: {
        no: String(idx + 1),
        sku: sanitizePdfText(it.categoryName),
        description: sanitizePdfText(
          isGrouped
            ? `[${it.row.expenseNumber}] ${it.row.description}`
            : it.row.description
        ),
        batchNumber: '-',
        expiredDate: '-',
        qty: formatQty(Number(it.row.quantity) || 1, fmtCfg),
        uom: '-',
        unitPrice: fmtMoney(it.row.unitAmount, lang),
        discount: '0%',
        tax: fmtMoney(it.row.taxAmount, lang),
        subtotal: fmtMoney(it.row.totalAmount, lang),
        notes: sanitizePdfText(it.row.reference || formatDate(it.row.expenseDate, fmtCfg)),
      },
    })),
    summaryLines: [
      {
        label: labelText(lang, 'Subtotal (Sebelum Pajak)', 'Subtotal (Excl. Tax)'),
        value: fmtMoney(totalUntaxed, lang),
      },
      {
        label: labelText(lang, 'Pajak', 'Tax'),
        value: fmtMoney(totalTax, lang),
      },
      {
        label: labelText(lang, 'Total Klaim Biaya', 'Total Expense Claim'),
        value: fmtMoney(totalGrand, lang),
        bold: true,
        highlight: true,
      },
    ],
    notesTitle: labelText(lang, 'Catatan Klaim', 'Claim Notes'),
    notesText: notesList.length > 0 ? notesList.join('\n') : null,
    signatures: [
      labelText(lang, 'Karyawan', 'Employee'),
      labelText(lang, 'Approver', 'Approver'),
      labelText(lang, 'Akuntan', 'Accountant'),
    ],
    lang,
  };
}

async function buildRepairOrderPayload(
  repairId: number,
  ctx: DocumentPdfRequestContext,
  fmtCfg: ActiveFormattingConfig
): Promise<PdfRenderPayload> {
  const lang = fmtCfg.language;
  const [ro] = await db
    .select()
    .from(repairOrders)
    .where(and(eq(repairOrders.id, repairId), eq(repairOrders.companyId, ctx.activeCompany.id)))
    .limit(1);

  if (!ro) {
    throw new DocumentPdfError(
      'DOCUMENT_NOT_FOUND',
      404,
      'Repair Order tidak ditemukan pada perusahaan aktif.'
    );
  }

  if (!hasPerm(ctx, 'repair', 'view')) {
    throw new DocumentPdfError(
      'PERMISSION_DENIED',
      403,
      'Anda tidak memiliki hak akses untuk mencetak PDF Repair Order ini.'
    );
  }

  const [lines, operations, companyBundle, prodRows, partnerRows, respRows, pricelistRows] =
    await runDbTasks([
      () =>
        db
          .select({
            id: repairOrderLines.id,
            lineType: repairOrderLines.lineType,
            productId: repairOrderLines.productId,
            description: repairOrderLines.description,
            lotNumber: repairOrderLines.lotNumber,
            qtyDemand: repairOrderLines.qtyDemand,
            qtyDone: repairOrderLines.qtyDone,
            uom: repairOrderLines.uom,
            unitPrice: repairOrderLines.unitPrice,
            taxRate: repairOrderLines.taxRate,
            priceSubtotal: repairOrderLines.priceSubtotal,
            priceTax: repairOrderLines.priceTax,
            priceTotal: repairOrderLines.priceTotal,
            notes: repairOrderLines.notes,
            productName: products.name,
            productSku: products.sku,
          })
          .from(repairOrderLines)
          .leftJoin(products, eq(repairOrderLines.productId, products.id))
          .where(eq(repairOrderLines.repairOrderId, ro.id))
          .orderBy(asc(repairOrderLines.id)),
      () =>
        db
          .select({
            id: repairOrderOperations.id,
            productId: repairOrderOperations.productId,
            description: repairOrderOperations.description,
            qty: repairOrderOperations.qty,
            uom: repairOrderOperations.uom,
            unitPrice: repairOrderOperations.unitPrice,
            taxRate: repairOrderOperations.taxRate,
            priceSubtotal: repairOrderOperations.priceSubtotal,
            priceTax: repairOrderOperations.priceTax,
            priceTotal: repairOrderOperations.priceTotal,
            productName: products.name,
            productSku: products.sku,
          })
          .from(repairOrderOperations)
          .leftJoin(products, eq(repairOrderOperations.productId, products.id))
          .where(eq(repairOrderOperations.repairOrderId, ro.id))
          .orderBy(asc(repairOrderOperations.id)),
      () => loadCompanyContextBundle(ro.companyId),
      () =>
        db
          .select({ id: products.id, name: products.name, sku: products.sku })
          .from(products)
          .where(eq(products.id, ro.productId))
          .limit(1),
      () =>
        ro.partnerId
          ? db
              .select({ id: partners.id, name: partners.name, address: partners.address, phone: partners.phone })
              .from(partners)
              .where(eq(partners.id, ro.partnerId))
              .limit(1)
          : Promise.resolve([]),
      () =>
        ro.responsibleUserId
          ? db
              .select({ id: users.id, displayName: users.displayName, email: users.email })
              .from(users)
              .where(eq(users.id, ro.responsibleUserId))
              .limit(1)
          : Promise.resolve([]),
      () =>
        ro.pricelistId
          ? db
              .select({ id: pricelists.id, name: pricelists.name, currencyCode: pricelists.currencyCode })
              .from(pricelists)
              .where(eq(pricelists.id, ro.pricelistId))
              .limit(1)
          : Promise.resolve([]),
    ]);

  const mainProduct = prodRows[0];
  const partner = partnerRows[0];
  const responsible = respRows[0];
  const pricelist = pricelistRows[0];

  const stateLabels: Record<string, { id: string; en: string }> = {
    quotation: { id: 'Penawaran', en: 'Quotation' },
    draft: { id: 'Penawaran', en: 'Quotation' },
    confirmed: { id: 'Dikonfirmasi', en: 'Confirmed' },
    under_repair: { id: 'Sedang Diperbaiki', en: 'Under Repair' },
    to_be_invoiced: { id: 'Menunggu Faktur', en: 'To be Invoiced' },
    done: { id: 'Selesai Diperbaiki', en: 'Repaired' },
    cancel: { id: 'Dibatalkan', en: 'Cancelled' },
  };
  const statusInfo = stateLabels[ro.state] ?? { id: ro.state, en: ro.state };
  const statusText = labelText(lang, statusInfo.id, statusInfo.en);

  const invoiceMethodLabels: Record<string, { id: string; en: string }> = {
    none: { id: 'Tanpa Tagihan', en: 'No Invoice' },
    before_repair: { id: 'Sebelum Perbaikan', en: 'Before Repair' },
    after_repair: { id: 'Setelah Perbaikan', en: 'After Repair' },
  };
  const invMethodInfo = invoiceMethodLabels[ro.invoiceMethod || 'none'] ?? invoiceMethodLabels.none;

  const lineTypeLabels: Record<string, { id: string; en: string }> = {
    add: { id: 'Tambah', en: 'Add' },
    remove: { id: 'Lepas', en: 'Remove' },
    recycle: { id: 'Daur Ulang', en: 'Recycle' },
  };

  const refDate = ro.scheduledDate || new Date().toISOString().slice(0, 10);
  const effectiveWarranty = ro.warrantyExpiryDate
    ? ro.warrantyExpiryDate >= refDate
    : Boolean(ro.underWarranty);

  const tableRows: PdfTableRow[] = [];
  if (lines.length > 0) {
    tableRows.push({
      kind: 'section',
      cells: {
        description: labelText(lang, 'Suku Cadang (Parts)', 'Parts'),
      },
    });
    lines.forEach((l, idx) => {
      const lt = lineTypeLabels[l.lineType] ?? { id: l.lineType, en: l.lineType };
      const effectivePrice =
        l.lineType === 'add' ? (effectiveWarranty ? 0 : Number(l.unitPrice || 0)) : 0;
      const qtyVal = Number(l.qtyDemand || 0);
      const rateNum = Number(l.taxRate || 0);
      const lineSub =
        l.lineType === 'add'
          ? effectiveWarranty
            ? 0
            : Number(l.priceSubtotal || Math.round(qtyVal * effectivePrice))
          : 0;
      tableRows.push({
        kind: 'item',
        cells: {
          no: String(idx + 1),
          sku: labelText(lang, lt.id, lt.en),
          description: sanitizePdfText(
            l.description ||
              (l.productName ? `[${l.productSku || '-'}] ${l.productName}` : `#${l.productId}`)
          ),
          batchNumber: sanitizePdfText(l.lotNumber || '-'),
          expiredDate: '-',
          qty: formatQty(qtyVal),
          uom: sanitizePdfText(l.uom || 'Unit'),
          unitPrice: l.lineType === 'add' ? fmtMoney(effectivePrice, lang) : '-',
          discount: '0%',
          tax: l.lineType === 'add' && rateNum > 0 ? `${rateNum}%` : '-',
          subtotal: l.lineType === 'add' ? fmtMoney(lineSub, lang) : '-',
          notes: sanitizePdfText(l.notes || '-'),
        },
      });
    });
  }

  if (operations.length > 0) {
    tableRows.push({
      kind: 'section',
      cells: {
        description: labelText(lang, 'Operasi / Jasa (Operations)', 'Operations'),
      },
    });
    operations.forEach((op, idx) => {
      const effectivePrice = effectiveWarranty ? 0 : Number(op.unitPrice || 0);
      const qtyVal = Number(op.qty || 0);
      const rateNum = Number(op.taxRate || 0);
      const opSub = effectiveWarranty
        ? 0
        : Number(op.priceSubtotal || Math.round(qtyVal * effectivePrice));
      tableRows.push({
        kind: 'item',
        cells: {
          no: String(idx + 1),
          sku: labelText(lang, 'Jasa', 'Service'),
          description: sanitizePdfText(
            op.description ||
              (op.productName ? `[${op.productSku || '-'}] ${op.productName}` : `#${op.productId}`)
          ),
          batchNumber: '-',
          expiredDate: '-',
          qty: formatQty(qtyVal),
          uom: sanitizePdfText(op.uom || 'Unit'),
          unitPrice: fmtMoney(effectivePrice, lang),
          discount: '0%',
          tax: rateNum > 0 ? `${rateNum}%` : '-',
          subtotal: fmtMoney(opSub, lang),
          notes: '-',
        },
      });
    });
  }

  const computedUntaxed = effectiveWarranty
    ? 0
    : Number(
        ro.amountUntaxed ||
          lines
            .filter((l) => l.lineType === 'add')
            .reduce((s, l) => s + Number(l.priceSubtotal || 0), 0) +
            operations.reduce((s, o) => s + Number(o.priceSubtotal || 0), 0)
      );
  const computedTax = effectiveWarranty
    ? 0
    : Number(
        ro.amountTax ||
          lines
            .filter((l) => l.lineType === 'add')
            .reduce((s, l) => s + Number(l.priceTax || 0), 0) +
            operations.reduce((s, o) => s + Number(o.priceTax || 0), 0)
      );
  const computedTotal = effectiveWarranty
    ? 0
    : Number(ro.amountTotal || computedUntaxed + computedTax);

  const notesList: string[] = [];
  if (ro.description) notesList.push(`${labelText(lang, 'Deskripsi', 'Description')}: ${ro.description}`);
  if (ro.diagnosis) notesList.push(`${labelText(lang, 'Diagnosa', 'Diagnosis')}: ${ro.diagnosis}`);
  if (ro.internalNotes) notesList.push(`${labelText(lang, 'Catatan Internal', 'Repair Notes')}: ${ro.internalNotes}`);
  if (ro.quotationNotes) notesList.push(`${labelText(lang, 'Catatan Penawaran', 'Quotation Notes')}: ${ro.quotationNotes}`);

  return {
    templateDocType: 'sales_order',
    filename: `Repair_Order_${sanitizeFilename(ro.repairNumber)}.pdf`,
    docNumber: ro.repairNumber,
    docDateDisplay: ro.scheduledDate ? formatDate(ro.scheduledDate, fmtCfg) : '-',
    ownerCompany: companyBundle.company,
    accentHex: getAccentHex(companyBundle.company.companyRole, companyBundle.settings?.accentColor),
    categoryLabel: labelText(lang, 'PENAWARAN & ORDER PERBAIKAN', 'REPAIR ORDER & QUOTATION'),
    title: labelText(lang, 'REPAIR ORDER', 'REPAIR ORDER'),
    statusText,
    leftCardTitle: labelText(lang, 'PELANGGAN & UNIT', 'CUSTOMER & UNIT'),
    leftCardLines: [
      {
        label: labelText(lang, 'Pelanggan', 'Customer'),
        value: sanitizePdfText(partner?.name || '-'),
        bold: true,
      },
      ...(ro.deliveryAddress
        ? [
            {
              label: labelText(lang, 'Alamat Kirim', 'Delivery Address'),
              value: sanitizePdfText(ro.deliveryAddress),
            },
          ]
        : []),
      ...(ro.invoiceAddress
        ? [
            {
              label: labelText(lang, 'Alamat Tagih', 'Invoicing Address'),
              value: sanitizePdfText(ro.invoiceAddress),
            },
          ]
        : []),
      {
        label: labelText(lang, 'Produk', 'Product'),
        value: sanitizePdfText(
          mainProduct ? `[${mainProduct.sku}] ${mainProduct.name}` : `#${ro.productId}`
        ),
        bold: true,
      },
      {
        label: labelText(lang, 'Qty / Satuan', 'Qty / UoM'),
        value: `${formatQty(Number(ro.qty || 1))} ${ro.uom || 'Unit'}`,
        mono: true,
      },
      {
        label: labelText(lang, 'Lot / Serial', 'Lot / Serial'),
        value: sanitizePdfText(ro.lotNumber || '-'),
        mono: true,
      },
      {
        label: labelText(lang, 'Garansi', 'Warranty'),
        value: effectiveWarranty
          ? labelText(lang, 'Ya (Harga Rp 0)', 'Yes (Zero Price)')
          : ro.warrantyExpiryDate
            ? `${labelText(lang, 'Berakhir', 'Expired')}: ${formatDate(ro.warrantyExpiryDate, fmtCfg)}`
            : labelText(lang, 'Tidak', 'No'),
      },
    ],
    rightCardTitle: labelText(lang, 'DETAIL PERBAIKAN', 'REPAIR DETAILS'),
    rightCardLines: [
      {
        label: labelText(lang, 'No. Repair', 'Repair No.'),
        value: ro.repairNumber,
        mono: true,
        bold: true,
      },
      {
        label: labelText(lang, 'Tanggal Jadwal', 'Scheduled Date'),
        value: ro.scheduledDate ? formatDate(ro.scheduledDate, fmtCfg) : '-',
        mono: true,
      },
      {
        label: labelText(lang, 'Metode Tagih', 'Invoice Method'),
        value: labelText(lang, invMethodInfo.id, invMethodInfo.en),
      },
      ...(pricelist
        ? [
            {
              label: labelText(lang, 'Daftar Harga', 'Pricelist'),
              value: sanitizePdfText(`${pricelist.name} (${pricelist.currencyCode})`),
            },
          ]
        : []),
      {
        label: labelText(lang, 'Penanggung Jawab', 'Responsible'),
        value: sanitizePdfText(responsible?.displayName || responsible?.email || '-'),
      },
      {
        label: labelText(lang, 'Status', 'Status'),
        value: statusText,
        bold: true,
      },
      {
        label: labelText(lang, 'Lokasi Tujuan', 'Location'),
        value: sanitizePdfText(ro.productDestLocation || '-'),
        mono: true,
      },
    ],
    columns: [
      { key: 'no', label: 'No', ...STANDARD_COLUMN_LAYOUT.no },
      { key: 'sku', label: labelText(lang, 'Tipe', 'Type'), ...STANDARD_COLUMN_LAYOUT.sku },
      {
        key: 'description',
        label: labelText(lang, 'Deskripsi / Item', 'Description / Item'),
        ...STANDARD_COLUMN_LAYOUT.description,
      },
      { key: 'batchNumber', label: 'Lot', ...STANDARD_COLUMN_LAYOUT.batchNumber },
      { key: 'expiredDate', label: 'Exp', ...STANDARD_COLUMN_LAYOUT.expiredDate },
      { key: 'qty', label: labelText(lang, 'Jml', 'Qty'), ...STANDARD_COLUMN_LAYOUT.qty },
      { key: 'uom', label: 'UoM', ...STANDARD_COLUMN_LAYOUT.uom },
      {
        key: 'unitPrice',
        label: labelText(lang, 'Harga', 'Price'),
        ...STANDARD_COLUMN_LAYOUT.unitPrice,
      },
      { key: 'discount', label: labelText(lang, 'Diskon', 'Disc'), ...STANDARD_COLUMN_LAYOUT.discount },
      { key: 'tax', label: labelText(lang, 'Pajak', 'Tax'), ...STANDARD_COLUMN_LAYOUT.tax },
      {
        key: 'subtotal',
        label: labelText(lang, 'Subtotal', 'Subtotal'),
        ...STANDARD_COLUMN_LAYOUT.subtotal,
      },
      { key: 'notes', label: labelText(lang, 'Catatan', 'Notes'), ...STANDARD_COLUMN_LAYOUT.notes },
    ],
    rows: tableRows,
    summaryLines: [
      {
        label: labelText(lang, 'Subtotal (DPP)', 'Untaxed Amount'),
        value: fmtMoney(computedUntaxed, lang),
      },
      {
        label: labelText(lang, 'Pajak', 'Taxes'),
        value: fmtMoney(computedTax, lang),
      },
      {
        label: labelText(lang, 'Total', 'Total'),
        value: fmtMoney(computedTotal, lang),
        bold: true,
        highlight: true,
      },
    ],
    notesTitle: labelText(lang, 'Catatan Perbaikan & Penawaran', 'Repair & Quotation Notes'),
    notesText: notesList.length > 0 ? notesList.join('\n') : null,
    signatures: [
      labelText(lang, 'Teknisi / Gudang', 'Technician / Warehouse'),
      labelText(lang, 'Penanggung Jawab', 'Responsible'),
      labelText(lang, 'Pelanggan', 'Customer'),
    ],
    lang,
  };
}

async function buildExpenseClaimPayload(
  expenseId: number,
  ctx: DocumentPdfRequestContext,
  fmtCfg: ActiveFormattingConfig
): Promise<PdfRenderPayload> {
  const [loaded] = await loadAuthorizedExpenseBundles([expenseId], ctx);
  const companyBundle = await loadCompanyContextBundle(loaded.row.companyId);
  return buildExpenseVoucherPayloadFromBundles([loaded], companyBundle, fmtCfg);
}

async function buildExpenseReportPayload(
  reportId: number,
  ctx: DocumentPdfRequestContext,
  fmtCfg: ActiveFormattingConfig
): Promise<PdfRenderPayload> {
  const lang = fmtCfg.language;
  const [report] = await db
    .select()
    .from(expenseReports)
    .where(and(eq(expenseReports.id, reportId), eq(expenseReports.companyId, ctx.activeCompany.id)))
    .limit(1);

  if (!report) {
    throw new DocumentPdfError(
      'DOCUMENT_NOT_FOUND',
      404,
      'Laporan klaim biaya tidak ditemukan pada perusahaan aktif.'
    );
  }

  // Enforce same authorization rules as expense claims / report detail
  const canSeeAll =
    ctx.activeCompany.role === 'admin' ||
    ctx.userRole === 'admin' ||
    hasPerm(ctx, 'expenses', 'approve_all') ||
    hasPerm(ctx, 'expenses', 'post') ||
    hasPerm(ctx, 'expenses', 'pay') ||
    hasPerm(ctx, 'expenses', 'configure');
  let authorized = canSeeAll;
  if (!authorized && report.employeeUserId === ctx.actorUserId) {
    authorized =
      hasPerm(ctx, 'expenses', 'view_own') ||
      hasPerm(ctx, 'expenses', 'approve_team');
  }
  if (!authorized && hasPerm(ctx, 'expenses', 'approve_team')) {
    if (report.approverUserId === ctx.actorUserId) {
      authorized = true;
    } else {
      const [member] = await db
        .select({ expenseApproverUserId: userCompanies.expenseApproverUserId })
        .from(userCompanies)
        .where(
          and(
            eq(userCompanies.companyId, report.companyId),
            eq(userCompanies.userId, report.employeeUserId),
            eq(userCompanies.isActive, true)
          )
        )
        .limit(1);
      if (member?.expenseApproverUserId === ctx.actorUserId) {
        authorized = true;
      }
    }
  }
  if (!authorized) {
    throw new DocumentPdfError(
      'PERMISSION_DENIED',
      403,
      'Anda tidak memiliki hak akses untuk mencetak Bukti Klaim Biaya ini.'
    );
  }

  const [lines, companyBundle, reportPayments, jeRows] = await runDbTasks([
    () =>
      db
        .select()
        .from(expenses)
        .where(and(eq(expenses.companyId, report.companyId), eq(expenses.reportId, report.id)))
        .orderBy(asc(expenses.expenseDate), asc(expenses.id)),
    () => loadCompanyContextBundle(report.companyId),
    () =>
      db
        .select()
        .from(payments)
        .where(
          and(
            eq(payments.companyId, report.companyId),
            report.paymentId
              ? or(eq(payments.expenseReportId, report.id), eq(payments.id, report.paymentId))
              : eq(payments.expenseReportId, report.id)
          )
        )
        .orderBy(asc(payments.paymentDate), asc(payments.id)),
    () =>
      report.journalEntryId
        ? db
            .select({ id: journalEntries.id, entryNumber: journalEntries.entryNumber })
            .from(journalEntries)
            .where(and(eq(journalEntries.id, report.journalEntryId), eq(journalEntries.companyId, report.companyId)))
            .limit(1)
        : Promise.resolve([]),
  ]);

  const catIds = Array.from(new Set(lines.map((l) => l.categoryId)));
  const userIds = Array.from(
    new Set(report.approverUserId ? [report.employeeUserId, report.approverUserId] : [report.employeeUserId])
  );

  const [catRows, userRows] = await runDbTasks([
    () =>
      catIds.length > 0
        ? db.select().from(expenseCategories).where(inArray(expenseCategories.id, catIds))
        : Promise.resolve([]),
    () =>
      userIds.length > 0
        ? db
            .select({ id: users.id, displayName: users.displayName, email: users.email })
            .from(users)
            .where(inArray(users.id, userIds))
        : Promise.resolve([]),
  ]);

  const catMap = new Map(catRows.map((c) => [c.id, c.name]));
  const userMap = new Map(userRows.map((u) => [u.id, u.displayName || u.email]));

  const employeeName = userMap.get(report.employeeUserId) || `User #${report.employeeUserId}`;
  const approverName = report.approverUserId
    ? userMap.get(report.approverUserId) ?? null
    : null;
  const journalEntryNumber = jeRows[0]?.entryNumber ?? null;

  const totalGrand = lines.reduce((s, l) => s + Math.round(Number(l.totalAmount || 0)), 0);
  const totalTax = lines.reduce((s, l) => s + Math.round(Number(l.taxAmount || 0)), 0);
  const totalUntaxed = totalGrand - totalTax;

  const postedPayments = reportPayments.filter((p) => p.state === 'posted');
  const paidAmount = postedPayments.reduce((s, p) => s + Math.round(Number(p.amount || 0)), 0);
  const remainingAmount = Math.max(0, totalGrand - paidAmount);
  const paymentStatus: 'not_paid' | 'partial' | 'paid' =
    totalGrand > 0 && paidAmount >= totalGrand
      ? 'paid'
      : paidAmount > 0
        ? 'partial'
        : 'not_paid';

  const reportStateLabel = (() => {
    if (report.approvalState === 'refused') return labelText(lang, 'DITOLAK', 'REFUSED');
    if (report.reversalEntryId) return labelText(lang, 'DRAFT', 'DRAFT');
    if (report.journalEntryId && paymentStatus === 'paid') return labelText(lang, 'SELESAI', 'DONE');
    if (report.journalEntryId) return labelText(lang, 'DIPOSTING', 'POSTED');
    if (report.approvalState === 'approved') return labelText(lang, 'DISETUJUI', 'APPROVED');
    if (report.approvalState === 'submitted') return labelText(lang, 'DIAJUKAN', 'SUBMITTED');
    return labelText(lang, 'DRAFT', 'DRAFT');
  })();

  const payStatusLabel =
    paymentStatus === 'paid'
      ? labelText(lang, 'Lunas', 'Paid')
      : paymentStatus === 'partial'
        ? labelText(lang, 'Sebagian', 'Partial')
        : labelText(lang, 'Belum Dibayar', 'Not Paid');

  const paymentMode = lines[0]?.paymentMode === 'company_account' ? 'company_account' : 'own_account';
  const paymentModeText =
    paymentMode === 'company_account'
      ? labelText(lang, 'Kas / Kartu Perusahaan', 'Company Account')
      : labelText(lang, 'Reimburse Karyawan (Talangan)', 'Employee Reimbursement');

  const notesList: string[] = [];
  if (report.refuseReason) {
    notesList.push(`[${labelText(lang, 'Ditolak', 'Refused')}: ${report.refuseReason}]`);
  }
  for (const l of lines) {
    if (l.notes) notesList.push(`${l.expenseNumber}: ${l.notes}`);
  }

  return {
    templateDocType: 'payment_receipt',
    filename: `Bukti_Klaim_${sanitizeFilename(report.reportNumber)}.pdf`,
    docNumber: report.reportNumber,
    docDateDisplay: formatDate(report.accountingDate, fmtCfg),
    ownerCompany: companyBundle.company,
    accentHex: getAccentHex(companyBundle.company.companyRole, companyBundle.settings?.accentColor),
    categoryLabel: labelText(lang, 'LAPORAN BUKTI KLAIM BIAYA', 'EXPENSE REPORT VOUCHER'),
    title: labelText(lang, 'BUKTI KLAIM BIAYA', 'EXPENSE CLAIM VOUCHER'),
    statusText: reportStateLabel,
    leftCardTitle: labelText(lang, 'INFORMASI KARYAWAN & LAPORAN', 'EMPLOYEE & REPORT INFO'),
    leftCardLines: [
      { label: labelText(lang, 'Nama Laporan', 'Report Name'), value: sanitizePdfText(report.name), bold: true },
      { label: labelText(lang, 'Karyawan', 'Employee'), value: employeeName, bold: true },
      { label: labelText(lang, 'Perusahaan', 'Company'), value: companyBundle.company.legalName },
      { label: labelText(lang, 'Cara Bayar', 'Payment Mode'), value: paymentModeText },
      { label: labelText(lang, 'Jumlah Item', 'Line Count'), value: String(lines.length), mono: true },
    ],
    rightCardTitle: labelText(lang, 'RINGKASAN, PERSETUJUAN & BAYAR', 'APPROVAL & PAYMENT'),
    rightCardLines: [
      {
        label: labelText(lang, 'No. Laporan', 'Report No.'),
        value: report.reportNumber,
        mono: true,
        bold: true,
      },
      {
        label: labelText(lang, 'Tgl. Akuntansi', 'Accounting Date'),
        value: formatDate(report.accountingDate, fmtCfg),
        mono: true,
      },
      { label: labelText(lang, 'Status', 'Status'), value: reportStateLabel, bold: true },
      { label: labelText(lang, 'Status Bayar', 'Payment Status'), value: payStatusLabel, bold: true },
      {
        label: labelText(lang, 'Approver', 'Approver'),
        value: approverName || labelText(lang, 'Auto-Approve', 'Auto-Approved'),
      },
      ...(report.approvedAt
        ? [
            {
              label: labelText(lang, 'Tgl. Approve', 'Approved At'),
              value: formatDateTime(report.approvedAt.toISOString(), fmtCfg),
              mono: true,
            },
          ]
        : []),
      ...(journalEntryNumber
        ? [
            {
              label: labelText(lang, 'No. Jurnal', 'Journal No.'),
              value: journalEntryNumber,
              mono: true,
              bold: true,
            },
          ]
        : []),
      ...(postedPayments.length > 0
        ? [
            {
              label: labelText(lang, 'No. Bayar', 'Payment No.'),
              value: postedPayments.map((p) => p.paymentNumber).join(', '),
              mono: true,
            },
          ]
        : []),
    ],
    columns: [
      { key: 'no', label: 'No', ...STANDARD_COLUMN_LAYOUT.no },
      { key: 'sku', label: labelText(lang, 'Kategori', 'Category'), ...STANDARD_COLUMN_LAYOUT.sku },
      { key: 'description', label: labelText(lang, 'Deskripsi Biaya', 'Description'), ...STANDARD_COLUMN_LAYOUT.description },
      { key: 'batchNumber', label: 'Batch', ...STANDARD_COLUMN_LAYOUT.batchNumber },
      { key: 'expiredDate', label: 'Exp', ...STANDARD_COLUMN_LAYOUT.expiredDate },
      { key: 'qty', label: labelText(lang, 'Jml', 'Qty'), ...STANDARD_COLUMN_LAYOUT.qty },
      { key: 'uom', label: 'UoM', ...STANDARD_COLUMN_LAYOUT.uom },
      { key: 'unitPrice', label: labelText(lang, 'Total Awal', 'Amount'), ...STANDARD_COLUMN_LAYOUT.unitPrice },
      { key: 'discount', label: labelText(lang, 'Diskon', 'Disc'), ...STANDARD_COLUMN_LAYOUT.discount },
      { key: 'tax', label: labelText(lang, 'Pajak', 'Tax'), ...STANDARD_COLUMN_LAYOUT.tax },
      { key: 'subtotal', label: labelText(lang, 'Total', 'Total'), ...STANDARD_COLUMN_LAYOUT.subtotal },
      { key: 'notes', label: labelText(lang, 'Ref / Tgl', 'Ref / Date'), ...STANDARD_COLUMN_LAYOUT.notes },
    ],
    rows: lines.map((l, idx) => ({
      kind: 'item' as const,
      cells: {
        no: String(idx + 1),
        sku: sanitizePdfText(catMap.get(l.categoryId) || '-'),
        description: sanitizePdfText(`[${l.expenseNumber}] ${l.description}`),
        batchNumber: '-',
        expiredDate: '-',
        qty: '1',
        uom: '-',
        unitPrice: fmtMoney(l.totalAmount - l.taxAmount, lang),
        discount: '0%',
        tax: fmtMoney(l.taxAmount, lang),
        subtotal: fmtMoney(l.totalAmount, lang),
        notes: sanitizePdfText(l.reference || formatDate(l.expenseDate, fmtCfg)),
      },
    })),
    summaryLines: [
      {
        label: labelText(lang, 'Subtotal (Sebelum Pajak)', 'Subtotal (Excl. Tax)'),
        value: fmtMoney(totalUntaxed, lang),
      },
      {
        label: labelText(lang, 'Pajak', 'Tax'),
        value: fmtMoney(totalTax, lang),
      },
      {
        label: labelText(lang, 'Total Laporan Biaya', 'Total Expense Report'),
        value: fmtMoney(totalGrand, lang),
        bold: true,
        highlight: true,
      },
      ...(paidAmount > 0
        ? [
            {
              label: labelText(lang, 'Sudah Dibayar', 'Paid Amount'),
              value: fmtMoney(paidAmount, lang),
            },
            {
              label: labelText(lang, 'Sisa Belum Dibayar', 'Remaining Balance'),
              value: fmtMoney(remainingAmount, lang),
              bold: true,
            },
          ]
        : []),
    ],
    notesTitle: labelText(lang, 'Catatan Laporan', 'Report Notes'),
    notesText: notesList.length > 0 ? notesList.join('\n') : null,
    signatures: [
      labelText(lang, 'Karyawan', 'Employee'),
      labelText(lang, 'Approver', 'Approver'),
      labelText(lang, 'Akuntan', 'Accountant'),
    ],
    lang,
  };
}

let pdfKitCtorPromise: Promise<typeof PDFDocumentType> | null = null;

async function loadPdfKit(): Promise<typeof PDFDocumentType> {
  if (!pdfKitCtorPromise) {
    pdfKitCtorPromise = (async () => {
      try {
        const [
          pdfkitMod,
          helvetica,
          helveticaBold,
          helveticaOblique,
          helveticaBoldOblique,
          courier,
          courierBold,
          courierBoldOblique,
        ] = await Promise.all([
          import('pdfkit'),
          import('pdfkit/standard-fonts/Helvetica'),
          import('pdfkit/standard-fonts/HelveticaBold'),
          import('pdfkit/standard-fonts/HelveticaOblique'),
          import('pdfkit/standard-fonts/HelveticaBoldOblique'),
          import('pdfkit/standard-fonts/Courier'),
          import('pdfkit/standard-fonts/CourierBold'),
          import('pdfkit/standard-fonts/CourierBoldOblique'),
        ]);

        const modAny = pdfkitMod as unknown as {
          default?: typeof PDFDocumentType & { registerStdFonts?: (...fonts: unknown[]) => void };
          PDFDocument?: typeof PDFDocumentType;
          registerStdFonts?: (...fonts: unknown[]) => void;
        };

        const Ctor = (modAny.default ?? modAny.PDFDocument ?? pdfkitMod) as typeof PDFDocumentType;
        const registerStdFonts =
          modAny.registerStdFonts ?? modAny.default?.registerStdFonts;

        if (typeof registerStdFonts === 'function') {
          const unwrap = (m: unknown) =>
            (m && typeof m === 'object' && 'default' in m ? (m as { default: unknown }).default : m);
          registerStdFonts(
            unwrap(helvetica),
            unwrap(helveticaBold),
            unwrap(helveticaOblique),
            unwrap(helveticaBoldOblique),
            unwrap(courier),
            unwrap(courierBold),
            unwrap(courierBoldOblique)
          );
        }

        return Ctor;
      } catch (err) {
        pdfKitCtorPromise = null;
        throw new DocumentPdfError(
          'PDF_ENGINE_UNAVAILABLE',
          503,
          `Engine PDF (pdfkit) tidak tersedia di runtime: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    })();
  }
  return pdfKitCtorPromise;
}

const MM_TO_PT = 2.83464567;

function resolvePdfFont(
  base: 'Helvetica' | 'Courier',
  style?: Partial<PrintTextBlockStyle> | null
): string {
  const bold = Boolean(style?.bold);
  const italic = Boolean(style?.italic);
  if (base === 'Courier') {
    if (bold && italic) return 'Courier-BoldOblique';
    if (bold) return 'Courier-Bold';
    return 'Courier';
  }
  if (bold && italic) return 'Helvetica-BoldOblique';
  if (bold) return 'Helvetica-Bold';
  if (italic) return 'Helvetica-Oblique';
  return 'Helvetica';
}

function drawQrCodeVector(
  doc: InstanceType<typeof PDFDocumentType>,
  text: string,
  x: number,
  y: number,
  sizePt: number
) {
  const matrix = buildDocumentQrMatrix(text, 21);
  const n = matrix.length;
  const pad = 2;
  const cell = (sizePt - pad * 2) / n;

  doc
    .save()
    .rect(x, y, sizePt, sizePt)
    .fillAndStroke('#FFFFFF', '#CBD5E1')
    .fillColor('#0F172A');

  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (matrix[r][c]) {
        doc.rect(x + pad + c * cell, y + pad + r * cell, cell + 0.15, cell + 0.15);
      }
    }
  }
  doc.fill().restore();
}

function resolveTemplateAccentHex(
  template: DocumentPrintTemplateConfig | undefined,
  fallbackHex: string
): string {
  const custom = template?.headerConfig?.accentColor;
  if (custom && /^#[0-9a-fA-F]{6}$/.test(custom)) {
    return custom;
  }
  return fallbackHex;
}

function resolveEffectiveExpedition(
  payload: PdfRenderPayload,
  template?: DocumentPrintTemplateConfig
) {
  if (!template?.headerConfig?.showExpeditionInfo) return null;
  const carrierName =
    payload.expeditionInfo?.carrierName?.trim() ||
    template.headerConfig.defaultCourierName?.trim() ||
    '';
  const vehiclePlate =
    payload.expeditionInfo?.vehiclePlate?.trim() ||
    template.headerConfig.defaultVehiclePlate?.trim() ||
    '';
  const driverName =
    payload.expeditionInfo?.driverName?.trim() ||
    template.headerConfig.defaultDriverName?.trim() ||
    '';
  const trackingNumber = payload.expeditionInfo?.trackingNumber?.trim() || '';

  if (!carrierName && !vehiclePlate && !driverName && !trackingNumber) {
    return {
      carrierName: '-',
      vehiclePlate: '-',
      driverName: '-',
      trackingNumber: '',
    };
  }
  return { carrierName, vehiclePlate, driverName, trackingNumber };
}

function resolveEffectiveBankBox(
  payload: PdfRenderPayload,
  template?: DocumentPrintTemplateConfig
) {
  const ftr = template?.footerConfig;
  if (ftr && !ftr.showBankAccount) return null;

  const hasOverride = Boolean(
    ftr?.bankNameOverride || ftr?.bankAccountNumberOverride || ftr?.bankAccountHolderOverride
  );
  if (!payload.bankBox && !hasOverride) return null;

  const bankName =
    ftr?.bankNameOverride?.trim() || payload.bankBox?.bankName || docT(payload.lang, 'default.bankName');
  const accountNumber =
    ftr?.bankAccountNumberOverride?.trim() || payload.bankBox?.accountNumber || '-';
  const accountName =
    ftr?.bankAccountHolderOverride?.trim() ||
    payload.bankBox?.accountName ||
    payload.ownerCompany.legalName;
  const dueDateText =
    ftr?.showPaymentDueDate !== false
      ? payload.dueDateDisplay || payload.bankBox?.dueDateText || null
      : null;

  return {
    title:
      payload.bankBox?.title ||
      labelText(payload.lang, 'INFORMASI REKENING PEMBAYARAN', 'BANK PAYMENT ACCOUNT'),
    bankName,
    accountNumber,
    accountName,
    dueDateText,
  };
}

async function renderShippingLabelPdf(
  payload: PdfRenderPayload,
  logoBuf: Buffer | null,
  template: DocumentPrintTemplateConfig
): Promise<Buffer> {
  const PDFDocument = await loadPdfKit();
  return new Promise((resolve, reject) => {
    const labelPt = 100 * MM_TO_PT; // 283.46 pt
    const mTop = Math.round(Math.min(14, Math.max(2, template.marginTopMm)) * MM_TO_PT);
    const mRight = Math.round(Math.min(14, Math.max(2, template.marginRightMm)) * MM_TO_PT);
    const mBottom = Math.round(Math.min(14, Math.max(2, template.marginBottomMm)) * MM_TO_PT);
    const mLeft = Math.round(Math.min(14, Math.max(2, template.marginLeftMm)) * MM_TO_PT);

    const doc = new PDFDocument({
      size: [labelPt, labelPt],
      margins: { top: mTop, right: mRight, bottom: 0, left: mLeft },
      bufferPages: true,
      info: {
        Title: sanitizePdfText(`${payload.title} - ${payload.docNumber}`),
        Author: sanitizePdfText(payload.ownerCompany.legalName),
        Subject: sanitizePdfText(payload.docNumber),
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err: Error) => reject(err));

    const hdrCfg = template.headerConfig;
    const ftrCfg = template.footerConfig;
    const typo = hdrCfg.typography;
    const accentHex = resolveTemplateAccentHex(template, payload.accentHex);

    const leftX = mLeft;
    const rightX = labelPt - mRight;
    const contentW = rightX - leftX;
    const bottomLimitY = labelPt - mBottom;

    // Outer sticker border
    doc
      .save()
      .roundedRect(leftX, mTop, contentW, bottomLimitY - mTop, 4)
      .lineWidth(1)
      .strokeColor('#CBD5E1')
      .stroke()
      .restore();

    const innerLeft = leftX + 7;
    const innerRight = rightX - 7;
    const innerW = innerRight - innerLeft;
    let y = mTop + 7;

    // 1. SENDER + QR HEADER
    const qrSize = hdrCfg.showQrCode ? 36 : 0;
    const senderBoxW = qrSize > 0 ? innerW - qrSize - 6 : innerW;
    let sx = innerLeft;

    if (hdrCfg.showLogo) {
      const logoBox = 24;
      if (logoBuf) {
        try {
          doc.image(logoBuf, sx, y, { fit: [logoBox, logoBox], align: 'center', valign: 'center' });
        } catch {
          // ignore logo error
        }
      } else {
        doc
          .save()
          .roundedRect(sx, y, logoBox, logoBox, 3)
          .fillColor(accentHex)
          .fill()
          .fillColor('#FFFFFF')
          .font('Helvetica-Bold')
          .fontSize(7.5)
          .text(sanitizePdfText(payload.ownerCompany.code || 'ERP').slice(0, 4), sx, y + 8, {
            width: logoBox,
            align: 'center',
          })
          .restore();
      }
      sx += logoBox + 6;
    }

    const senderTextW = Math.max(80, senderBoxW - (sx - innerLeft));
    let sy = y;
    doc
      .font('Helvetica-Bold')
      .fontSize(6)
      .fillColor(accentHex)
      .text(labelText(payload.lang, 'PENGIRIM (FROM):', 'FROM:'), sx, sy, { width: senderTextW });
    sy = doc.y + 1;

    if (hdrCfg.showLegalName) {
      doc
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .fillColor('#0F172A')
        .text(sanitizePdfText(payload.ownerCompany.legalName), sx, sy, { width: senderTextW });
      sy = doc.y + 1;
    }

    const senderSub = [
      hdrCfg.showAddress ? payload.ownerCompany.address : null,
      hdrCfg.showPhone ? payload.ownerCompany.phone : null,
    ]
      .filter(Boolean)
      .join(' · ');
    if (senderSub) {
      doc
        .font('Helvetica')
        .fontSize(6)
        .fillColor('#475569')
        .text(sanitizePdfText(senderSub), sx, sy, { width: senderTextW, height: 18, ellipsis: true });
      sy = doc.y;
    }

    if (hdrCfg.showQrCode) {
      drawQrCodeVector(
        doc,
        `${payload.ownerCompany.code}|${payload.docNumber}|${payload.templateDocType}`,
        innerRight - qrSize,
        y,
        qrSize
      );
    }

    y = Math.max(y + (hdrCfg.showLogo ? 26 : 0), y + qrSize, sy) + 5;

    // 2. ACCENT STRIP: DOC NUMBER & DATE
    const stripH = 22;
    doc.save().rect(innerLeft, y, innerW, stripH).fillColor(accentHex).fill().restore();
    doc
      .font(resolvePdfFont('Helvetica', { bold: typo.titleStyle.bold, italic: typo.titleStyle.italic }))
      .fontSize(Math.min(9.5, Math.max(7, typo.titleFontSize - 3.5)))
      .fillColor('#FFFFFF')
      .text(sanitizePdfText(payload.docNumber), innerLeft + 6, y + 6, {
        width: innerW * 0.62,
        underline: typo.titleStyle.underline,
        lineBreak: false,
      });
    doc
      .font('Helvetica')
      .fontSize(7)
      .fillColor('#FFFFFF')
      .text(sanitizePdfText(payload.docDateDisplay || ''), innerLeft + innerW * 0.62, y + 7, {
        width: innerW * 0.38 - 6,
        align: 'right',
        lineBreak: false,
      });
    y += stripH + 6;

    // 3. RECIPIENT BOX
    const recName = sanitizePdfText(
      payload.recipientInfo?.name || payload.leftCardLines[0]?.value || '-'
    );
    const recPhone = sanitizePdfText(payload.recipientInfo?.phone || '');
    const recAddr = sanitizePdfText(
      payload.recipientInfo?.address || payload.leftCardLines[1]?.value || '-'
    );

    const recBoxH = 74;
    doc
      .save()
      .roundedRect(innerLeft, y, innerW, recBoxH, 3)
      .fillAndStroke('#F8FAFC', '#CBD5E1')
      .restore();
    doc
      .font('Helvetica-Bold')
      .fontSize(6.5)
      .fillColor(accentHex)
      .text(labelText(payload.lang, 'KEPADA (PENERIMA):', 'SHIP TO:'), innerLeft + 6, y + 5, {
        width: innerW - 12,
      });
    doc
      .font(resolvePdfFont('Helvetica', { bold: true, italic: typo.detailsStyle.italic }))
      .fontSize(Math.min(10.5, Math.max(8, typo.bodyFontSize + 0.5)))
      .fillColor('#0F172A')
      .text(recName, innerLeft + 6, y + 15, {
        width: innerW - 12,
        align: typo.detailsStyle.align,
        underline: typo.detailsStyle.underline,
      });
    const addrTop = Math.min(doc.y + 2, y + 34);
    if (recPhone) {
      doc
        .font('Courier-Bold')
        .fontSize(7)
        .fillColor('#334155')
        .text(`Tel: ${recPhone}`, innerLeft + 6, addrTop, { width: innerW - 12 });
    }
    doc
      .font(resolvePdfFont('Helvetica', typo.detailsStyle))
      .fontSize(7.2)
      .fillColor('#334155')
      .text(recAddr, innerLeft + 6, recPhone ? doc.y + 1.5 : addrTop, {
        width: innerW - 12,
        height: Math.max(18, y + recBoxH - (recPhone ? doc.y + 4 : addrTop + 4)),
        ellipsis: true,
        align: typo.detailsStyle.align,
      });
    y += recBoxH + 6;

    // 4. EXPEDITION + TOTAL KOLI ROW
    const expedition = resolveEffectiveExpedition(payload, template);
    const showKoli = ftrCfg.showTotalKoli;
    if (expedition || showKoli) {
      const stripBoxH = 38;
      const koliBoxW = showKoli ? 72 : 0;
      const expBoxW = koliBoxW > 0 ? innerW - koliBoxW - 6 : innerW;

      if (expedition) {
        doc
          .save()
          .roundedRect(innerLeft, y, expBoxW, stripBoxH, 3)
          .fillAndStroke('#FFFFFF', '#E2E8F0')
          .restore();
        doc
          .font('Helvetica-Bold')
          .fontSize(6)
          .fillColor('#64748B')
          .text(labelText(payload.lang, 'EKSPEDISI / KURIR', 'COURIER / CARRIER'), innerLeft + 5, y + 4, {
            width: expBoxW - 10,
          });
        const expText = [
          expedition.carrierName || '-',
          expedition.vehiclePlate
            ? `${docT(payload.lang, 'lbl.platePrefix')}: ${expedition.vehiclePlate}`
            : null,
          expedition.driverName
            ? `${docT(payload.lang, 'lbl.driverPrefix')}: ${expedition.driverName}`
            : null,
        ]
          .filter(Boolean)
          .join(' · ');
        doc
          .font('Helvetica-Bold')
          .fontSize(6.8)
          .fillColor('#0F172A')
          .text(sanitizePdfText(expText), innerLeft + 5, y + 14, {
            width: expBoxW - 10,
            height: 20,
            ellipsis: true,
          });
      }

      if (showKoli) {
        const kx = expedition ? innerLeft + expBoxW + 6 : innerLeft;
        const kw = expedition ? koliBoxW : innerW;
        const koliCount =
          typeof payload.totalKoli === 'number' && payload.totalKoli > 0
            ? payload.totalKoli
            : ftrCfg.defaultTotalKoli > 0
              ? ftrCfg.defaultTotalKoli
              : null;
        doc
          .save()
          .roundedRect(kx, y, kw, stripBoxH, 3)
          .fillAndStroke('#F0FDF4', accentHex)
          .restore();
        doc
          .font('Helvetica-Bold')
          .fontSize(6)
          .fillColor(accentHex)
          .text(
            sanitizePdfText(
              translateDefaultTemplateText(ftrCfg.koliUnitLabel, payload.lang, 'lbl.totalKoli')
            ).toUpperCase(),
            kx + 4,
            y + 4,
            {
              width: kw - 8,
              align: 'center',
            }
          );
        doc
          .font('Courier-Bold')
          .fontSize(11)
          .fillColor('#0F172A')
          .text(koliCount !== null ? String(koliCount) : '____', kx + 4, y + 16, {
            width: kw - 8,
            align: 'center',
          });
      }
      y += stripBoxH + 5;
    }

    // 5. ITEM SUMMARY + CUSTOM NOTES AT BOTTOM
    const itemCount = payload.rows.filter((r) => r.kind !== 'section' && r.kind !== 'note').length;
    const firstItem = payload.rows.find((r) => r.kind !== 'section' && r.kind !== 'note');
    const summaryText = firstItem
      ? `${docT(payload.lang, 'lbl.itemCount', { n: itemCount })}: ${firstItem.cells.description || ''}${
          itemCount > 1 ? ` ${docT(payload.lang, 'lbl.moreItems', { n: itemCount - 1 })}` : ''
        }`
      : docT(payload.lang, 'lbl.itemCount', { n: itemCount });

    if (y + 14 < bottomLimitY) {
      doc
        .font('Helvetica')
        .fontSize(6.5)
        .fillColor('#334155')
        .text(sanitizePdfText(summaryText), innerLeft, y, {
          width: innerW,
          height: 14,
          ellipsis: true,
        });
      y = doc.y + 2;
    }

    const labelNote = translateDefaultTemplateText(
      ftrCfg.customNotes?.trim() || payload.notesText?.trim() || '',
      payload.lang
    );
    if (labelNote && y + 12 < bottomLimitY - 6) {
      doc
        .font(resolvePdfFont('Helvetica', typo.footerStyle))
        .fontSize(Math.min(7, Math.max(5.5, typo.footerFontSize - 1)))
        .fillColor('#64748B')
        .text(sanitizePdfText(labelNote), innerLeft, y, {
          width: innerW,
          height: Math.max(10, bottomLimitY - y - 6),
          align: typo.footerStyle.align,
          underline: typo.footerStyle.underline,
          ellipsis: true,
        });
    }

    doc.end();
  });
}

function drawStandardDocumentOnDoc(
  doc: InstanceType<typeof PDFDocumentType>,
  payload: PdfRenderPayload,
  logoBuf: Buffer | null,
  template: DocumentPrintTemplateConfig | undefined,
  opts: {
    marginTop: number;
    marginRight: number;
    marginLeft: number;
    reservedBottom: number;
  }
): void {
  const { marginTop, marginRight, marginLeft, reservedBottom } = opts;
  const startPageIdx = (() => {
    const r = doc.bufferedPageRange();
    return r.start + r.count - 1;
  })();

  const leftX = marginLeft;
  const rightX = doc.page.width - marginRight;
  const contentWidth = rightX - leftX;
  const pageBottomY = doc.page.height - reservedBottom - 18;
  const isNarrowPage = contentWidth < 395; // A5 portrait

  const defTemplate = buildDefaultDocumentPrintTemplate(
    payload.ownerCompany.id,
    payload.templateDocType
  );
  const effectiveTpl = template ?? defTemplate;
    const hdrCfg = effectiveTpl.headerConfig;
    const ftrCfg = effectiveTpl.footerConfig;
    const tblCfg = effectiveTpl.tableConfig;
    const sigCfg = effectiveTpl.signatureConfig;
    const typo = hdrCfg.typography;

    const accentHex = resolveTemplateAccentHex(effectiveTpl, payload.accentHex);

    const titleFontPt = isNarrowPage
      ? Math.min(typo.titleFontSize, 11.5)
      : typo.titleFontSize;
    const bodyFontPt = isNarrowPage ? Math.min(typo.bodyFontSize, 7.5) : typo.bodyFontSize;
    const tableFontPt = isNarrowPage ? Math.min(typo.tableFontSize, 7) : typo.tableFontSize;
    const footerFontPt = isNarrowPage ? Math.min(typo.footerFontSize, 6.8) : typo.footerFontSize;

    // Resolve visible & scaled columns from template in configured order
    const payloadColMap = new Map(payload.columns.map((c) => [c.key, c]));
    const tplCols = tblCfg.columns.length > 0 ? tblCfg.columns : defTemplate.tableConfig.columns;

    const rawVisibleCols: PdfTableColumn[] = [];
    for (const cfgCol of tplCols) {
      if (!cfgCol.visible) continue;
      const baseCol = payloadColMap.get(cfgCol.key);
      const layout = STANDARD_COLUMN_LAYOUT[cfgCol.key] ?? { width: 60, align: 'left' as const };
      const rawLabel = cfgCol.label?.trim();
      const defaultColKey = `col.${cfgCol.key}`;
      const isDefaultIdLabel =
        rawLabel && translateDefaultTemplateText(rawLabel, 'id') === rawLabel &&
        translateDefaultTemplateText(rawLabel, 'en') !== rawLabel;
      const resolvedColLabel = !rawLabel
        ? baseCol?.label || docT(payload.lang, defaultColKey)
        : isDefaultIdLabel
          ? baseCol?.label || translateDefaultTemplateText(rawLabel, payload.lang)
          : rawLabel;
      rawVisibleCols.push({
        key: cfgCol.key,
        label: resolvedColLabel,
        width: baseCol?.width ?? layout.width,
        align: baseCol?.align ?? layout.align,
        mono: baseCol?.mono ?? layout.mono,
      });
    }

    const activeColsSrc = rawVisibleCols.length > 0 ? rawVisibleCols : payload.columns.slice(0, 1);
    const rawSumW = activeColsSrc.reduce((sum, c) => sum + c.width, 0) || 1;
    let allocatedW = 0;
    const activeColumns: PdfTableColumn[] = activeColsSrc.map((col, idx) => {
      if (idx === activeColsSrc.length - 1) {
        return { ...col, width: Math.max(22, contentWidth - allocatedW) };
      }
      const scaled = Math.max(18, Math.round((col.width / rawSumW) * contentWidth * 100) / 100);
      allocatedW += scaled;
      return { ...col, width: scaled };
    });

    // =========================================================================
    // 1. HEADER: LOGO + COMPANY IDENTITY + DOCUMENT TITLE, STATUS & QR CODE
    // =========================================================================
    const headerStartY = marginTop;
    const logoSize = isNarrowPage ? 36 : 46;
    let infoX = leftX;

    if (hdrCfg.showLogo) {
      if (logoBuf) {
        try {
          doc.image(logoBuf, leftX, headerStartY, {
            fit: [logoSize, logoSize],
            align: 'center',
            valign: 'center',
          });
          infoX = leftX + logoSize + 10;
        } catch {
          infoX = leftX;
        }
      } else {
        const badgeSize = isNarrowPage ? 34 : 42;
        doc
          .save()
          .roundedRect(leftX, headerStartY, badgeSize, badgeSize, 4)
          .fillColor(accentHex)
          .fill()
          .fillColor('#FFFFFF')
          .font('Helvetica-Bold')
          .fontSize(isNarrowPage ? 10 : 12)
          .text(
            sanitizePdfText(payload.ownerCompany.code || 'ERP').slice(0, 4),
            leftX,
            headerStartY + (badgeSize / 2 - 5),
            { width: badgeSize, align: 'center' }
          )
          .restore();
        infoX = leftX + badgeSize + 10;
      }
    }

    const qrSize = hdrCfg.showQrCode ? (isNarrowPage ? 38 : 44) : 0;
    const qrGap = qrSize > 0 ? 8 : 0;
    const titleBoxW = isNarrowPage ? 140 : 195;
    const rightReserveW = titleBoxW + qrSize + qrGap;
    const companyInfoW = Math.max(95, rightX - rightReserveW - 10 - infoX);

    let coY = headerStartY;
    if (hdrCfg.showLegalName) {
      const coLegal = sanitizePdfText(
        payload.ownerCompany.legalName || payload.ownerCompany.shortName
      );
      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(isNarrowPage ? 9.5 : 11.5)
        .text(coLegal, infoX, coY, { width: companyInfoW });
      coY = doc.y + 1.5;
    }

    doc.font('Helvetica').fontSize(isNarrowPage ? 7 : 8).fillColor('#475569');
    if (hdrCfg.showAddress && payload.ownerCompany.address) {
      doc.text(sanitizePdfText(payload.ownerCompany.address), infoX, coY, {
        width: companyInfoW,
      });
      coY = doc.y + 1;
    }

    const contactLine = [
      hdrCfg.showPhone && payload.ownerCompany.phone ? `Tel: ${payload.ownerCompany.phone}` : null,
      hdrCfg.showEmail && payload.ownerCompany.email ? payload.ownerCompany.email : null,
    ]
      .filter(Boolean)
      .join(' | ');
    if (contactLine) {
      doc.text(sanitizePdfText(contactLine), infoX, coY, { width: companyInfoW });
      coY = doc.y + 1;
    }

    const regLine = [
      hdrCfg.showNpwp && payload.ownerCompany.npwp ? `NPWP: ${payload.ownerCompany.npwp}` : null,
      hdrCfg.showBpom && payload.ownerCompany.bpomFacilityCode
        ? `CPOBAB/BPOM: ${payload.ownerCompany.bpomFacilityCode}`
        : null,
    ]
      .filter(Boolean)
      .join(' | ');
    if (regLine) {
      doc.text(sanitizePdfText(regLine), infoX, coY, { width: companyInfoW });
      coY = doc.y;
    }

    // Right side Title Block + QR
    const titleX = rightX - qrSize - qrGap - titleBoxW;
    let titleY = headerStartY;
    doc
      .font('Helvetica-Bold')
      .fontSize(isNarrowPage ? 6.5 : 7.5)
      .fillColor(accentHex)
      .text(sanitizePdfText(payload.categoryLabel).toUpperCase(), titleX, titleY, {
        width: titleBoxW,
        align: typo.titleStyle.align || 'right',
      });
    titleY = doc.y + 1.5;

    doc
      .font(resolvePdfFont('Helvetica', typo.titleStyle))
      .fontSize(titleFontPt)
      .fillColor('#0F172A')
      .text(sanitizePdfText(payload.title), titleX, titleY, {
        width: titleBoxW,
        align: typo.titleStyle.align || 'right',
        underline: typo.titleStyle.underline,
      });
    titleY = doc.y + 2;

    doc
      .font('Courier-Bold')
      .fontSize(isNarrowPage ? 8.5 : 10)
      .fillColor('#1E293B')
      .text(sanitizePdfText(payload.docNumber), titleX, titleY, {
        width: titleBoxW,
        align: typo.titleStyle.align || 'right',
      });
    titleY = doc.y + 3;

    if (payload.statusText) {
      const statusStr = sanitizePdfText(payload.statusText).toUpperCase();
      doc.font('Helvetica-Bold').fontSize(isNarrowPage ? 6.5 : 7.2);
      const pillW = Math.min(titleBoxW, Math.max(54, doc.widthOfString(statusStr) + 12));
      const pillX =
        typo.titleStyle.align === 'left'
          ? titleX
          : typo.titleStyle.align === 'center'
            ? titleX + (titleBoxW - pillW) / 2
            : titleX + titleBoxW - pillW;
      doc
        .save()
        .roundedRect(pillX, titleY, pillW, 15, 3)
        .fillAndStroke('#F8FAFC', '#CBD5E1')
        .fillColor('#334155')
        .text(statusStr, pillX, titleY + 4, { width: pillW, align: 'center' })
        .restore();
      titleY += 18;
    }

    if (hdrCfg.showQrCode) {
      drawQrCodeVector(
        doc,
        `${payload.ownerCompany.code}|${payload.docNumber}|${payload.templateDocType}`,
        rightX - qrSize,
        headerStartY,
        qrSize
      );
    }

    let y =
      Math.max(
        coY,
        titleY,
        hdrCfg.showLogo ? headerStartY + logoSize : headerStartY,
        hdrCfg.showQrCode ? headerStartY + qrSize : headerStartY
      ) + 9;
    doc
      .moveTo(leftX, y)
      .lineTo(rightX, y)
      .lineWidth(1.5)
      .strokeColor(accentHex)
      .stroke();
    y += 10;

    // =========================================================================
    // 2. METADATA 2-COLUMN CARDS (PARTNER & DOCUMENT REFERENCES)
    // =========================================================================
    const gap = isNarrowPage ? 8 : 14;
    const colW = (contentWidth - gap) / 2;
    const leftCardX = leftX;
    const rightCardX = leftX + colW + gap;
    const metaLabelW = isNarrowPage ? 54 : 74;

    const measureCardHeight = (lines: PdfMetaLine[], width: number): number => {
      let h = 22;
      for (const ln of lines) {
        doc
          .font(ln.mono ? 'Courier' : resolvePdfFont('Helvetica', {
            bold: ln.bold || typo.detailsStyle.bold,
            italic: typo.detailsStyle.italic,
          }))
          .fontSize(bodyFontPt);
        const valH = doc.heightOfString(sanitizePdfText(ln.value || '-'), {
          width: Math.max(40, width - metaLabelW - 18),
        });
        doc.font('Helvetica').fontSize(Math.max(6.5, bodyFontPt - 0.5));
        const lblH = doc.heightOfString(sanitizePdfText(ln.label), { width: metaLabelW });
        h += Math.max(valH, lblH) + 3;
      }
      return Math.max(h + 6, 52);
    };

    const cardH = Math.max(
      measureCardHeight(payload.leftCardLines, colW),
      measureCardHeight(payload.rightCardLines, colW)
    );

    const drawCard = (
      x: number,
      topY: number,
      width: number,
      height: number,
      cardTitle: string,
      lines: PdfMetaLine[]
    ) => {
      doc
        .save()
        .roundedRect(x, topY, width, height, 4)
        .fillAndStroke('#F8FAFC', '#E2E8F0')
        .restore();

      doc
        .font('Helvetica-Bold')
        .fontSize(isNarrowPage ? 6.5 : 7.5)
        .fillColor(accentHex)
        .text(sanitizePdfText(cardTitle), x + 8, topY + 6, { width: width - 16 });

      let cy = topY + 18;
      for (const ln of lines) {
        doc
          .font('Helvetica')
          .fontSize(Math.max(6.5, bodyFontPt - 0.5))
          .fillColor('#64748B')
          .text(sanitizePdfText(ln.label), x + 8, cy, { width: metaLabelW });

        doc
          .font(
            ln.mono
              ? 'Courier-Bold'
              : resolvePdfFont('Helvetica', {
                  bold: Boolean(ln.bold || typo.detailsStyle.bold),
                  italic: typo.detailsStyle.italic,
                })
          )
          .fontSize(bodyFontPt)
          .fillColor('#0F172A')
          .text(sanitizePdfText(ln.value || '-'), x + 8 + metaLabelW + 4, cy, {
            width: Math.max(40, width - metaLabelW - 20),
            align: typo.detailsStyle.align,
            underline: typo.detailsStyle.underline,
          });

        const usedH = Math.max(
          doc.heightOfString(sanitizePdfText(ln.value || '-'), {
            width: Math.max(40, width - metaLabelW - 20),
          }),
          9
        );
        cy += usedH + 3;
      }
    };

    drawCard(leftCardX, y, colW, cardH, payload.leftCardTitle, payload.leftCardLines);
    drawCard(rightCardX, y, colW, cardH, payload.rightCardTitle, payload.rightCardLines);
    y += cardH + 10;

    // Optional Expedition Strip
    const expedition = resolveEffectiveExpedition(payload, effectiveTpl);
    if (expedition) {
      const expH = 24;
      doc
        .save()
        .roundedRect(leftX, y, contentWidth, expH, 3)
        .fillAndStroke('#F0FDF4', '#CBD5E1')
        .restore();
      const parts = [
        `${labelText(payload.lang, 'Ekspedisi / Kurir', 'Carrier')}: ${expedition.carrierName || '-'}`,
        expedition.vehiclePlate
          ? `${labelText(payload.lang, 'No. Polisi', 'Plate')}: ${expedition.vehiclePlate}`
          : null,
        expedition.driverName
          ? `${labelText(payload.lang, 'Pengemudi', 'Driver')}: ${expedition.driverName}`
          : null,
        expedition.trackingNumber
          ? `${docT(payload.lang, 'lbl.awbPrefix')}: ${expedition.trackingNumber}`
          : null,
      ].filter(Boolean);
      doc
        .font('Helvetica-Bold')
        .fontSize(Math.max(6.8, bodyFontPt - 0.8))
        .fillColor('#1E293B')
        .text(sanitizePdfText(parts.join('   |   ')), leftX + 8, y + 7.5, {
          width: contentWidth - 16,
          lineBreak: false,
          ellipsis: true,
        });
      y += expH + 10;
    } else {
      y += 2;
    }

    // =========================================================================
    // 3. ITEMS TABLE WITH AUTO-PAGINATION & CONFIGURABLE HEADER REPEAT
    // =========================================================================
    const repeatHeader = tblCfg.repeatHeaderOnEveryPage !== false;
    const drawTableHeader = (startY: number): number => {
      const hdrH = isNarrowPage ? 19 : 22;
      doc
        .save()
        .rect(leftX, startY, contentWidth, hdrH)
        .fillColor(accentHex)
        .fill()
        .restore();

      let cx = leftX;
      doc.font('Helvetica-Bold').fontSize(tableFontPt).fillColor('#FFFFFF');
      for (const col of activeColumns) {
        doc.text(sanitizePdfText(col.label), cx + 3.5, startY + (hdrH - tableFontPt) / 2 - 1, {
          width: Math.max(8, col.width - 7),
          align: col.align || 'left',
          lineBreak: false,
          ellipsis: true,
        });
        cx += col.width;
      }
      return startY + hdrH;
    };

    y = drawTableHeader(y);

    payload.rows.forEach((row, idx) => {
      if (row.kind === 'section' || row.kind === 'note') {
        const text = sanitizePdfText(row.cells.description || '');
        doc
          .font(row.kind === 'section' ? 'Helvetica-Bold' : 'Helvetica-Oblique')
          .fontSize(tableFontPt);
        const textH = doc.heightOfString(text, { width: contentWidth - 12 });
        const rowH = Math.max(16, textH + 7);
        if (y + rowH > pageBottomY) {
          doc.addPage();
          y = repeatHeader ? drawTableHeader(marginTop) : marginTop;
        }
        doc
          .save()
          .rect(leftX, y, contentWidth, rowH)
          .fillAndStroke(row.kind === 'section' ? '#F8FAFC' : '#FFFFFF', '#E2E8F0')
          .restore();
        doc
          .font(row.kind === 'section' ? 'Helvetica-Bold' : 'Helvetica-Oblique')
          .fontSize(tableFontPt)
          .fillColor(row.kind === 'section' ? '#0F172A' : '#475569')
          .text(text, leftX + 6, y + 4, { width: contentWidth - 12 });
        y += rowH;
        return;
      }

      let maxCellH = 10;
      for (const col of activeColumns) {
        const val = sanitizePdfText(row.cells[col.key] ?? '');
        doc.font(col.mono ? 'Courier' : 'Helvetica').fontSize(tableFontPt);
        const h = doc.heightOfString(val, { width: Math.max(8, col.width - 7) });
        if (h > maxCellH) maxCellH = h;
      }
      const rowH = maxCellH + (isNarrowPage ? 7 : 9);

      if (y + rowH > pageBottomY) {
        doc.addPage();
        y = repeatHeader ? drawTableHeader(marginTop) : marginTop;
      }

      const bg = idx % 2 === 1 ? '#FAFAFA' : '#FFFFFF';
      doc
        .save()
        .rect(leftX, y, contentWidth, rowH)
        .fillAndStroke(bg, '#E2E8F0')
        .restore();

      let cx = leftX;
      for (const col of activeColumns) {
        const val = sanitizePdfText(row.cells[col.key] ?? '');
        doc
          .font(col.mono ? 'Courier' : 'Helvetica')
          .fontSize(tableFontPt)
          .fillColor('#0F172A')
          .text(val, cx + 3.5, y + (isNarrowPage ? 3.5 : 4.5), {
            width: Math.max(8, col.width - 7),
            align: col.align || 'left',
          });
        cx += col.width;
      }
      y += rowH;
    });

    y += 10;

    // =========================================================================
    // 4. BOTTOM SUMMARY + TOTAL KOLI + BANK BOX + NOTES + SIGNATURES
    // =========================================================================
    const colVisMap = new Map(tplCols.map((c) => [c.key, c.visible]));
    const subtotalVisible =
      colVisMap.get('subtotal') ?? payload.templateDocType !== 'customer_do';
    const hasPriceColVisible =
      subtotalVisible ||
      Boolean(colVisMap.get('unitPrice')) ||
      Boolean(colVisMap.get('tax'));

    const summaryLines =
      payload.templateDocType === 'customer_do'
        ? (payload.summaryLines || []).filter((_, i) => i < 2 || subtotalVisible)
        : hasPriceColVisible
          ? payload.summaryLines || []
          : [];

    const effectiveBankBox = resolveEffectiveBankBox(payload, effectiveTpl);
    const effectiveFooterNotes = [
      ftrCfg.customNotes?.trim()
        ? translateDefaultTemplateText(ftrCfg.customNotes.trim(), payload.lang)
        : null,
      payload.footerNote?.trim() ? payload.footerNote.trim() : null,
    ]
      .filter(Boolean)
      .join('\n');

    const activeSignatures =
      sigCfg.enabled === false
        ? []
        : sigCfg.columns
            .filter((s) => s.visible)
            .map((s) => translateDefaultTemplateText(s.label, payload.lang));

    const summaryW = summaryLines.length > 0 ? (isNarrowPage ? 155 : 210) : 0;
    const leftInfoW = summaryW > 0 ? contentWidth - summaryW - 12 : contentWidth;
    const summaryBoxH = summaryLines.length > 0 ? summaryLines.length * 16 + 12 : 0;

    const showTotalKoliBox = ftrCfg.showTotalKoli;
    let leftBlockH = 0;
    if (showTotalKoliBox) leftBlockH += 30;
    if (effectiveBankBox) leftBlockH += effectiveBankBox.dueDateText ? 70 : 60;
    if (payload.notesText) {
      doc.font(resolvePdfFont('Helvetica', typo.notesStyle)).fontSize(bodyFontPt);
      leftBlockH +=
        16 + doc.heightOfString(sanitizePdfText(payload.notesText), { width: leftInfoW }) + 6;
    }
    if (effectiveFooterNotes) {
      doc.font(resolvePdfFont('Helvetica', typo.footerStyle)).fontSize(footerFontPt);
      leftBlockH +=
        doc.heightOfString(sanitizePdfText(effectiveFooterNotes), { width: leftInfoW }) + 6;
    }

    let maxSigLabelH = 12;
    if (activeSignatures.length > 0) {
      doc
        .font(resolvePdfFont('Helvetica', typo.signatureStyle))
        .fontSize(Math.max(7, bodyFontPt - 0.5));
      const sigColW = contentWidth / activeSignatures.length;
      for (const sigLabel of activeSignatures) {
        const h = doc.heightOfString(sanitizePdfText(sigLabel), {
          width: Math.max(20, sigColW - 12),
        });
        if (h > maxSigLabelH) maxSigLabelH = h;
      }
    }
    const sigLineOffset = Math.max(42, maxSigLabelH + 24);
    const sigBlockH = activeSignatures.length > 0 ? 20 + sigLineOffset + 16 : 0;
    const neededBottomH = Math.max(summaryBoxH, leftBlockH) + sigBlockH + 8;

    if (y + neededBottomH > pageBottomY) {
      doc.addPage();
      y = marginTop + 4;
    }

    const bottomStartY = y;

    // Left: Total Koli + Bank Box + Notes + Footer Note
    let ly = bottomStartY;
    if (showTotalKoliBox) {
      const koliVal =
        typeof payload.totalKoli === 'number' && payload.totalKoli > 0
          ? String(payload.totalKoli)
          : ftrCfg.defaultTotalKoli > 0
            ? String(ftrCfg.defaultTotalKoli)
            : '______';
      doc
        .save()
        .roundedRect(leftX, ly, leftInfoW, 24, 3)
        .fillAndStroke('#F0FDF4', '#CBD5E1')
        .restore();
      doc
        .font('Helvetica-Bold')
        .fontSize(Math.max(7, bodyFontPt - 0.5))
        .fillColor('#0F172A')
        .text(
          sanitizePdfText(
            `${docT(payload.lang, 'lbl.totalPackages')} (${translateDefaultTemplateText(
              ftrCfg.koliUnitLabel,
              payload.lang,
              'default.koliUnit'
            )}):  ${koliVal}`
          ),
          leftX + 8,
          ly + 7.5,
          { width: leftInfoW - 16 }
        );
      ly += 30;
    }

    if (effectiveBankBox) {
      const bBoxH = effectiveBankBox.dueDateText ? 62 : 52;
      doc
        .save()
        .roundedRect(leftX, ly, leftInfoW, bBoxH, 4)
        .fillAndStroke('#F8FAFC', '#CBD5E1')
        .restore();
      doc
        .font('Helvetica-Bold')
        .fontSize(Math.max(6.5, bodyFontPt - 1))
        .fillColor(accentHex)
        .text(sanitizePdfText(effectiveBankBox.title), leftX + 8, ly + 6, { width: leftInfoW - 16 });
      doc
        .font('Helvetica-Bold')
        .fontSize(bodyFontPt)
        .fillColor('#0F172A')
        .text(sanitizePdfText(effectiveBankBox.bankName), leftX + 8, ly + 17, {
          width: leftInfoW - 16,
        });
      doc
        .font('Courier-Bold')
        .fontSize(bodyFontPt)
        .fillColor('#0F172A')
        .text(
          sanitizePdfText(`${effectiveBankBox.accountNumber} (${effectiveBankBox.accountName})`),
          leftX + 8,
          ly + 28,
          { width: leftInfoW - 16 }
        );
      if (effectiveBankBox.dueDateText) {
        doc
          .font('Helvetica-Bold')
          .fontSize(Math.max(6.5, bodyFontPt - 0.8))
          .fillColor('#B45309')
          .text(
            sanitizePdfText(
              `${labelText(payload.lang, 'Jatuh Tempo Pembayaran', 'Payment Due Date')}: ${effectiveBankBox.dueDateText}`
            ),
            leftX + 8,
            ly + 43,
            { width: leftInfoW - 16 }
          );
      }
      ly += bBoxH + 8;
    }

    if (payload.notesText) {
      doc
        .font('Helvetica-Bold')
        .fontSize(bodyFontPt)
        .fillColor('#334155')
        .text(
          sanitizePdfText(payload.notesTitle || docT(payload.lang, 'default.notesTitle')),
          leftX,
          ly,
          { width: leftInfoW }
        );
      ly = doc.y + 2;
      doc
        .font(resolvePdfFont('Helvetica', typo.notesStyle))
        .fontSize(bodyFontPt)
        .fillColor('#475569')
        .text(sanitizePdfText(payload.notesText), leftX, ly, {
          width: leftInfoW,
          align: typo.notesStyle.align,
          underline: typo.notesStyle.underline,
        });
      ly = doc.y + 6;
    }

    if (effectiveFooterNotes) {
      doc
        .font(resolvePdfFont('Helvetica', typo.footerStyle))
        .fontSize(footerFontPt)
        .fillColor('#64748B')
        .text(sanitizePdfText(effectiveFooterNotes), leftX, ly, {
          width: leftInfoW,
          align: typo.footerStyle.align,
          underline: typo.footerStyle.underline,
        });
      ly = doc.y + 4;
    }

    // Right: Totals Summary Box
    let ry = bottomStartY;
    if (summaryLines.length > 0) {
      const sumX = rightX - summaryW;
      doc
        .save()
        .roundedRect(sumX, ry, summaryW, summaryBoxH, 4)
        .fillAndStroke('#F8FAFC', '#CBD5E1')
        .restore();

      const sumLblW = isNarrowPage ? 72 : 98;
      let sy = ry + 7;
      for (const s of summaryLines) {
        if (s.highlight) {
          doc
            .moveTo(sumX + 8, sy - 2)
            .lineTo(sumX + summaryW - 8, sy - 2)
            .lineWidth(0.75)
            .strokeColor('#CBD5E1')
            .stroke();
        }
        doc
          .font(s.bold ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(s.bold ? Math.max(7.5, bodyFontPt) : Math.max(7, bodyFontPt - 0.5))
          .fillColor(s.highlight ? '#0F172A' : '#334155')
          .text(sanitizePdfText(s.label), sumX + 8, sy + 1, {
            width: sumLblW,
            align: 'left',
          });
        doc
          .font(s.bold ? 'Courier-Bold' : 'Courier')
          .fontSize(s.bold ? Math.max(7.5, bodyFontPt) : Math.max(7, bodyFontPt - 0.2))
          .fillColor(s.highlight ? accentHex : '#0F172A')
          .text(sanitizePdfText(s.value), sumX + sumLblW + 8, sy + 1, {
            width: Math.max(40, summaryW - sumLblW - 16),
            align: 'right',
          });
        sy += 16;
      }
      ry += summaryBoxH;
    }

    // Signatures
    if (activeSignatures.length > 0) {
      const sigY = Math.max(ly, ry) + 20;
      const sigCount = activeSignatures.length;
      const sigColW = contentWidth / sigCount;
      activeSignatures.forEach((sigLabel, i) => {
        const sx = leftX + i * sigColW;
        doc
          .font(resolvePdfFont('Helvetica', typo.signatureStyle))
          .fontSize(Math.max(7, bodyFontPt - 0.5))
          .fillColor('#334155')
          .text(sanitizePdfText(sigLabel), sx + 6, sigY, {
            width: sigColW - 12,
            align: typo.signatureStyle.align || 'center',
            underline: typo.signatureStyle.underline,
          });
        doc
          .moveTo(sx + 16, sigY + sigLineOffset)
          .lineTo(sx + sigColW - 16, sigY + sigLineOffset)
          .lineWidth(0.75)
          .strokeColor('#94A3B8')
          .stroke();
        doc
          .font('Helvetica')
          .fontSize(Math.max(6.2, footerFontPt - 0.5))
          .fillColor('#64748B')
          .text(
            docT(payload.lang, 'lbl.nameAndDate'),
            sx + 6,
            sigY + sigLineOffset + 4,
            {
              width: sigColW - 12,
              align: typo.signatureStyle.align || 'center',
              lineBreak: false,
            }
          );
      });
    }

    // =========================================================================
    // 5. PAGE FOOTER ON PAGES BELONGING TO THIS DOCUMENT
    // =========================================================================
    const range = doc.bufferedPageRange();
    const endPageIdx = range.start + range.count;
    const docPageCount = Math.max(1, endPageIdx - Math.max(range.start, startPageIdx));
    const safeStart = Math.max(range.start, startPageIdx);
    for (let i = safeStart; i < endPageIdx; i++) {
      doc.switchToPage(i);
      const prevBottomMargin = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const footerY = doc.page.height - reservedBottom + 8;
      doc
        .moveTo(leftX, footerY - 6)
        .lineTo(rightX, footerY - 6)
        .lineWidth(0.5)
        .strokeColor('#CBD5E1')
        .stroke();
      doc
        .font('Helvetica')
        .fontSize(Math.max(6.5, footerFontPt))
        .fillColor('#64748B')
        .text(
          sanitizePdfText(`${payload.ownerCompany.legalName} · ${payload.docNumber}`),
          leftX,
          footerY,
          { width: contentWidth - 105, align: 'left', lineBreak: false, height: 14 }
        );
      if (ftrCfg.showPageNumber) {
        const localIdx = i - safeStart + 1;
        const pageLabel = docT(payload.lang, 'lbl.pageOf', {
          page: localIdx,
          total: docPageCount,
        });
        doc.text(pageLabel, rightX - 105, footerY, {
          width: 105,
          align: 'right',
          lineBreak: false,
          height: 14,
        });
      }
      doc.page.margins.bottom = prevBottomMargin;
    }
}

async function renderStandardDocumentPayloads(
  items: Array<{ payload: PdfRenderPayload; logoBuf: Buffer | null }>,
  template?: DocumentPrintTemplateConfig,
  docTitle?: string
): Promise<Buffer> {
  if (items.length === 0) {
    throw new DocumentPdfError('DOCUMENT_NOT_FOUND', 404, 'Tidak ada dokumen untuk dicetak.');
  }
  const PDFDocument = await loadPdfKit();
  return new Promise((resolve, reject) => {
    const first = items[0].payload;
    const paperSize =
      template?.paperSize === 'Letter'
        ? 'LETTER'
        : template?.paperSize === 'A5'
          ? 'A5'
          : 'A4';
    const orientation = template?.orientation === 'landscape' ? 'landscape' : 'portrait';
    const marginTop = Math.round((template?.marginTopMm ?? 14) * MM_TO_PT);
    const marginRight = Math.round((template?.marginRightMm ?? 14) * MM_TO_PT);
    const marginBottom = Math.round((template?.marginBottomMm ?? 18) * MM_TO_PT);
    const marginLeft = Math.round((template?.marginLeftMm ?? 14) * MM_TO_PT);
    const reservedBottom = Math.max(marginBottom, 34);

    const doc = new PDFDocument({
      size: paperSize,
      layout: orientation,
      margins: {
        top: marginTop,
        bottom: 0,
        left: marginLeft,
        right: marginRight,
      },
      bufferPages: true,
      info: {
        Title: sanitizePdfText(docTitle || `${first.title} - ${first.docNumber}`),
        Author: sanitizePdfText(first.ownerCompany.legalName),
        Subject: sanitizePdfText(
          items.length === 1 ? first.docNumber : `${items.length} Purchase Orders`
        ),
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err: Error) => reject(err));

    try {
      items.forEach((item, idx) => {
        if (idx > 0) {
          doc.addPage({
            size: paperSize,
            layout: orientation,
            margins: {
              top: marginTop,
              bottom: 0,
              left: marginLeft,
              right: marginRight,
            },
          });
        }
        drawStandardDocumentOnDoc(doc, item.payload, item.logoBuf, template, {
          marginTop,
          marginRight,
          marginLeft,
          reservedBottom,
        });
      });
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

async function renderStandardDocumentPdf(
  payload: PdfRenderPayload,
  logoBuf: Buffer | null,
  template?: DocumentPrintTemplateConfig
): Promise<Buffer> {
  return renderStandardDocumentPayloads([{ payload, logoBuf }], template);
}

export async function renderPdfByTemplate(
  payload: PdfRenderPayload,
  logoBuf: Buffer | null,
  template: DocumentPrintTemplateConfig
): Promise<Buffer> {
  if (
    template.paperSize === 'Label_100x100' ||
    payload.templateDocType === 'shipping_label'
  ) {
    return renderShippingLabelPdf(payload, logoBuf, template);
  }
  return renderStandardDocumentPdf(payload, logoBuf, template);
}

export async function generateDocumentPdf(
  type: PrintableDocumentType,
  id: number,
  ctx: DocumentPdfRequestContext,
  requestedDocLang?: PreferenceLanguage
): Promise<{
  buffer: Buffer;
  filename: string;
  docNumber: string;
  ownerCompanyCode: string;
  docLang: PreferenceLanguage;
}> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new DocumentPdfError('INVALID_DOCUMENT_ID', 400, 'ID dokumen tidak valid.');
  }

  const docLang = resolveEffectiveDocLang(type, ctx, requestedDocLang);
  const fmtCfg: ActiveFormattingConfig = getDocumentFormattingConfig(docLang);

  let payload: PdfRenderPayload;
  switch (type) {
    case 'invoice':
      payload = await buildInvoicePayload(id, ctx, fmtCfg);
      break;
    case 'customer_do':
      payload = await buildCustomerDoPayload(id, ctx, fmtCfg);
      break;
    case 'sales_order':
      payload = await buildSalesOrderPayload(id, ctx, fmtCfg);
      break;
    case 'purchase_order':
      payload = await buildPurchaseOrderPayload(id, ctx, fmtCfg);
      break;
    case 'internal_do':
      payload = await buildInternalDoPayload(id, ctx, fmtCfg);
      break;
    case 'delivery_instruction':
      payload = await buildDeliveryInstructionPayload(id, ctx, fmtCfg);
      break;
    case 'payment_receipt':
      payload = await buildPaymentReceiptPayload(id, ctx, fmtCfg);
      break;
    case 'shipping_label':
      payload = await buildShippingLabelPayload(id, ctx, fmtCfg);
      break;
    case 'expense_claim':
      payload = await buildExpenseClaimPayload(id, ctx, fmtCfg);
      break;
    case 'expense_report':
      payload = await buildExpenseReportPayload(id, ctx, fmtCfg);
      break;
    case 'repair_order':
      payload = await buildRepairOrderPayload(id, ctx, fmtCfg);
      break;
    default:
      throw new DocumentPdfError(
        'UNSUPPORTED_DOCUMENT_TYPE',
        400,
        `Jenis dokumen "${String(type)}" tidak didukung untuk cetak PDF.`
      );
  }

  const baseTemplate = await getDocumentPrintTemplateForPdf(
    payload.ownerCompany.id,
    ctx.activeCompany.id,
    payload.templateDocType
  );
  const template =
    type === 'expense_claim' || type === 'expense_report'
      ? buildExpenseClaimTemplate(baseTemplate, docLang)
      : baseTemplate;
  const logoBuf = template.headerConfig.showLogo
    ? await fetchCompanyLogoBuffer(payload.ownerCompany.logoUrl)
    : null;
  const buffer = await renderPdfByTemplate(payload, logoBuf, template);

  return {
    buffer,
    filename: payload.filename,
    docNumber: payload.docNumber,
    ownerCompanyCode: payload.ownerCompany.code,
    docLang,
  };
}

export async function generateCombinedExpenseClaimPdf(
  expenseIds: number[],
  mode: 'per_claim' | 'by_journal',
  ctx: DocumentPdfRequestContext,
  requestedDocLang?: PreferenceLanguage
): Promise<{
  buffer: Buffer;
  filename: string;
  count: number;
  ownerCompanyCode: string;
  docLang: PreferenceLanguage;
}> {
  const uniqueIds = Array.from(
    new Set(expenseIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
  ).slice(0, 100);
  if (uniqueIds.length === 0) {
    throw new DocumentPdfError(
      'INVALID_DOCUMENT_ID',
      400,
      'Pilih minimal satu klaim biaya untuk dicetak.'
    );
  }

  const docLang = resolveEffectiveDocLang('expense_claim', ctx, requestedDocLang);
  const fmtCfg: ActiveFormattingConfig = getDocumentFormattingConfig(docLang);

  const loaded = await loadAuthorizedExpenseBundles(uniqueIds, ctx);
  const companyBundle = await loadCompanyContextBundle(ctx.activeCompany.id);

  let payloads: PdfRenderPayload[];
  if (mode === 'by_journal') {
    const groups = new Map<string, LoadedExpensePdfBundle[]>();
    for (const item of loaded) {
      const key = item.row.journalEntryId
        ? `JE-${item.row.journalEntryId}-EMP-${item.row.employeeUserId}`
        : `EXP-${item.row.id}`;
      const existing = groups.get(key) ?? [];
      existing.push(item);
      groups.set(key, existing);
    }
    payloads = Array.from(groups.values()).map((grp) =>
      buildExpenseVoucherPayloadFromBundles(grp, companyBundle, fmtCfg)
    );
  } else {
    payloads = loaded.map((it) =>
      buildExpenseVoucherPayloadFromBundles([it], companyBundle, fmtCfg)
    );
  }

  const baseTemplate = await getDocumentPrintTemplateForPdf(
    companyBundle.company.id,
    ctx.activeCompany.id,
    'payment_receipt'
  );
  const template = buildExpenseClaimTemplate(baseTemplate, docLang);
  const logoBuf = template.headerConfig.showLogo
    ? await fetchCompanyLogoBuffer(companyBundle.company.logoUrl)
    : null;

  const stamp = new Date().toISOString().slice(0, 10);
  const filename =
    payloads.length === 1
      ? payloads[0].filename
      : `Bukti_Klaim_Biaya_${payloads.length}_Dok_${stamp}.pdf`;

  const buffer = await renderStandardDocumentPayloads(
    payloads.map((p) => ({ payload: p, logoBuf })),
    template,
    `Bukti Klaim Biaya (${payloads.length})`
  );

  return {
    buffer,
    filename,
    count: payloads.length,
    ownerCompanyCode: companyBundle.company.code,
    docLang,
  };
}

export async function generateCombinedPurchaseOrderPdf(
  poIds: number[],
  variant: 'purchase_order' | 'rfq',
  ctx: DocumentPdfRequestContext,
  requestedDocLang?: PreferenceLanguage
): Promise<{
  buffer: Buffer;
  filename: string;
  count: number;
  ownerCompanyCode: string;
  docLang: PreferenceLanguage;
}> {
  const uniqueIds = Array.from(
    new Set(poIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
  ).slice(0, 100);
  if (uniqueIds.length === 0) {
    throw new DocumentPdfError(
      'INVALID_DOCUMENT_ID',
      400,
      'Pilih minimal satu Purchase Order untuk dicetak.'
    );
  }

  const docLang = resolveEffectiveDocLang('purchase_order', ctx, requestedDocLang);
  const fmtCfg: ActiveFormattingConfig = getDocumentFormattingConfig(docLang);

  const payloads: PdfRenderPayload[] = [];
  for (const id of uniqueIds) {
    const p = await buildPurchaseOrderPayload(id, ctx, fmtCfg);
    if (variant === 'rfq') {
      p.title = 'REQUEST FOR QUOTATION (RFQ)';
      p.categoryLabel = labelText(
        fmtCfg.language,
        'PERMINTAAN PENAWARAN',
        'REQUEST FOR QUOTATION'
      );
    }
    payloads.push(p);
  }

  const firstOwner = payloads[0].ownerCompany;
  const template = await getDocumentPrintTemplateForPdf(
    firstOwner.id,
    ctx.activeCompany.id,
    'purchase_order'
  );
  const logoCache = new Map<string, Buffer | null>();
  const items: Array<{ payload: PdfRenderPayload; logoBuf: Buffer | null }> = [];
  for (const p of payloads) {
    let logoBuf: Buffer | null = null;
    if (template.headerConfig.showLogo && p.ownerCompany.logoUrl) {
      if (!logoCache.has(p.ownerCompany.logoUrl)) {
        logoCache.set(
          p.ownerCompany.logoUrl,
          await fetchCompanyLogoBuffer(p.ownerCompany.logoUrl)
        );
      }
      logoBuf = logoCache.get(p.ownerCompany.logoUrl) ?? null;
    }
    items.push({ payload: p, logoBuf });
  }

  const label = variant === 'rfq' ? 'Request_for_Quotation' : 'Purchase_Orders';
  const stamp = new Date().toISOString().slice(0, 10);
  const filename =
    payloads.length === 1
      ? `${variant === 'rfq' ? 'RFQ_' : ''}${payloads[0].filename}`
      : `${sanitizeFilename(label)}_${payloads.length}_PO_${stamp}.pdf`;

  const buffer = await renderStandardDocumentPayloads(
    items,
    template,
    `${label.replace(/_/g, ' ')} (${payloads.length})`
  );

  return {
    buffer,
    filename,
    count: payloads.length,
    ownerCompanyCode: firstOwner.code,
    docLang,
  };
}

export async function generateTemplateTestPdf(
  documentType: TemplateDocumentType,
  ctx: DocumentPdfRequestContext,
  draftInput?: Record<string, unknown>,
  requestedDocLang?: PreferenceLanguage
): Promise<{
  buffer: Buffer;
  filename: string;
  ownerCompanyCode: string;
  docLang: PreferenceLanguage;
}> {
  const lang = resolveEffectiveDocLang(documentType, ctx, requestedDocLang);
  const fmtCfg: ActiveFormattingConfig = getDocumentFormattingConfig(lang);

  const bundle = await loadCompanyContextBundle(ctx.activeCompany.id);
  const savedTemplate = await getDocumentPrintTemplateForPdf(
    ctx.activeCompany.id,
    ctx.activeCompany.id,
    documentType
  );

  const mergedTemplate = draftInput
    ? normalizeDocumentPrintTemplate(ctx.activeCompany.id, documentType, {
        ...savedTemplate,
        ...draftInput,
        headerConfig:
          draftInput.headerConfig && typeof draftInput.headerConfig === 'object'
            ? {
                ...savedTemplate.headerConfig,
                ...(draftInput.headerConfig as Record<string, unknown>),
              }
            : savedTemplate.headerConfig,
        footerConfig:
          draftInput.footerConfig && typeof draftInput.footerConfig === 'object'
            ? {
                ...savedTemplate.footerConfig,
                ...(draftInput.footerConfig as Record<string, unknown>),
              }
            : savedTemplate.footerConfig,
        tableConfig:
          draftInput.tableConfig && typeof draftInput.tableConfig === 'object'
            ? draftInput.tableConfig
            : savedTemplate.tableConfig,
        signatureConfig:
          draftInput.signatureConfig && typeof draftInput.signatureConfig === 'object'
            ? draftInput.signatureConfig
            : savedTemplate.signatureConfig,
      })
    : savedTemplate;

  const coCode = bundle.company.code || 'ERP';
  const docNoMap: Record<TemplateDocumentType, string> = {
    invoice: `${coCode}/INV/2026/0042`,
    vendor_bill: `${coCode}/BILL/2026/0019`,
    sales_order: `${coCode}/SO/2026/0088`,
    purchase_order: `${coCode}/PO/2026/0118`,
    customer_do: `SJ/${coCode}/2026/0042`,
    internal_do: `${coCode}/IDO/2026/0031`,
    delivery_instruction: `${coCode}/DI/2026/0027`,
    payment_receipt: `${coCode}/PAY/2026/0015`,
    shipping_label: `LBL/${coCode}/2026/0042`,
  };

  const titlesMap: Record<TemplateDocumentType, { cat: string; title: string; partnerLabel: string }> = {
    invoice: {
      cat: labelText(lang, 'FAKTUR PENJUALAN', 'SALES INVOICE'),
      title: labelText(lang, 'FAKTUR PENJUALAN', 'SALES INVOICE'),
      partnerLabel: labelText(lang, 'DITAGIHKAN KEPADA', 'BILL TO'),
    },
    vendor_bill: {
      cat: labelText(lang, 'TAGIHAN PEMASOK', 'VENDOR BILL'),
      title: labelText(lang, 'VENDOR BILL', 'VENDOR BILL'),
      partnerLabel: labelText(lang, 'PEMASOK / VENDOR', 'VENDOR'),
    },
    sales_order: {
      cat: labelText(lang, 'PENJUALAN PELANGGAN', 'CUSTOMER SALES'),
      title: 'SALES ORDER (SO)',
      partnerLabel: labelText(lang, 'PELANGGAN', 'CUSTOMER'),
    },
    purchase_order: {
      cat: labelText(lang, 'PENGADAAN PEMBELIAN', 'PROCUREMENT'),
      title: 'PURCHASE ORDER (PO)',
      partnerLabel: labelText(lang, 'KEPADA VENDOR', 'VENDOR'),
    },
    customer_do: {
      cat: labelText(lang, 'DOKUMEN PENGIRIMAN RESMI', 'OFFICIAL DELIVERY NOTE'),
      title: labelText(lang, 'SURAT JALAN / DELIVERY', 'CUSTOMER DELIVERY ORDER'),
      partnerLabel: labelText(lang, 'KEPADA PENERIMA', 'DELIVER TO'),
    },
    internal_do: {
      cat: labelText(lang, 'LOGISTIK GUDANG FISIK', 'WAREHOUSE LOGISTICS'),
      title: labelText(lang, 'LAPORAN PENGIRIMAN GUDANG', 'INTERNAL WAREHOUSE DO'),
      partnerLabel: labelText(lang, 'PEMILIK STOK & TUJUAN', 'STOCK OWNER & TARGET'),
    },
    delivery_instruction: {
      cat: labelText(lang, 'INSTRUKSI RILIS BARANG', 'DISPATCH INSTRUCTION'),
      title: 'DELIVERY INSTRUCTION',
      partnerLabel: labelText(lang, 'TUJUAN PENGIRIMAN', 'DESTINATION'),
    },
    payment_receipt: {
      cat: labelText(lang, 'BUKTI PEMBAYARAN RESMI', 'PAYMENT RECEIPT'),
      title: labelText(lang, 'TANDA TERIMA / KWITANSI', 'PAYMENT RECEIPT'),
      partnerLabel: labelText(lang, 'DITERIMA DARI', 'RECEIVED FROM'),
    },
    shipping_label: {
      cat: labelText(lang, 'STIKER PENGIRIMAN', 'SHIPPING LABEL'),
      title: labelText(lang, 'LABEL ALAMAT PENGIRIMAN', 'SHIPPING LABEL'),
      partnerLabel: labelText(lang, 'PENERIMA', 'SHIP TO'),
    },
  };

  const docMeta = titlesMap[documentType];
  const docNumber = docNoMap[documentType];
  const sampleDate = formatDate('2026-12-16', fmtCfg);
  const dueDate = formatDate('2026-12-30', fmtCfg);

  const sampleItems = [
    {
      sku: 'FG-DET-001',
      name: 'Teh Detoxplus Rimpang Pouch',
      batch: 'FG213',
      exp: formatDate('2028-06-30', fmtCfg),
      qty: 100,
      uom: 'Pouch',
      price: 45000,
      disc: '0%',
      tax: '11%',
      sub: 4500000,
      notes: 'Kemasan aman',
    },
    {
      sku: 'FG-ALB-060',
      name: 'Albuminos 60 Kapsul Ekstrak Kutuk',
      batch: 'FG003',
      exp: formatDate('2028-04-15', fmtCfg),
      qty: 50,
      uom: 'Botol',
      price: 120000,
      disc: '5%',
      tax: '11%',
      sub: 5700000,
      notes: 'Segel BPOM utuh',
    },
    {
      sku: 'FG-ZAI-129',
      name: 'Minyak Zaitun Ath Thoyyibah 325ml',
      batch: 'FG129',
      exp: formatDate('2028-08-20', fmtCfg),
      qty: 30,
      uom: 'Botol',
      price: 85000,
      disc: '0%',
      tax: '11%',
      sub: 2550000,
      notes: 'Simpan sejuk',
    },
  ];

  const rows: PdfTableRow[] = sampleItems.map((it, idx) => ({
    kind: 'item',
    cells: {
      no: String(idx + 1),
      sku: it.sku,
      description: it.name,
      batchNumber: it.batch,
      expiredDate: it.exp,
      qty: formatQty(it.qty, fmtCfg),
      uom: it.uom,
      unitPrice: fmtMoney(it.price, lang),
      discount: it.disc,
      tax: it.tax,
      subtotal: fmtMoney(it.sub, lang),
      notes: it.notes,
    },
  }));

  const bank = bundle.activeBanks[0];
  const totalUntaxed = 12750000;
  const totalTax = Math.round(totalUntaxed * 0.11);
  const grandTotal = totalUntaxed + totalTax;

  const payload: PdfRenderPayload = {
    templateDocType: documentType,
    filename: `TEST-${sanitizeFilename(docNumber)}.pdf`,
    docNumber,
    docDateDisplay: sampleDate,
    dueDateDisplay: dueDate,
    ownerCompany: bundle.company,
    accentHex: getAccentHex(bundle.company.companyRole, bundle.settings?.accentColor),
    categoryLabel: docMeta.cat,
    title: docMeta.title,
    statusText: docT(lang, 'lbl.testPreviewBadge'),
    leftCardTitle: docMeta.partnerLabel,
    leftCardLines: [
      { label: labelText(lang, 'Mitra', 'Partner'), value: 'CV Barakah Grosir Herbal', bold: true },
      {
        label: labelText(lang, 'Alamat', 'Address'),
        value: 'Jl. Distribusi Kesehatan No. 45, Jakarta Selatan',
      },
      { label: labelText(lang, 'Telepon', 'Phone'), value: '021-7788-9900' },
    ],
    rightCardTitle: labelText(lang, 'INFORMASI DOKUMEN', 'DOCUMENT DETAILS'),
    rightCardLines: [
      { label: labelText(lang, 'No. Dokumen', 'Document No.'), value: docNumber, mono: true, bold: true },
      { label: labelText(lang, 'Tanggal', 'Date'), value: sampleDate, mono: true },
      { label: 'Ref. PO', value: 'PO-2026-0118', mono: true },
      { label: labelText(lang, 'Entitas Aktif', 'Active Entity'), value: bundle.company.code, mono: true },
    ],
    recipientInfo: {
      name: 'CV Barakah Grosir Herbal',
      phone: '021-7788-9900',
      address: 'Jl. Distribusi Kesehatan No. 45, Kebayoran Baru, Jakarta Selatan',
    },
    expeditionInfo: {
      carrierName: 'JNE Cargo / Armada Sendiri',
      vehiclePlate: 'B 9124 UXY',
      driverName: 'Budi Santoso',
      trackingNumber: 'JNE-0099112233',
    },
    totalKoli: mergedTemplate.footerConfig.defaultTotalKoli > 0 ? mergedTemplate.footerConfig.defaultTotalKoli : 6,
    columns: [
      { key: 'no', label: docT(lang, 'col.no'), ...STANDARD_COLUMN_LAYOUT.no },
      { key: 'sku', label: docT(lang, 'col.sku'), ...STANDARD_COLUMN_LAYOUT.sku },
      { key: 'description', label: docT(lang, 'col.description'), ...STANDARD_COLUMN_LAYOUT.description },
      { key: 'batchNumber', label: docT(lang, 'col.batchNumber'), ...STANDARD_COLUMN_LAYOUT.batchNumber },
      { key: 'expiredDate', label: docT(lang, 'col.expiredDate'), ...STANDARD_COLUMN_LAYOUT.expiredDate },
      { key: 'qty', label: docT(lang, 'col.qty'), ...STANDARD_COLUMN_LAYOUT.qty },
      { key: 'uom', label: docT(lang, 'col.uom'), ...STANDARD_COLUMN_LAYOUT.uom },
      { key: 'unitPrice', label: docT(lang, 'col.unitPrice'), ...STANDARD_COLUMN_LAYOUT.unitPrice },
      { key: 'discount', label: docT(lang, 'col.discount'), ...STANDARD_COLUMN_LAYOUT.discount },
      { key: 'tax', label: docT(lang, 'col.tax'), ...STANDARD_COLUMN_LAYOUT.tax },
      { key: 'subtotal', label: docT(lang, 'col.subtotal'), ...STANDARD_COLUMN_LAYOUT.subtotal },
      { key: 'notes', label: docT(lang, 'col.notes'), ...STANDARD_COLUMN_LAYOUT.notes },
    ],
    rows,
    summaryLines: [
      { label: docT(lang, 'lbl.summaryUntaxed'), value: fmtMoney(totalUntaxed, lang) },
      { label: docT(lang, 'lbl.summaryTax11'), value: fmtMoney(totalTax, lang) },
      { label: docT(lang, 'lbl.summaryTotal'), value: fmtMoney(grandTotal, lang), bold: true, highlight: true },
    ],
    bankBox: bank
      ? {
          title: labelText(lang, 'INFORMASI PEMBAYARAN BANK', 'BANK PAYMENT ACCOUNT'),
          bankName: bank.bankName,
          accountNumber: bank.accountNumber,
          accountName: bank.accountName,
          dueDateText: dueDate,
        }
      : {
          title: labelText(lang, 'INFORMASI PEMBAYARAN BANK', 'BANK PAYMENT ACCOUNT'),
          bankName: 'Bank Mandiri',
          accountNumber: '123-000-8899-001',
          accountName: bundle.company.legalName,
          dueDateText: dueDate,
        },
    notesTitle: labelText(lang, 'Catatan Dokumen', 'Document Notes'),
    notesText: mergedTemplate.footerConfig.customNotes
      ? translateDefaultTemplateText(mergedTemplate.footerConfig.customNotes, lang)
      : docT(lang, 'default.testFooterNote'),
    signatures: mergedTemplate.signatureConfig.columns.map((s) =>
      translateDefaultTemplateText(s.label, lang)
    ),
    lang,
  };

  const logoBuf = mergedTemplate.headerConfig.showLogo
    ? await fetchCompanyLogoBuffer(bundle.company.logoUrl)
    : null;
  const buffer = await renderPdfByTemplate(payload, logoBuf, mergedTemplate);

  return {
    buffer,
    filename: payload.filename,
    ownerCompanyCode: bundle.company.code,
    docLang: lang,
  };
}

