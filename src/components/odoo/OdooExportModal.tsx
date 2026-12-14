import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  CloudUpload,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ErpWorkspace, SalesOrder } from '../../types/erp';
import { SO_STATE_LABEL } from '../../lib/format';

export interface ExportFieldNode {
  id: string;
  label: string;
  updatable?: boolean;
  children?: ExportFieldNode[];
}

interface ExportColumnItem {
  id: string;
  label: string;
}

interface SavedExportTemplate {
  id: string;
  name: string;
  columns: ExportColumnItem[];
}

interface OdooExportModalProps {
  isOpen: boolean;
  orders: SalesOrder[];
  data: ErpWorkspace;
  accentColor: string;
  activityNotes: Record<number, string>;
  onClose: () => void;
  onExported?: (msg: string) => void;
}

const STORAGE_EXPORT_TEMPLATES_KEY = 'shi_sales_export_templates_v1';

export const ODOO_SALES_EXPORT_FIELDS: ExportFieldNode[] = [
  {
    id: 'accrual_entries',
    label: 'Accrual Entries',
    updatable: false,
    children: [
      { id: 'accrual_entries/date', label: 'Tanggal Accrual', updatable: false },
      { id: 'accrual_entries/amount', label: 'Nominal Accrual', updatable: false },
    ],
  },
  { id: 'accrual_move_count', label: 'Accrual Move Count', updatable: false },
  { id: 'is_follower', label: 'Adalah Follower', updatable: false },
  {
    id: 'activity_ids',
    label: 'Aktivitas',
    updatable: true,
    children: [
      { id: 'activity_ids/summary', label: 'Ringkasan Aktivitas', updatable: true },
      { id: 'activity_ids/deadline', label: 'Batas Waktu', updatable: true },
      { id: 'activity_ids/user', label: 'Ditugaskan ke', updatable: true },
    ],
  },
  {
    id: 'analytic_account_id',
    label: 'Akun Analitik',
    updatable: true,
    children: [
      { id: 'analytic_account_id/code', label: 'Kode Analitik', updatable: true },
      { id: 'analytic_account_id/name', label: 'Nama Akun Analitik', updatable: true },
    ],
  },
  {
    id: 'project_id',
    label: 'Akun Project',
    updatable: true,
    children: [
      { id: 'project_id/name', label: 'Nama Project Maklon', updatable: true },
    ],
  },
  {
    id: 'partner_invoice_id',
    label: 'Alamat Faktur',
    updatable: true,
    children: [
      { id: 'partner_invoice_id/name', label: 'Nama Penerima Faktur', updatable: true },
      { id: 'partner_invoice_id/city', label: 'Kota Faktur', updatable: true },
      { id: 'partner_invoice_id/email', label: 'Email Faktur', updatable: true },
    ],
  },
  {
    id: 'partner_shipping_id',
    label: 'Alamat Tujuan',
    updatable: true,
    children: [
      { id: 'partner_shipping_id/name', label: 'Nama Penerima', updatable: true },
      { id: 'partner_shipping_id/city', label: 'Kota Tujuan', updatable: true },
      { id: 'partner_shipping_id/phone', label: 'Telepon Tujuan', updatable: true },
    ],
  },
  { id: 'is_expired', label: 'Apakah Kedaluwarsa', updatable: false },
  { id: 'available_pdf_quote_builder', label: 'Apakah PDF Quote Builder Tersedia', updatable: false },
  { id: 'activity_date_deadline', label: 'Batas Waktu Aktivitas Berikutnya', updatable: false },
  { id: 'closed_task_count', label: 'Closed Task Count', updatable: false },
  { id: 'completed_task_percentage', label: 'Completed Task Percentage', updatable: false },
  {
    id: 'pricelist_id',
    label: 'Daftar Harga',
    updatable: true,
    children: [
      { id: 'pricelist_id/name', label: 'Nama Daftar Harga', updatable: true },
      { id: 'pricelist_id/currency', label: 'Mata Uang', updatable: false },
    ],
  },
  { id: 'json_popover', label: 'Data JSON untuk widget popover', updatable: false },
  { id: 'my_activity_date_deadline', label: 'Deadline Kegiatan Saya', updatable: false },
  { id: 'default_sales_price_include', label: 'Default Sales Price Include', updatable: false },
  { id: 'activity_exception_decoration', label: 'Dekorasi Pengecualian Aktivitas', updatable: false },
  {
    id: 'order_line',
    label: 'Detail Order',
    updatable: true,
    children: [
      { id: 'order_line/product', label: 'Produk', updatable: true },
      { id: 'order_line/sku', label: 'Referensi Internal (SKU)', updatable: false },
      { id: 'order_line/qty', label: 'Kuantitas Order', updatable: true },
      { id: 'order_line/uom', label: 'Satuan (UoM)', updatable: false },
      { id: 'order_line/price_unit', label: 'Harga Satuan', updatable: true },
      { id: 'order_line/bom', label: 'Formula BoM', updatable: true },
      { id: 'order_line/subtotal', label: 'Subtotal', updatable: false },
    ],
  },
  {
    id: 'create_uid',
    label: 'Dibuat oleh',
    updatable: false,
    children: [
      { id: 'create_uid/name', label: 'Nama Pembuat', updatable: false },
      { id: 'create_uid/email', label: 'Email Pembuat', updatable: false },
    ],
  },
  { id: 'locked', label: 'Dikunci', updatable: true },
  { id: 'display_project', label: 'Display project', updatable: false },
  { id: 'signed_by', label: 'Ditandatangani oleh', updatable: true },
  { id: 'signed_on', label: 'Ditandatangani Pada', updatable: true },
  {
    id: 'available_quotation_docs',
    label: 'Dokumen Penawaran yang Tersedia',
    updatable: false,
    children: [
      { id: 'available_quotation_docs/name', label: 'Nama Dokumen', updatable: false },
    ],
  },
  { id: 'origin', label: 'Dokumen Sumber', updatable: true },
  {
    id: 'invoice_ids',
    label: 'Faktur',
    updatable: false,
    children: [
      { id: 'invoice_ids/number', label: 'Nomor Faktur', updatable: false },
      { id: 'invoice_ids/amount', label: 'Total Tagihan', updatable: false },
      { id: 'invoice_ids/state', label: 'Status Pembayaran', updatable: false },
    ],
  },
  { id: 'tax_totals_extra', label: 'Field Total Tambahan', updatable: false },
  { id: 'terms_type', label: 'Format Syarat & Ketentuan', updatable: true },
  {
    id: 'warehouse_id',
    label: 'Gudang',
    updatable: true,
    children: [
      { id: 'warehouse_id/name', label: 'Nama Gudang', updatable: true },
      { id: 'warehouse_id/location', label: 'Lokasi Gudang', updatable: false },
    ],
  },
  {
    id: 'header_footer',
    label: 'Header/Footer',
    updatable: true,
    children: [
      { id: 'header_footer/note', label: 'Catatan Bawah', updatable: true },
    ],
  },
  { id: 'attachment_count', label: 'Hitungan Lampiran', updatable: false },
  { id: 'id', label: 'ID', updatable: false },
  { id: 'external_id', label: 'ID Eksternal', updatable: false },
  { id: 'icon', label: 'Ikon', updatable: false },
  { id: 'activity_type_icon', label: 'Ikon Jenis Aktivitas', updatable: false },
  {
    id: 'incoterm',
    label: 'Incoterm',
    updatable: true,
    children: [
      { id: 'incoterm/code', label: 'Kode Incoterm', updatable: true },
      { id: 'incoterm/name', label: 'Nama Incoterm', updatable: true },
    ],
  },
  { id: 'is_product_milestone', label: 'Is Product Milestone', updatable: false },
  { id: 'commitment_date', label: 'Janji Pengiriman', updatable: true },
  { id: 'action_count', label: 'Jumlah Action', updatable: false },
  { id: 'invoice_count', label: 'Jumlah Faktur', updatable: false },
  { id: 'error_count', label: 'Jumlah Kesalahan', updatable: false },
  { id: 'amount_untaxed', label: 'Jumlah Sebelum Pajak', updatable: false },
  { id: 'amount_tax', label: 'Pajak', updatable: false },
  {
    id: 'partner_id',
    label: 'Pelanggan',
    updatable: true,
    children: [
      { id: 'partner_id/name', label: 'Nama Pelanggan', updatable: true },
      { id: 'partner_id/email', label: 'Email Pelanggan', updatable: true },
      { id: 'partner_id/phone', label: 'Telepon Pelanggan', updatable: true },
      { id: 'partner_id/city', label: 'Kota', updatable: true },
      { id: 'partner_id/bpom', label: 'Prefix BPOM', updatable: true },
    ],
  },
  {
    id: 'user_id',
    label: 'Penjual',
    updatable: true,
    children: [
      { id: 'user_id/name', label: 'Nama Salesperson', updatable: true },
      { id: 'user_id/email', label: 'Email Salesperson', updatable: false },
    ],
  },
  { id: 'name', label: 'Referensi Order', updatable: true },
  { id: 'client_order_ref', label: 'Referensi Pelanggan', updatable: true },
  { id: 'state', label: 'Status', updatable: false },
  { id: 'invoice_status', label: 'Status Faktur', updatable: false },
  {
    id: 'payment_term_id',
    label: 'Syarat Pembayaran',
    updatable: true,
    children: [
      { id: 'payment_term_id/dp', label: 'Persentase DP (%)', updatable: true },
      { id: 'payment_term_id/dp_paid', label: 'Status DP Lunas', updatable: true },
    ],
  },
  { id: 'date_order', label: 'Tanggal Order', updatable: true },
  { id: 'team_id', label: 'Tim Penjualan', updatable: true },
  { id: 'amount_total', label: 'Total', updatable: false },
  { id: 'note', label: 'Catatan Order', updatable: true },
];

const DEFAULT_EXPORT_COLUMNS: ExportColumnItem[] = [
  { id: 'name', label: 'Referensi Order' },
  { id: 'date_order', label: 'Tanggal Order' },
  { id: 'commitment_date', label: 'Janji Pengiriman' },
  { id: 'partner_id', label: 'Pelanggan' },
  { id: 'amount_total', label: 'Total' },
  { id: 'state', label: 'Status' },
  { id: 'invoice_status', label: 'Status Faktur' },
  { id: 'activity_ids', label: 'Aktivitas' },
];

const BUILTIN_TEMPLATES: SavedExportTemplate[] = [
  {
    id: 'tpl-default',
    name: 'Standar Penawaran & Order (Default)',
    columns: DEFAULT_EXPORT_COLUMNS,
  },
  {
    id: 'tpl-maklon-detail',
    name: 'Detail Maklon & Formula BoM',
    columns: [
      { id: 'name', label: 'Referensi Order' },
      { id: 'partner_id/name', label: 'Nama Pelanggan' },
      { id: 'partner_id/bpom', label: 'Prefix BPOM' },
      { id: 'order_line/product', label: 'Produk' },
      { id: 'order_line/bom', label: 'Formula BoM' },
      { id: 'order_line/qty', label: 'Kuantitas Order' },
      { id: 'order_line/price_unit', label: 'Harga Satuan' },
      { id: 'amount_total', label: 'Total' },
      { id: 'state', label: 'Status' },
    ],
  },
  {
    id: 'tpl-invoice-audit',
    name: 'Audit Penagihan & DP',
    columns: [
      { id: 'name', label: 'Referensi Order' },
      { id: 'partner_id', label: 'Pelanggan' },
      { id: 'date_order', label: 'Tanggal Order' },
      { id: 'payment_term_id/dp', label: 'Persentase DP (%)' },
      { id: 'payment_term_id/dp_paid', label: 'Status DP Lunas' },
      { id: 'invoice_count', label: 'Jumlah Faktur' },
      { id: 'invoice_ids/number', label: 'Nomor Faktur' },
      { id: 'invoice_status', label: 'Status Faktur' },
      { id: 'amount_total', label: 'Total' },
    ],
  },
];

function xmlEscape(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(colIdxZeroBased: number): string {
  let n = colIdxZeroBased + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipStore(files: Array<{ name: string; content: string }>): Blob {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralChunks.reduce((s, c) => s + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localChunks, ...centralChunks, eocd] as BlobPart[], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function buildXlsxBlob(headers: string[], rows: string[][]): Blob {
  const allRows = [headers, ...rows];
  const sheetRowsXml = allRows
    .map((row, rIdx) => {
      const cells = row
        .map((cellVal, cIdx) => {
          const ref = `${colLetter(cIdx)}${rIdx + 1}`;
          const styleAttr = rIdx === 0 ? ' s="1"' : '';
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${xmlEscape(cellVal)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rIdx + 1}">${cells}</row>`;
    })
    .join('');

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Sales Orders" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="2">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
  </cellXfs>
</styleSheet>`;

  const sheet1 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${sheetRowsXml}</sheetData>
</worksheet>`;

  return buildZipStore([
    { name: '[Content_Types].xml', content: contentTypes },
    { name: '_rels/.rels', content: rootRels },
    { name: 'xl/workbook.xml', content: workbook },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRels },
    { name: 'xl/styles.xml', content: styles },
    { name: 'xl/worksheets/sheet1.xml', content: sheet1 },
  ]);
}

export function OdooExportModal({
  isOpen,
  orders,
  data,
  accentColor,
  activityNotes,
  onClose,
  onExported,
}: OdooExportModalProps) {
  const [updatableOnly, setUpdatableOnly] = useState(true);
  const [fieldSearch, setFieldSearch] = useState('');
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});
  const [exportCols, setExportCols] = useState<ExportColumnItem[]>(DEFAULT_EXPORT_COLUMNS);
  const [format, setFormat] = useState<'xlsx' | 'csv'>('xlsx');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [showSaveTpl, setShowSaveTpl] = useState(false);
  const [newTplName, setNewTplName] = useState('');
  const [customTemplates, setCustomTemplates] = useState<SavedExportTemplate[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_EXPORT_TEMPLATES_KEY);
      return raw ? (JSON.parse(raw) as SavedExportTemplate[]) : [];
    } catch {
      return [];
    }
  });

  const partnerMap = useMemo(
    () => new Map(data.partners.map((p) => [p.id, p])),
    [data.partners]
  );
  const productMap = useMemo(
    () => new Map(data.products.map((p) => [p.id, p])),
    [data.products]
  );
  const bomMap = useMemo(() => new Map(data.boms.map((b) => [b.id, b])), [data.boms]);

  const filteredTree = useMemo(() => {
    const q = fieldSearch.trim().toLowerCase();
    return ODOO_SALES_EXPORT_FIELDS.map((node) => {
      const filteredChildren = node.children?.filter((ch) => {
        if (updatableOnly && !ch.updatable) return false;
        if (!q) return true;
        return ch.label.toLowerCase().includes(q) || node.label.toLowerCase().includes(q);
      });
      const selfOk =
        (!updatableOnly || Boolean(node.updatable) || (filteredChildren?.length ?? 0) > 0) &&
        (!q || node.label.toLowerCase().includes(q) || (filteredChildren?.length ?? 0) > 0);
      if (!selfOk) return null;
      return {
        ...node,
        children: filteredChildren,
      };
    }).filter((n): n is NonNullable<typeof n> => n !== null);
  }, [fieldSearch, updatableOnly]);

  if (!isOpen) return null;

  const allTemplates = [...BUILTIN_TEMPLATES, ...customTemplates];

  const addExportCol = (node: ExportFieldNode) => {
    setExportCols((prev) => {
      if (prev.some((c) => c.id === node.id)) return prev;
      return [...prev, { id: node.id, label: node.label }];
    });
  };

  const removeExportCol = (id: string) => {
    setExportCols((prev) => prev.filter((c) => c.id !== id));
  };

  const moveColUp = (idx: number) => {
    if (idx <= 0) return;
    setExportCols((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(idx - 1, 0, item);
      return copy;
    });
  };

  const handleSaveTemplate = () => {
    const clean = newTplName.trim();
    if (!clean || exportCols.length === 0) return;
    const tpl: SavedExportTemplate = {
      id: `custom-${Date.now()}`,
      name: clean,
      columns: [...exportCols],
    };
    const next = [...customTemplates, tpl];
    setCustomTemplates(next);
    try {
      localStorage.setItem(STORAGE_EXPORT_TEMPLATES_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    setSelectedTemplateId(tpl.id);
    setNewTplName('');
    setShowSaveTpl(false);
  };

  const resolveFieldValue = (so: SalesOrder, fieldId: string): string => {
    const client = partnerMap.get(so.clientId);
    const prod = so.productId ? productMap.get(so.productId) : undefined;
    const bom = so.bomId ? bomMap.get(so.bomId) : undefined;
    const invs = data.invoices.filter(
      (i) => i.salesOrderId === so.id && i.moveType === 'out_invoice'
    );
    const salesperson = data.user.displayName || data.user.email.split('@')[0];

    switch (fieldId) {
      case 'id':
        return String(so.id);
      case 'external_id':
        return `shi.sale_order_${so.id}`;
      case 'name':
        return so.orderNumber;
      case 'date_order':
        return so.orderDate;
      case 'commitment_date':
        return so.commitmentDate || '';
      case 'partner_id':
      case 'partner_id/name':
      case 'partner_invoice_id':
      case 'partner_invoice_id/name':
      case 'partner_shipping_id':
      case 'partner_shipping_id/name':
        return client?.name || '-';
      case 'partner_id/email':
      case 'partner_invoice_id/email':
        return client?.email || '';
      case 'partner_id/phone':
      case 'partner_shipping_id/phone':
        return client?.phone || '';
      case 'partner_id/city':
      case 'partner_invoice_id/city':
      case 'partner_shipping_id/city':
        return client?.city || '';
      case 'partner_id/bpom':
        return client?.bpomRegPrefix || '';
      case 'amount_total':
      case 'amount_untaxed':
        return String(so.totalAmount);
      case 'amount_tax':
        return '0';
      case 'state':
        return SO_STATE_LABEL[so.state]?.label || so.state;
      case 'invoice_status': {
        if (invs.length === 0) return 'Belum Selesai';
        const allPaid = invs.every((i) => i.state === 'paid');
        const billed = invs.reduce((s, i) => s + i.amount, 0);
        if (allPaid && billed >= so.totalAmount) return 'Sudah Difakturkan';
        if (
          so.state === 'ready' ||
          so.state === 'delivered' ||
          so.state === 'delivered_unlocked'
        )
          return 'Siap Difakturkan';
        return 'DP Ditagih';
      }
      case 'invoice_count':
        return String(invs.length);
      case 'invoice_ids':
      case 'invoice_ids/number':
        return invs.map((i) => i.invoiceNumber).join(', ');
      case 'invoice_ids/amount':
        return String(invs.reduce((s, i) => s + i.amount, 0));
      case 'invoice_ids/state':
        return invs.map((i) => i.state).join(', ');
      case 'order_line':
      case 'order_line/product':
        return prod?.name || '';
      case 'order_line/sku':
        return prod?.sku || '';
      case 'order_line/qty':
        return String(so.qtyOrdered);
      case 'order_line/uom':
        return prod?.uom || 'Unit';
      case 'order_line/price_unit':
        return String(so.unitPrice);
      case 'order_line/bom':
        return bom?.code || '';
      case 'order_line/subtotal':
        return String(so.totalAmount);
      case 'activity_ids':
      case 'activity_ids/summary':
        return activityNotes[so.id] || '';
      case 'user_id':
      case 'user_id/name':
      case 'create_uid':
      case 'create_uid/name':
        return salesperson;
      case 'user_id/email':
      case 'create_uid/email':
        return data.user.email;
      case 'team_id': {
        const coLabel = data.activeCompany?.shortName || data.activeCompany?.code || 'ERP';
        return data.activeCompany?.companyRole === 'trading'
          ? `Tim Penjualan ${coLabel}`
          : `Tim Maklon & OEM ${coLabel}`;
      }
      case 'warehouse_id':
      case 'warehouse_id/name': {
        const primaryWh = data.warehouses?.[0];
        if (primaryWh) return `${primaryWh.name} (${primaryWh.code})`;
        const coLabel = data.activeCompany?.shortName || data.activeCompany?.code || 'Utama';
        return `Gudang ${coLabel}`;
      }
      case 'warehouse_id/location': {
        const primaryWh = data.warehouses?.[0];
        return (
          primaryWh?.address ||
          data.activeCompany?.address ||
          data.appSettings?.companyAddress ||
          '-'
        );
      }
      case 'payment_term_id':
        return `DP ${so.dpPercent}%`;
      case 'payment_term_id/dp':
        return `${so.dpPercent}%`;
      case 'payment_term_id/dp_paid':
        return so.dpPaid ? 'Lunas' : 'Belum';
      case 'note':
        return so.notes || '';
      case 'origin':
        return bom?.code || '';
      case 'pricelist_id':
      case 'pricelist_id/name': {
        const coLabel = data.activeCompany?.shortName || data.activeCompany?.code || 'ERP';
        return data.activeCompany?.companyRole === 'trading'
          ? `Daftar Harga Penjualan ${coLabel} (IDR)`
          : `Daftar Harga Maklon ${coLabel} (IDR)`;
      }
      case 'pricelist_id/currency':
        return 'IDR';
      case 'locked':
        return so.isLocked || ['locked', 'delivered', 'invoiced'].includes(so.state)
          ? 'Ya'
          : 'Tidak';
      default:
        return '';
    }
  };

  const handleDownloadExport = () => {
    if (exportCols.length === 0 || orders.length === 0) return;
    const headers = exportCols.map((c) => c.label);
    const dataRows = orders.map((so) =>
      exportCols.map((c) => resolveFieldValue(so, c.id))
    );

    let blob: Blob;
    let filename: string;
    const stamp = new Date().toISOString().slice(0, 10);

    if (format === 'csv') {
      const escapeCsv = (v: string) =>
        /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
      const lines = [headers, ...dataRows].map((r) => r.map(escapeCsv).join(','));
      blob = new Blob(['\ufeff' + lines.join('\r\n')], {
        type: 'text/csv;charset=utf-8;',
      });
      filename = `sale_order_${stamp}.csv`;
    } else {
      blob = buildXlsxBlob(headers, dataRows);
      filename = `sale_order_${stamp}.xlsx`;
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    onExported?.(
      `Berhasil mengekspor ${orders.length} data order (${exportCols.length} kolom) ke ${filename}.`
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-md shadow-2xl border border-slate-200 w-full max-w-[920px] flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">Ekspor Data</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Two Column Body */}
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 overflow-y-auto">
          {/* Left Column: Field-field tersedia */}
          <div className="flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-800">
                Field-field tersedia
              </span>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <button
                  type="button"
                  role="switch"
                  aria-checked={updatableOnly}
                  onClick={() => setUpdatableOnly((v) => !v)}
                  className={`w-8 h-4.5 rounded-full transition-colors p-0.5 flex items-center ${
                    updatableOnly ? 'bg-[#017E84]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-full bg-white shadow transition-transform ${
                      updatableOnly ? 'translate-x-3.5' : 'translate-x-0'
                    }`}
                  />
                </button>
                <span className="text-[11px] font-medium text-slate-700">
                  Updatable fields only
                </span>
              </label>
            </div>

            <div className="relative mb-2">
              <input
                type="text"
                value={fieldSearch}
                onChange={(e) => setFieldSearch(e.target.value)}
                placeholder="Cari ..."
                className="w-full px-3 py-1.5 pr-8 text-xs border border-slate-300 rounded focus:outline-none focus:border-[#017E84]"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
            </div>

            <div className="border border-slate-200 rounded h-[390px] overflow-y-auto text-xs divide-y divide-slate-100">
              {filteredTree.map((node) => {
                const hasChildren = (node.children?.length ?? 0) > 0;
                const isExpanded = Boolean(expandedNodes[node.id]) || Boolean(fieldSearch.trim());
                const alreadyAdded = exportCols.some((c) => c.id === node.id);

                return (
                  <div key={node.id}>
                    <div className="px-2.5 py-1.5 flex items-center justify-between hover:bg-slate-100/80 group">
                      <button
                        type="button"
                        onClick={() => {
                          if (hasChildren) {
                            setExpandedNodes((prev) => ({
                              ...prev,
                              [node.id]: !prev[node.id],
                            }));
                          } else {
                            addExportCol(node);
                          }
                        }}
                        className="flex items-center gap-1.5 flex-1 text-left min-w-0"
                      >
                        {hasChildren ? (
                          isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          )
                        ) : (
                          <span className="w-3.5 shrink-0" />
                        )}
                        <span
                          className={`truncate ${
                            hasChildren
                              ? 'font-semibold text-slate-800'
                              : 'text-slate-700'
                          }`}
                        >
                          {node.label}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => addExportCol(node)}
                        disabled={alreadyAdded}
                        title={alreadyAdded ? 'Sudah ada di kolom ekspor' : 'Tambahkan field'}
                        className={`p-0.5 rounded transition-colors shrink-0 ${
                          alreadyAdded
                            ? 'text-emerald-600 opacity-50'
                            : 'text-slate-600 hover:text-[#2E7D32] hover:bg-white'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {hasChildren && isExpanded && (
                      <div className="bg-slate-50/70 divide-y divide-slate-100">
                        {node.children!.map((child) => {
                          const childAdded = exportCols.some((c) => c.id === child.id);
                          return (
                            <div
                              key={child.id}
                              className="pl-7 pr-2.5 py-1 flex items-center justify-between hover:bg-slate-100"
                            >
                              <span className="text-slate-600 truncate">{child.label}</span>
                              <button
                                type="button"
                                onClick={() => addExportCol(child)}
                                disabled={childAdded}
                                className={`p-0.5 rounded shrink-0 ${
                                  childAdded
                                    ? 'text-emerald-600 opacity-50'
                                    : 'text-slate-600 hover:text-[#2E7D32]'
                                }`}
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {filteredTree.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-400">
                  Tidak ada field yang cocok.
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Kolom untuk diekspor */}
          <div className="flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-800">
                Kolom untuk diekspor
              </span>
              <span className="text-[11px] text-slate-500">
                {orders.length} baris dipilih
              </span>
            </div>

            <div className="flex items-center gap-1.5 mb-2">
              <select
                value={selectedTemplateId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedTemplateId(id);
                  const found = allTemplates.find((t) => t.id === id);
                  if (found) setExportCols([...found.columns]);
                }}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white text-slate-700 focus:outline-none focus:border-[#017E84]"
              >
                <option value="">Select a template...</option>
                {allTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowSaveTpl((v) => !v)}
                title="Simpan daftar kolom sebagai template"
                className="p-1.5 border border-slate-300 rounded hover:bg-slate-50 text-slate-600"
              >
                <CloudUpload className="w-4 h-4" />
              </button>
            </div>

            {showSaveTpl && (
              <div className="mb-2 flex items-center gap-1.5">
                <input
                  type="text"
                  value={newTplName}
                  onChange={(e) => setNewTplName(e.target.value)}
                  placeholder="Nama template ekspor..."
                  className="flex-1 px-2.5 py-1 text-xs border border-slate-300 rounded"
                />
                <button
                  type="button"
                  onClick={handleSaveTemplate}
                  className="px-2.5 py-1 text-xs font-semibold text-white rounded"
                  style={{ backgroundColor: accentColor }}
                >
                  Simpan
                </button>
              </div>
            )}

            <div className="border border-slate-200 rounded h-[390px] overflow-y-auto text-xs divide-y divide-slate-100">
              {exportCols.map((col, idx) => (
                <div
                  key={col.id}
                  className="px-3 py-1.5 flex items-center justify-between hover:bg-slate-50"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => moveColUp(idx)}
                      title="Naikkan urutan kolom"
                      className="text-slate-400 hover:text-slate-700 shrink-0"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-slate-800 truncate">{col.label}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeExportCol(col.id)}
                    title="Hapus kolom"
                    className="p-0.5 text-slate-500 hover:text-rose-600 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {exportCols.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-400">
                  Klik tanda + di kolom kiri untuk menambahkan field yang ingin diekspor.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 rounded-b-md">
          <div className="flex items-center gap-3 text-xs">
            <span className="font-semibold text-slate-700">Format</span>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as 'xlsx' | 'csv')}
              className="px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-800 focus:outline-none focus:border-[#017E84]"
            >
              <option value="xlsx">Excel Workbook (.xlsx)</option>
              <option value="csv">CSV (.csv)</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={exportCols.length === 0 || orders.length === 0}
              onClick={handleDownloadExport}
              className="px-4 py-1.5 text-xs font-semibold text-white rounded disabled:opacity-50"
              style={{ backgroundColor: accentColor }}
            >
              Ekspor
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
