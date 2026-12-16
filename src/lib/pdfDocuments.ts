import type PDFDocumentType from 'pdfkit';
import { and, asc, eq } from 'drizzle-orm';
import { db, runDbTasks } from '../db/index.ts';
import { getDocumentPrintTemplateForPdf } from '../db/documentPrintTemplates.ts';
import {
  DocumentPrintTemplateConfig,
  TemplateDocumentType,
} from './documentPrintTemplates.ts';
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
  internalWarehouseDoLines,
  internalWarehouseDos,
  invoiceLines,
  invoices,
  partners,
  products,
  purchaseOrderLines,
  purchaseOrders,
  salesOrderLines,
  salesOrders,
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
  formatIDR,
  formatQty,
  getStateLabel,
  INVOICE_STATE_LABEL,
  SO_STATE_LABEL,
} from './format.ts';

export const VALID_PRINTABLE_DOCUMENT_TYPES = [
  'sales_order',
  'delivery_instruction',
  'internal_do',
  'customer_do',
  'invoice',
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
  } | null;
  notesTitle?: string;
  notesText?: string | null;
  footerNote?: string | null;
  signatures: string[];
  lang: PreferenceLanguage;
}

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

  // Fallback lines for Vendor Bill from PO if invoice_lines is empty
  let tableRows: PdfTableRow[] = [];
  if (invLineRows.length > 0) {
    tableRows = invLineRows.map((line, idx) => ({
      kind: 'item',
      cells: {
        no: String(idx + 1),
        description: sanitizePdfText(line.description),
        qty: `${formatQty(line.qty, fmtCfg)} ${sanitizePdfText(line.uom || 'Unit')}`,
        unitPrice: formatIDR(line.unitPrice, fmtCfg),
        tax:
          Number(line.taxRate || 0) > 0 || Number(line.taxAmount || 0) > 0
            ? `${formatIDR(line.taxAmount, fmtCfg)} (${Number(line.taxRate || 0)}%)`
            : '-',
        subtotal: formatIDR(line.subtotal, fmtCfg),
      },
    }));
  } else if (isBill && inv.purchaseOrderId) {
    const poLines = await db
      .select()
      .from(purchaseOrderLines)
      .where(eq(purchaseOrderLines.purchaseOrderId, inv.purchaseOrderId))
      .orderBy(asc(purchaseOrderLines.lineOrder), asc(purchaseOrderLines.id));

    if (poLines.length > 0) {
      tableRows = poLines.map((pl, idx) => ({
        kind: 'item',
        cells: {
          no: String(idx + 1),
          description: sanitizePdfText(pl.description),
          qty: `${formatQty(pl.qtyOrdered, fmtCfg)} ${sanitizePdfText(pl.uom || 'Unit')}`,
          unitPrice: formatIDR(pl.unitCost, fmtCfg),
          tax: Number(pl.taxRate || 0) > 0 ? `${Number(pl.taxRate)}%` : '-',
          subtotal: formatIDR(pl.subtotal, fmtCfg),
        },
      }));
    } else if (po) {
      const poProd = po.productId
        ? await db.select().from(products).where(eq(products.id, po.productId)).limit(1).then((r) => r[0])
        : null;
      tableRows = [
        {
          kind: 'item',
          cells: {
            no: '1',
            description: sanitizePdfText(poProd ? `[${poProd.sku}] ${poProd.name}` : inv.description),
            qty: `${formatQty(po.qty, fmtCfg)} ${sanitizePdfText(poProd?.uom || 'Unit')}`,
            unitPrice: formatIDR(po.unitCost, fmtCfg),
            tax: Number(inv.taxAmount || 0) > 0 ? formatIDR(inv.taxAmount, fmtCfg) : '-',
            subtotal: formatIDR(Math.max(0, inv.amount - (inv.taxAmount || 0)), fmtCfg),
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
          description: sanitizePdfText(inv.description),
          qty: '1',
          unitPrice: formatIDR(dpp, fmtCfg),
          tax: Number(inv.taxAmount || 0) > 0 ? formatIDR(inv.taxAmount, fmtCfg) : '-',
          subtotal: formatIDR(dpp, fmtCfg),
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

  // Default Bank Account for Outgoing Invoices
  let bankBox: PdfRenderPayload['bankBox'] = null;
  if (!isBill && bundle.activeBanks.length > 0) {
    const defaultCoaId = bundle.accountingConfig?.bankDefaultAccountId ?? null;
    const preferredBank =
      (defaultCoaId
        ? bundle.activeBanks.find((b) => b.coaAccountId === defaultCoaId)
        : undefined) ?? bundle.activeBanks[0];
    if (preferredBank) {
      bankBox = {
        title: labelText(lang, 'INFORMASI PEMBAYARAN BANK', 'BANK PAYMENT DETAILS'),
        bankName: preferredBank.bankName,
        accountNumber: preferredBank.accountNumber,
        accountName: preferredBank.accountName,
      };
    }
  }

  return {
    templateDocType: isBill ? 'vendor_bill' : 'invoice',
    filename: `${sanitizeFilename(inv.invoiceNumber)}.pdf`,
    docNumber: inv.invoiceNumber,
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
    columns: [
      { key: 'no', label: 'No', width: 26, align: 'center', mono: true },
      {
        key: 'description',
        label: labelText(lang, 'Deskripsi Item / Jasa', 'Item / Service Description'),
        width: 205,
        align: 'left',
      },
      { key: 'qty', label: labelText(lang, 'Qty', 'Qty'), width: 64, align: 'right', mono: true },
      {
        key: 'unitPrice',
        label: labelText(lang, 'Harga Satuan', 'Unit Price'),
        width: 72,
        align: 'right',
        mono: true,
      },
      {
        key: 'tax',
        label: labelText(lang, 'Pajak', 'Tax'),
        width: 68,
        align: 'right',
        mono: true,
      },
      {
        key: 'subtotal',
        label: labelText(lang, 'Subtotal', 'Subtotal'),
        width: 80,
        align: 'right',
        mono: true,
      },
    ],
    rows: tableRows,
    summaryLines: [
      {
        label: labelText(lang, 'Subtotal (DPP)', 'Untaxed Amount'),
        value: formatIDR(untaxedAmount, fmtCfg),
      },
      {
        label: labelText(lang, 'Pajak (PPN)', 'Tax'),
        value: formatIDR(taxAmount, fmtCfg),
      },
      {
        label: labelText(lang, 'Total Tagihan', 'Grand Total'),
        value: formatIDR(totalAmount, fmtCfg),
        bold: true,
        highlight: true,
      },
      ...(amountPaid > 0
        ? [
            {
              label: labelText(lang, 'Sudah Dibayar', 'Amount Paid'),
              value: formatIDR(amountPaid, fmtCfg),
            },
            {
              label: labelText(lang, 'Sisa Tagihan', 'Balance Due'),
              value: formatIDR(residualAmount, fmtCfg),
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

  let totalValue = 0;
  const rows: PdfTableRow[] = lineRows.map((line, idx) => {
    const prod = productMap.get(line.productId);
    const unitPrice = soPriceByProductId.get(line.productId) ?? 0;
    const lineSub = Math.round(Number(line.qtyDelivered || 0) * unitPrice);
    totalValue += lineSub;
    return {
      kind: 'item',
      cells: {
        no: String(idx + 1),
        sku: sanitizePdfText(prod?.sku || '-'),
        product: sanitizePdfText(prod?.name || `Produk #${line.productId}`),
        batch: sanitizePdfText(line.batchNumber || '-'),
        qty: formatQty(line.qtyDelivered, fmtCfg),
        uom: sanitizePdfText(prod?.uom || 'Unit'),
        unitPrice: unitPrice > 0 ? formatIDR(unitPrice, fmtCfg) : '-',
        subtotal: lineSub > 0 ? formatIDR(lineSub, fmtCfg) : '-',
      },
    };
  });

  const totalQty = lineRows.reduce((s, l) => s + Number(l.qtyDelivered || 0), 0);

  return {
    templateDocType: 'customer_do',
    filename: `${sanitizeFilename(cdo.suratJalanNumber)}.pdf`,
    docNumber: cdo.suratJalanNumber,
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
      ...(cdo.carrierName || cdo.driverName || cdo.vehiclePlate
        ? [
            {
              label: labelText(lang, 'Ekspedisi / Armada', 'Carrier / Vehicle'),
              value: [cdo.carrierName, cdo.driverName, cdo.vehiclePlate]
                .filter(Boolean)
                .join(' · '),
            },
          ]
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
    columns: [
      { key: 'no', label: 'No', width: 28, align: 'center', mono: true },
      { key: 'sku', label: 'SKU', width: 78, align: 'left', mono: true },
      {
        key: 'product',
        label: labelText(lang, 'Nama Barang / Produk', 'Product Description'),
        width: 195,
        align: 'left',
      },
      { key: 'batch', label: labelText(lang, 'No. Batch / Lot', 'Batch / Lot'), width: 86, align: 'left', mono: true },
      { key: 'qty', label: labelText(lang, 'Qty Kirim', 'Qty Delivered'), width: 60, align: 'right', mono: true },
      { key: 'uom', label: labelText(lang, 'Satuan', 'UoM'), width: 46, align: 'center' },
      {
        key: 'unitPrice',
        label: labelText(lang, 'Harga Satuan', 'Unit Price'),
        width: 72,
        align: 'right',
        mono: true,
      },
      {
        key: 'subtotal',
        label: labelText(lang, 'Total Harga', 'Subtotal'),
        width: 78,
        align: 'right',
        mono: true,
      },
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
              value: formatIDR(totalValue, fmtCfg),
              bold: true,
            },
          ]
        : []),
    ],
    notesTitle: labelText(lang, 'Catatan Pengiriman', 'Delivery Notes'),
    notesText:
      cdo.notes ||
      labelText(
        lang,
        'Harap periksa kesesuaian jumlah dan nomor batch saat barang diterima.',
        'Please inspect item quantities and batch numbers upon receipt.'
      ),
    signatures: [
      labelText(lang, 'Pengirim (Trading)', 'Shipped By'),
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
        const sub = Number(line.subtotal || 0);
        const rate = Number(line.taxRate || 0);
        const lineTax = Math.round((sub * rate) / 100);
        untaxedTotal += sub;
        taxTotal += lineTax;
        tableRows.push({
          kind: 'item',
          cells: {
            no: String(itemIdx),
            description: sanitizePdfText(line.description),
            qty: `${formatQty(line.qtyOrdered, fmtCfg)} ${sanitizePdfText(line.uom || 'Unit')}`,
            unitPrice: formatIDR(line.unitPrice, fmtCfg),
            tax: rate > 0 ? `${rate}%` : '-',
            subtotal: formatIDR(sub, fmtCfg),
          },
        });
      }
    }
  } else {
    const prod = so.productId
      ? await db.select().from(products).where(eq(products.id, so.productId)).limit(1).then((r) => r[0])
      : null;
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
          description: sanitizePdfText(
            prod ? `${prod.name}${bom ? ` (${bom.code})` : ''}` : `Item Sales Order ${so.orderNumber}`
          ),
          qty: `${formatQty(so.qtyOrdered, fmtCfg)} ${sanitizePdfText(prod?.uom || 'Unit')}`,
          unitPrice: formatIDR(so.unitPrice, fmtCfg),
          tax: '-',
          subtotal: formatIDR(untaxedTotal, fmtCfg),
        },
      },
    ];
  }

  const grandTotal = Number(so.totalAmount || untaxedTotal + taxTotal);
  const effectiveTax = taxTotal > 0 ? taxTotal : Math.max(0, grandTotal - untaxedTotal);
  const stateEntry = getStateLabel(SO_STATE_LABEL, so.state, lang);
  const isDraft = so.state === 'draft';
  const isMaklon = so.soScope === 'shi_maklon_service';

  return {
    templateDocType: 'sales_order',
    filename: `${sanitizeFilename(so.orderNumber)}.pdf`,
    docNumber: so.orderNumber,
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
    columns: [
      { key: 'no', label: 'No', width: 26, align: 'center', mono: true },
      {
        key: 'description',
        label: labelText(lang, 'Produk / Deskripsi', 'Product / Description'),
        width: 215,
        align: 'left',
      },
      { key: 'qty', label: labelText(lang, 'Qty', 'Qty'), width: 66, align: 'right', mono: true },
      {
        key: 'unitPrice',
        label: labelText(lang, 'Harga Satuan', 'Unit Price'),
        width: 76,
        align: 'right',
        mono: true,
      },
      { key: 'tax', label: labelText(lang, 'Pajak', 'Tax'), width: 50, align: 'right', mono: true },
      {
        key: 'subtotal',
        label: labelText(lang, 'Subtotal', 'Subtotal'),
        width: 82,
        align: 'right',
        mono: true,
      },
    ],
    rows: tableRows,
    summaryLines: [
      {
        label: labelText(lang, 'Subtotal (DPP)', 'Untaxed Amount'),
        value: formatIDR(untaxedTotal, fmtCfg),
      },
      {
        label: labelText(lang, 'Pajak (PPN)', 'Taxes'),
        value: formatIDR(effectiveTax, fmtCfg),
      },
      {
        label: labelText(lang, 'Total Order', 'Grand Total'),
        value: formatIDR(grandTotal, fmtCfg),
        bold: true,
        highlight: true,
      },
    ],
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
    return {
      kind: 'item',
      cells: {
        no: String(idx + 1),
        product: sanitizePdfText(
          prod ? `[${prod.sku}] ${prod.name}` : `Produk #${line.productId}`
        ),
        batch: sanitizePdfText(line.batchNumber || '-'),
        expiry: line.expiryDate ? formatDate(line.expiryDate, fmtCfg) : '-',
        location: sanitizePdfText(line.warehouseLocation || 'WH-SHI/FG'),
        planned: `${formatQty(line.qtyPlanned, fmtCfg)} ${sanitizePdfText(prod?.uom || '')}`.trim(),
        actual:
          issued > 0
            ? `${formatQty(issued, fmtCfg)} ${sanitizePdfText(prod?.uom || '')}`.trim()
            : '-',
      },
    };
  });

  const totalPlanned = lineRows.reduce((s, l) => s + Number(l.qtyPlanned || 0), 0);
  const totalActual = lineRows.reduce((s, l) => s + Number(l.qtyIssuedActual || 0), 0);

  return {
    templateDocType: 'internal_do',
    filename: `${sanitizeFilename(intDo.doNumber)}.pdf`,
    docNumber: intDo.doNumber,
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
    columns: [
      { key: 'no', label: 'No', width: 24, align: 'center', mono: true },
      {
        key: 'product',
        label: labelText(lang, 'Produk (SKU & Nama)', 'Product (SKU & Name)'),
        width: 165,
        align: 'left',
      },
      { key: 'batch', label: 'Batch', width: 78, align: 'left', mono: true },
      { key: 'expiry', label: 'Exp. Date', width: 66, align: 'center', mono: true },
      { key: 'location', label: labelText(lang, 'Lokasi', 'Location'), width: 66, align: 'left', mono: true },
      { key: 'planned', label: labelText(lang, 'Rencana', 'Planned'), width: 58, align: 'right', mono: true },
      { key: 'actual', label: labelText(lang, 'Aktual', 'Issued'), width: 58, align: 'right', mono: true },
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
        product: sanitizePdfText(prod?.name || `Produk #${line.productId}`),
        prefBatch: sanitizePdfText(line.preferredBatchNumber || '-'),
        qtyInstructed: `${formatQty(line.qtyInstructed, fmtCfg)} ${sanitizePdfText(prod?.uom || '')}`.trim(),
        qtyFulfilled: `${formatQty(line.qtyFulfilled, fmtCfg)} ${sanitizePdfText(prod?.uom || '')}`.trim(),
      },
    };
  });

  const totalInstructed = lineRows.reduce((s, l) => s + Number(l.qtyInstructed || 0), 0);
  const totalFulfilled = lineRows.reduce((s, l) => s + Number(l.qtyFulfilled || 0), 0);

  return {
    templateDocType: 'delivery_instruction',
    filename: `${sanitizeFilename(di.diNumber)}.pdf`,
    docNumber: di.diNumber,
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
    columns: [
      { key: 'no', label: 'No', width: 26, align: 'center', mono: true },
      { key: 'sku', label: 'SKU', width: 82, align: 'left', mono: true },
      {
        key: 'product',
        label: labelText(lang, 'Nama Produk', 'Product Name'),
        width: 185,
        align: 'left',
      },
      { key: 'prefBatch', label: labelText(lang, 'Pref. Batch', 'Pref. Batch'), width: 82, align: 'left', mono: true },
      {
        key: 'qtyInstructed',
        label: labelText(lang, 'Instruksi', 'Instructed'),
        width: 70,
        align: 'right',
        mono: true,
      },
      {
        key: 'qtyFulfilled',
        label: labelText(lang, 'Terpenuhi', 'Fulfilled'),
        width: 70,
        align: 'right',
        mono: true,
      },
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
          courier,
          courierBold,
        ] = await Promise.all([
          import('pdfkit'),
          import('pdfkit/standard-fonts/Helvetica'),
          import('pdfkit/standard-fonts/HelveticaBold'),
          import('pdfkit/standard-fonts/HelveticaOblique'),
          import('pdfkit/standard-fonts/Courier'),
          import('pdfkit/standard-fonts/CourierBold'),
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
            unwrap(courier),
            unwrap(courierBold)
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

async function renderA4PdfDocument(
  payload: PdfRenderPayload,
  logoBuf: Buffer | null,
  template?: DocumentPrintTemplateConfig
): Promise<Buffer> {
  const PDFDocument = await loadPdfKit();
  return new Promise((resolve, reject) => {
    const paperSize = template?.paperSize === 'Letter' ? 'LETTER' : 'A4';
    const orientation = template?.orientation === 'landscape' ? 'landscape' : 'portrait';
    const marginTop = Math.round((template?.marginTopMm ?? 14) * MM_TO_PT);
    const marginRight = Math.round((template?.marginRightMm ?? 14) * MM_TO_PT);
    const marginBottom = Math.round((template?.marginBottomMm ?? 18) * MM_TO_PT);
    const marginLeft = Math.round((template?.marginLeftMm ?? 14) * MM_TO_PT);

    const doc = new PDFDocument({
      size: paperSize,
      layout: orientation,
      margins: {
        top: marginTop,
        bottom: Math.max(marginBottom, 34),
        left: marginLeft,
        right: marginRight,
      },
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

    const leftX = marginLeft;
    const rightX = doc.page.width - marginRight;
    const contentWidth = rightX - leftX;
    const pageBottomY = doc.page.height - Math.max(marginBottom, 34) - 18;

    const hdrCfg = template?.headerConfig ?? {
      showLogo: true,
      showLegalName: true,
      showAddress: true,
      showPhone: true,
      showEmail: true,
      showNpwp: true,
      showBpom: true,
    };
    const ftrCfg = template?.footerConfig ?? {
      showBankAccount: true,
      customNotes: '',
      showPageNumber: true,
    };

    // Resolve visible & scaled columns from template
    const tplColMap = new Map(
      (template?.tableConfig.columns ?? []).map((c) => [c.key, c])
    );
    const rawVisibleCols = payload.columns
      .filter((col) => {
        const cfg = tplColMap.get(col.key);
        return cfg ? cfg.visible : col.key !== 'unitPrice' && col.key !== 'subtotal' || payload.templateDocType !== 'customer_do';
      })
      .map((col) => {
        const cfg = tplColMap.get(col.key);
        return {
          ...col,
          label: cfg?.label ? cfg.label : col.label,
        };
      });

    const activeColsSrc = rawVisibleCols.length > 0 ? rawVisibleCols : payload.columns.slice(0, 1);
    const rawSumW = activeColsSrc.reduce((sum, c) => sum + c.width, 0) || 1;
    let allocatedW = 0;
    const activeColumns: PdfTableColumn[] = activeColsSrc.map((col, idx) => {
      if (idx === activeColsSrc.length - 1) {
        return { ...col, width: Math.max(24, contentWidth - allocatedW) };
      }
      const scaled = Math.max(22, Math.round((col.width / rawSumW) * contentWidth * 100) / 100);
      allocatedW += scaled;
      return { ...col, width: scaled };
    });

    // =========================================================================
    // 1. HEADER: LOGO + COMPANY IDENTITY + DOCUMENT TITLE & STATUS
    // =========================================================================
    const headerStartY = marginTop;
    const logoSize = 48;
    let infoX = leftX;

    if (hdrCfg.showLogo) {
      if (logoBuf) {
        try {
          doc.image(logoBuf, leftX, headerStartY, {
            fit: [logoSize, logoSize],
            align: 'center',
            valign: 'center',
          });
          infoX = leftX + logoSize + 12;
        } catch {
          infoX = leftX;
        }
      } else {
        doc
          .save()
          .roundedRect(leftX, headerStartY, 42, 42, 4)
          .fillColor(payload.accentHex)
          .fill()
          .fillColor('#FFFFFF')
          .font('Helvetica-Bold')
          .fontSize(12)
          .text(sanitizePdfText(payload.ownerCompany.code || 'ERP').slice(0, 4), leftX, headerStartY + 14, {
            width: 42,
            align: 'center',
          })
          .restore();
        infoX = leftX + 52;
      }
    }

    const titleBoxW = 205;
    const companyInfoW = Math.max(120, rightX - titleBoxW - 12 - infoX);

    let coY = headerStartY;
    if (hdrCfg.showLegalName) {
      const coLegal = sanitizePdfText(
        payload.ownerCompany.legalName || payload.ownerCompany.shortName
      );
      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(12)
        .text(coLegal, infoX, coY, { width: companyInfoW });
      coY = doc.y + 2;
    }

    doc.font('Helvetica').fontSize(8).fillColor('#475569');
    if (hdrCfg.showAddress && payload.ownerCompany.address) {
      doc.text(sanitizePdfText(payload.ownerCompany.address), infoX, coY, {
        width: companyInfoW,
      });
      coY = doc.y + 1.5;
    }

    const contactLine = [
      hdrCfg.showPhone && payload.ownerCompany.phone ? `Tel: ${payload.ownerCompany.phone}` : null,
      hdrCfg.showEmail && payload.ownerCompany.email ? payload.ownerCompany.email : null,
    ]
      .filter(Boolean)
      .join(' | ');
    if (contactLine) {
      doc.text(sanitizePdfText(contactLine), infoX, coY, { width: companyInfoW });
      coY = doc.y + 1.5;
    }

    const regLine = [
      hdrCfg.showNpwp && payload.ownerCompany.npwp ? `NPWP: ${payload.ownerCompany.npwp}` : null,
      hdrCfg.showBpom && payload.ownerCompany.bpomFacilityCode
        ? `BPOM: ${payload.ownerCompany.bpomFacilityCode}`
        : null,
    ]
      .filter(Boolean)
      .join(' | ');
    if (regLine) {
      doc.text(sanitizePdfText(regLine), infoX, coY, { width: companyInfoW });
      coY = doc.y;
    }

    // Right side Title Block
    const titleX = rightX - titleBoxW;
    let titleY = headerStartY;
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor(payload.accentHex)
      .text(sanitizePdfText(payload.categoryLabel).toUpperCase(), titleX, titleY, {
        width: titleBoxW,
        align: 'right',
      });
    titleY = doc.y + 2;

    doc
      .font('Helvetica-Bold')
      .fontSize(13)
      .fillColor('#0F172A')
      .text(sanitizePdfText(payload.title), titleX, titleY, {
        width: titleBoxW,
        align: 'right',
      });
    titleY = doc.y + 3;

    doc
      .font('Courier-Bold')
      .fontSize(10)
      .fillColor('#1E293B')
      .text(sanitizePdfText(payload.docNumber), titleX, titleY, {
        width: titleBoxW,
        align: 'right',
      });
    titleY = doc.y + 4;

    if (payload.statusText) {
      const statusStr = sanitizePdfText(payload.statusText).toUpperCase();
      doc.font('Helvetica-Bold').fontSize(7.5);
      const pillW = Math.min(titleBoxW, Math.max(64, doc.widthOfString(statusStr) + 14));
      const pillX = rightX - pillW;
      doc
        .save()
        .roundedRect(pillX, titleY, pillW, 16, 3)
        .fillAndStroke('#F8FAFC', '#CBD5E1')
        .fillColor('#334155')
        .text(statusStr, pillX, titleY + 4.5, { width: pillW, align: 'center' })
        .restore();
      titleY += 20;
    }

    let y = Math.max(coY, titleY, hdrCfg.showLogo ? headerStartY + logoSize : headerStartY) + 10;
    doc
      .moveTo(leftX, y)
      .lineTo(rightX, y)
      .lineWidth(1.5)
      .strokeColor(payload.accentHex)
      .stroke();
    y += 12;

    // =========================================================================
    // 2. METADATA 2-COLUMN CARDS (PARTNER & DOCUMENT REFERENCES)
    // =========================================================================
    const gap = 14;
    const colW = (contentWidth - gap) / 2;
    const leftCardX = leftX;
    const rightCardX = leftX + colW + gap;

    const measureCardHeight = (lines: PdfMetaLine[], width: number): number => {
      let h = 24;
      for (const ln of lines) {
        doc.font(ln.mono ? 'Courier' : ln.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5);
        const valH = doc.heightOfString(sanitizePdfText(ln.value || '-'), {
          width: width - 92,
        });
        doc.font('Helvetica').fontSize(8);
        const lblH = doc.heightOfString(sanitizePdfText(ln.label), { width: 74 });
        h += Math.max(valH, lblH) + 3.5;
      }
      return Math.max(h + 6, 56);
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
        .fontSize(7.5)
        .fillColor(payload.accentHex)
        .text(sanitizePdfText(cardTitle), x + 9, topY + 7, { width: width - 18 });

      let cy = topY + 20;
      for (const ln of lines) {
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor('#64748B')
          .text(sanitizePdfText(ln.label), x + 9, cy, { width: 74 });

        doc
          .font(ln.mono ? 'Courier-Bold' : ln.bold ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(8.5)
          .fillColor('#0F172A')
          .text(sanitizePdfText(ln.value || '-'), x + 85, cy, { width: width - 94 });

        const usedH = Math.max(
          doc.heightOfString(sanitizePdfText(ln.value || '-'), { width: width - 94 }),
          10
        );
        cy += usedH + 3.5;
      }
    };

    drawCard(leftCardX, y, colW, cardH, payload.leftCardTitle, payload.leftCardLines);
    drawCard(rightCardX, y, colW, cardH, payload.rightCardTitle, payload.rightCardLines);
    y += cardH + 14;

    // =========================================================================
    // 3. ITEMS TABLE WITH AUTO-PAGINATION
    // =========================================================================
    const drawTableHeader = (startY: number): number => {
      const hdrH = 22;
      doc
        .save()
        .rect(leftX, startY, contentWidth, hdrH)
        .fillAndStroke('#F1F5F9', '#CBD5E1')
        .restore();

      let cx = leftX;
      doc.font('Helvetica-Bold').fontSize(8).fillColor('#334155');
      for (const col of activeColumns) {
        doc.text(sanitizePdfText(col.label), cx + 4, startY + 6.5, {
          width: Math.max(8, col.width - 8),
          align: col.align || 'left',
          lineBreak: false,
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
          .fontSize(8);
        const textH = doc.heightOfString(text, { width: contentWidth - 14 });
        const rowH = Math.max(18, textH + 8);
        if (y + rowH > pageBottomY) {
          doc.addPage();
          y = drawTableHeader(marginTop);
        }
        doc
          .save()
          .rect(leftX, y, contentWidth, rowH)
          .fillAndStroke(row.kind === 'section' ? '#F8FAFC' : '#FFFFFF', '#E2E8F0')
          .restore();
        doc
          .font(row.kind === 'section' ? 'Helvetica-Bold' : 'Helvetica-Oblique')
          .fontSize(8)
          .fillColor(row.kind === 'section' ? '#0F172A' : '#475569')
          .text(text, leftX + 7, y + 4.5, { width: contentWidth - 14 });
        y += rowH;
        return;
      }

      let maxCellH = 12;
      for (const col of activeColumns) {
        const val = sanitizePdfText(row.cells[col.key] ?? '');
        doc.font(col.mono ? 'Courier' : 'Helvetica').fontSize(8);
        const h = doc.heightOfString(val, { width: Math.max(8, col.width - 8) });
        if (h > maxCellH) maxCellH = h;
      }
      const rowH = maxCellH + 10;

      if (y + rowH > pageBottomY) {
        doc.addPage();
        y = drawTableHeader(marginTop);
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
          .fontSize(8)
          .fillColor('#0F172A')
          .text(val, cx + 4, y + 5, {
            width: Math.max(8, col.width - 8),
            align: col.align || 'left',
          });
        cx += col.width;
      }
      y += rowH;
    });

    y += 12;

    // =========================================================================
    // 4. BOTTOM SUMMARY + BANK BOX + NOTES + SIGNATURES
    // =========================================================================
    const subtotalVisible = tplColMap.get('subtotal')?.visible ?? (payload.templateDocType !== 'customer_do');
    const summaryLines =
      payload.templateDocType === 'customer_do'
        ? (payload.summaryLines || []).filter((_, i) => i < 2 || subtotalVisible)
        : subtotalVisible
          ? payload.summaryLines || []
          : [];

    const effectiveBankBox = ftrCfg.showBankAccount ? payload.bankBox : null;
    const effectiveFooterNotes = [
      ftrCfg.customNotes?.trim() ? ftrCfg.customNotes.trim() : null,
      payload.footerNote?.trim() ? payload.footerNote.trim() : null,
    ]
      .filter(Boolean)
      .join('\n');

    const activeSignatures = template?.signatureConfig.columns
      ? template.signatureConfig.columns.filter((s) => s.visible).map((s) => s.label)
      : payload.signatures;

    const summaryW = summaryLines.length > 0 ? 215 : 0;
    const leftInfoW = summaryW > 0 ? contentWidth - summaryW - 18 : contentWidth;
    const summaryBoxH = summaryLines.length > 0 ? summaryLines.length * 17 + 14 : 0;

    let leftBlockH = 0;
    if (effectiveBankBox) leftBlockH += 60;
    if (payload.notesText) {
      doc.font('Helvetica').fontSize(8);
      leftBlockH += 16 + doc.heightOfString(sanitizePdfText(payload.notesText), { width: leftInfoW - 12 }) + 8;
    }
    if (effectiveFooterNotes) {
      doc.font('Helvetica-Oblique').fontSize(7.5);
      leftBlockH += doc.heightOfString(sanitizePdfText(effectiveFooterNotes), { width: leftInfoW }) + 6;
    }

    const sigBlockH = activeSignatures.length > 0 ? 78 : 0;
    const neededBottomH = Math.max(summaryBoxH, leftBlockH) + sigBlockH + 20;

    if (y + neededBottomH > pageBottomY) {
      doc.addPage();
      y = marginTop + 4;
    }

    const bottomStartY = y;

    // Left: Bank Box + Notes + Footer Note
    let ly = bottomStartY;
    if (effectiveBankBox) {
      doc
        .save()
        .roundedRect(leftX, ly, leftInfoW, 54, 4)
        .fillAndStroke('#F8FAFC', '#CBD5E1')
        .restore();
      doc
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .fillColor(payload.accentHex)
        .text(sanitizePdfText(effectiveBankBox.title), leftX + 8, ly + 6, { width: leftInfoW - 16 });
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor('#0F172A')
        .text(sanitizePdfText(effectiveBankBox.bankName), leftX + 8, ly + 18, { width: leftInfoW - 16 });
      doc
        .font('Courier-Bold')
        .fontSize(9)
        .fillColor('#0F172A')
        .text(
          sanitizePdfText(`${effectiveBankBox.accountNumber} (${effectiveBankBox.accountName})`),
          leftX + 8,
          ly + 30,
          { width: leftInfoW - 16 }
        );
      ly += 62;
    }

    if (payload.notesText) {
      doc
        .font('Helvetica-Bold')
        .fontSize(8)
        .fillColor('#334155')
        .text(sanitizePdfText(payload.notesTitle || 'Catatan'), leftX, ly, { width: leftInfoW });
      ly = doc.y + 2;
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#475569')
        .text(sanitizePdfText(payload.notesText), leftX, ly, { width: leftInfoW });
      ly = doc.y + 6;
    }

    if (effectiveFooterNotes) {
      doc
        .font('Helvetica-Oblique')
        .fontSize(7.5)
        .fillColor('#64748B')
        .text(sanitizePdfText(effectiveFooterNotes), leftX, ly, { width: leftInfoW });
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

      let sy = ry + 8;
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
          .fontSize(s.bold ? 9 : 8)
          .fillColor(s.highlight ? '#0F172A' : '#334155')
          .text(sanitizePdfText(s.label), sumX + 10, sy + 1, {
            width: 100,
            align: 'left',
          });
        doc
          .font(s.bold ? 'Courier-Bold' : 'Courier')
          .fontSize(s.bold ? 9 : 8.5)
          .fillColor(s.highlight ? payload.accentHex : '#0F172A')
          .text(sanitizePdfText(s.value), sumX + 112, sy + 1, {
            width: summaryW - 122,
            align: 'right',
          });
        sy += 17;
      }
      ry += summaryBoxH;
    }

    // Signatures
    if (activeSignatures.length > 0) {
      const sigY = Math.max(ly, ry) + 22;
      const sigCount = activeSignatures.length;
      const sigColW = contentWidth / sigCount;
      activeSignatures.forEach((sigLabel, i) => {
        const sx = leftX + i * sigColW;
        doc
          .font('Helvetica-Bold')
          .fontSize(8)
          .fillColor('#334155')
          .text(sanitizePdfText(sigLabel), sx + 6, sigY, {
            width: sigColW - 12,
            align: 'center',
          });
        doc
          .moveTo(sx + 20, sigY + 46)
          .lineTo(sx + sigColW - 20, sigY + 46)
          .lineWidth(0.75)
          .strokeColor('#94A3B8')
          .stroke();
        doc
          .font('Helvetica')
          .fontSize(7)
          .fillColor('#64748B')
          .text(
            labelText(payload.lang, '( Nama & Tanggal )', '( Name & Date )'),
            sx + 6,
            sigY + 50,
            { width: sigColW - 12, align: 'center' }
          );
      });
    }

    // =========================================================================
    // 5. PAGE FOOTER ON EVERY BUFFERED PAGE
    // =========================================================================
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const footerY = doc.page.height - Math.max(marginBottom, 34) + 2;
      doc
        .moveTo(leftX, footerY - 6)
        .lineTo(rightX, footerY - 6)
        .lineWidth(0.5)
        .strokeColor('#CBD5E1')
        .stroke();
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#64748B')
        .text(
          sanitizePdfText(`${payload.ownerCompany.legalName} · ${payload.docNumber}`),
          leftX,
          footerY,
          { width: contentWidth - 110, align: 'left', lineBreak: false }
        );
      if (ftrCfg.showPageNumber) {
        const pageLabel =
          payload.lang === 'en'
            ? `Page ${i + 1} of ${range.count}`
            : `Halaman ${i + 1} dari ${range.count}`;
        doc.text(pageLabel, rightX - 110, footerY, {
          width: 110,
          align: 'right',
          lineBreak: false,
        });
      }
    }

    doc.end();
  });
}

export async function generateDocumentPdf(
  type: PrintableDocumentType,
  id: number,
  ctx: DocumentPdfRequestContext
): Promise<{
  buffer: Buffer;
  filename: string;
  docNumber: string;
  ownerCompanyCode: string;
}> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new DocumentPdfError('INVALID_DOCUMENT_ID', 400, 'ID dokumen tidak valid.');
  }

  const fmtCfg: ActiveFormattingConfig = {
    language: ctx.preferences.language === 'en' ? 'en' : 'id',
    numberFormat:
      ctx.preferences.numberFormat === 'en-US' || ctx.preferences.numberFormat === 'space'
        ? ctx.preferences.numberFormat
        : 'id-ID',
    dateFormat:
      ctx.preferences.dateFormat === 'YYYY-MM-DD' ||
      ctx.preferences.dateFormat === 'DD MMM YYYY'
        ? ctx.preferences.dateFormat
        : 'DD/MM/YYYY',
  };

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
    case 'internal_do':
      payload = await buildInternalDoPayload(id, ctx, fmtCfg);
      break;
    case 'delivery_instruction':
      payload = await buildDeliveryInstructionPayload(id, ctx, fmtCfg);
      break;
    default:
      throw new DocumentPdfError(
        'UNSUPPORTED_DOCUMENT_TYPE',
        400,
        `Jenis dokumen "${String(type)}" tidak didukung untuk cetak PDF.`
      );
  }

  const template = await getDocumentPrintTemplateForPdf(
    payload.ownerCompany.id,
    ctx.activeCompany.id,
    payload.templateDocType
  );
  const logoBuf = template.headerConfig.showLogo
    ? await fetchCompanyLogoBuffer(payload.ownerCompany.logoUrl)
    : null;
  const buffer = await renderA4PdfDocument(payload, logoBuf, template);

  return {
    buffer,
    filename: payload.filename,
    docNumber: payload.docNumber,
    ownerCompanyCode: payload.ownerCompany.code,
  };
}
