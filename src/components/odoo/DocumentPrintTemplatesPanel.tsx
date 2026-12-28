import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Building2,
  Check,
  CheckCircle2,
  Download,
  FileText,
  Italic,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  Tag,
  Trash2,
  Underline,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { translateApiError } from '../../lib/apiErrors';
import { fetchTemplateTestPdfBlob, triggerPdfBlobDownload } from '../../lib/documentPrint';
import {
  deepEqualSettings,
  useRegisterSettingsSection,
  useSettingsSave,
} from './SettingsSaveContext';
import {
  ACCENT_COLOR_PRESETS,
  buildDefaultDocumentPrintTemplate,
  DocumentPrintTemplateConfig,
  PAPER_SIZE_META,
  PrintTextBlockStyle,
  PrintTypographyConfig,
  TEMPLATE_DOCUMENT_TYPE_META,
  TemplateDocumentType,
  TemplatePaperSize,
  VALID_ORIENTATIONS,
  VALID_PAPER_SIZES,
  VALID_TEMPLATE_DOCUMENT_TYPES,
} from '../../lib/documentPrintTemplates';
import { formatDate, formatIDR, formatQty } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { buildDocumentQrMatrix } from '../../lib/qrMatrix';
import type { ErpWorkspace, PreferenceLanguage } from '../../types/erp';

interface DocumentPrintTemplatesPanelProps {
  data: ErpWorkspace;
  accentColor: string;
}

const ORDERED_DOC_LIST: TemplateDocumentType[] = [
  'invoice',
  'purchase_order',
  'customer_do',
  'internal_do',
  'payment_receipt',
  'sales_order',
  'delivery_instruction',
  'vendor_bill',
  'shipping_label',
];

type TypographyBlockKey =
  | 'titleStyle'
  | 'detailsStyle'
  | 'notesStyle'
  | 'footerStyle'
  | 'signatureStyle';

const TYPOGRAPHY_BLOCKS: Array<{ key: TypographyBlockKey; labelId: string; labelEn: string }> = [
  { key: 'titleStyle', labelId: 'Judul', labelEn: 'Title' },
  { key: 'detailsStyle', labelId: 'Detail / Penerima', labelEn: 'Details' },
  { key: 'notesStyle', labelId: 'Catatan', labelEn: 'Notes' },
  { key: 'footerStyle', labelId: 'Footer', labelEn: 'Footer' },
  { key: 'signatureStyle', labelId: 'Tanda Tangan', labelEn: 'Signatures' },
];

interface SampleRowItem {
  no: string;
  sku: string;
  description: string;
  batchNumber: string;
  expiredDate: string;
  qty: number;
  uom: string;
  unitPrice: number;
  discount: string;
  tax: string;
  subtotal: number;
  notes: string;
}

const SAMPLE_ITEMS_SHARED: SampleRowItem[] = [
  {
    no: '1',
    sku: 'FG-DET-001',
    description: 'Teh Detoxplus Rimpang Pouch',
    batchNumber: 'Batch FG213',
    expiredDate: '2028-06-30',
    qty: 100,
    uom: 'Pouch',
    unitPrice: 45000,
    discount: '0%',
    tax: '11%',
    subtotal: 4500000,
    notes: 'Batch FG213 · Kondisi baik',
  },
  {
    no: '2',
    sku: 'FG-ALB-060',
    description: 'Albuminos 60 Kapsul',
    batchNumber: 'Batch FG003',
    expiredDate: '2028-04-15',
    qty: 50,
    uom: 'Botol',
    unitPrice: 120000,
    discount: '5%',
    tax: '11%',
    subtotal: 5700000,
    notes: 'Batch FG003 · Segel BPOM',
  },
  {
    no: '3',
    sku: 'FG-ZAI-129',
    description: 'Minyak Zaitun Ath Thoyyibah',
    batchNumber: 'Batch FG129',
    expiredDate: '2028-08-20',
    qty: 30,
    uom: 'Botol',
    unitPrice: 85000,
    discount: '0%',
    tax: '11%',
    subtotal: 2550000,
    notes: 'Batch FG129 · Simpan sejuk',
  },
];

const SAMPLE_HEADER_BY_DOC: Record<
  TemplateDocumentType,
  {
    categoryId: string;
    categoryEn: string;
    titleId: string;
    titleEn: string;
    docNumberPrefix: string;
    partnerTitleId: string;
    partnerTitleEn: string;
    partnerName: string;
    partnerAddress: string;
    partnerPhone: string;
  }
> = {
  invoice: {
    categoryId: 'FAKTUR PENJUALAN',
    categoryEn: 'SALES INVOICE',
    titleId: 'FAKTUR PENJUALAN',
    titleEn: 'SALES INVOICE',
    docNumberPrefix: 'INV/2026/0042',
    partnerTitleId: 'DITAGIHKAN KEPADA',
    partnerTitleEn: 'BILL TO',
    partnerName: 'CV Barakah Grosir Herbal',
    partnerAddress: 'Jl. Kesehatan Raya No. 45, Jakarta Selatan',
    partnerPhone: '021-7788-9900',
  },
  vendor_bill: {
    categoryId: 'AKUNTANSI PEMBELIAN',
    categoryEn: 'ACCOUNTS PAYABLE',
    titleId: 'VENDOR BILL',
    titleEn: 'VENDOR BILL',
    docNumberPrefix: 'BILL/2026/0019',
    partnerTitleId: 'PEMASOK / VENDOR',
    partnerTitleEn: 'VENDOR / SUPPLIER',
    partnerName: 'CV Sumber Simplisia Organik',
    partnerAddress: 'Jl. Industri Ekstrak Kav. 12, Solo',
    partnerPhone: '0271-664321',
  },
  sales_order: {
    categoryId: 'PENJUALAN PELANGGAN',
    categoryEn: 'CUSTOMER SALES',
    titleId: 'SALES ORDER (SO)',
    titleEn: 'SALES ORDER (SO)',
    docNumberPrefix: 'SO/2026/0088',
    partnerTitleId: 'PELANGGAN',
    partnerTitleEn: 'CUSTOMER',
    partnerName: 'Apotek Herbal Harmoni Indonesia',
    partnerAddress: 'Jl. Sudirman No. 118, Bandung',
    partnerPhone: '022-420-8811',
  },
  purchase_order: {
    categoryId: 'PENGADAAN & PEMBELIAN',
    categoryEn: 'PROCUREMENT ORDER',
    titleId: 'PURCHASE ORDER (PO)',
    titleEn: 'PURCHASE ORDER (PO)',
    docNumberPrefix: 'PO/2026/0118',
    partnerTitleId: 'KEPADA SUPPLIER / VENDOR',
    partnerTitleEn: 'VENDOR / SUPPLIER',
    partnerName: 'PT Kemasan Prima Nusantara',
    partnerAddress: 'Kawasan Industri Jababeka Blok C-14, Bekasi',
    partnerPhone: '021-8910-4455',
  },
  customer_do: {
    categoryId: 'DOKUMEN PENGIRIMAN RESMI',
    categoryEn: 'OFFICIAL DELIVERY NOTE',
    titleId: 'SURAT JALAN / DELIVERY',
    titleEn: 'CUSTOMER DELIVERY ORDER',
    docNumberPrefix: 'SJ/2026/12/0042',
    partnerTitleId: 'PENERIMA',
    partnerTitleEn: 'DELIVER TO',
    partnerName: 'CV Barakah Grosir Herbal',
    partnerAddress: 'Jl. Kesehatan Raya No. 45, Kebayoran Baru, Jakarta Selatan',
    partnerPhone: '021-7788-9900',
  },
  internal_do: {
    categoryId: 'LOGISTIK GUDANG FISIK',
    categoryEn: 'PHYSICAL WAREHOUSE LOGISTICS',
    titleId: 'LAPORAN PENGIRIMAN GUDANG',
    titleEn: 'INTERNAL WAREHOUSE DO',
    docNumberPrefix: 'IDO/2026/0031',
    partnerTitleId: 'PEMILIK STOK & TUJUAN',
    partnerTitleEn: 'STOCK OWNER & TARGET',
    partnerName: 'Gudang Distribusi & CV Barakah Grosir',
    partnerAddress: 'WH-FG Zona A · Rak FG-02',
    partnerPhone: '021-7788-9900',
  },
  delivery_instruction: {
    categoryId: 'INSTRUKSI RILIS BARANG JADI',
    categoryEn: 'FINISHED GOODS DISPATCH ORDER',
    titleId: 'DELIVERY INSTRUCTION',
    titleEn: 'DELIVERY INSTRUCTION',
    docNumberPrefix: 'DI/2026/0027',
    partnerTitleId: 'TUJUAN & PENERIMA',
    partnerTitleEn: 'DESTINATION & RECIPIENT',
    partnerName: 'CV Barakah Grosir Herbal',
    partnerAddress: 'Jl. Kesehatan Raya No. 45, Jakarta Selatan',
    partnerPhone: '021-7788-9900',
  },
  payment_receipt: {
    categoryId: 'BUKTI PEMBAYARAN RESMI',
    categoryEn: 'OFFICIAL PAYMENT RECEIPT',
    titleId: 'TANDA TERIMA / KWITANSI',
    titleEn: 'PAYMENT RECEIPT',
    docNumberPrefix: 'PAY/2026/0015',
    partnerTitleId: 'DITERIMA DARI',
    partnerTitleEn: 'RECEIVED FROM',
    partnerName: 'CV Barakah Grosir Herbal',
    partnerAddress: 'Jl. Kesehatan Raya No. 45, Jakarta Selatan',
    partnerPhone: '021-7788-9900',
  },
  shipping_label: {
    categoryId: 'STIKER PENGIRIMAN',
    categoryEn: 'SHIPPING LABEL',
    titleId: 'LABEL ALAMAT PENGIRIMAN',
    titleEn: 'SHIPPING LABEL',
    docNumberPrefix: 'LBL/2026/0042',
    partnerTitleId: 'KEPADA (PENERIMA)',
    partnerTitleEn: 'SHIP TO',
    partnerName: 'CV Barakah Grosir Herbal',
    partnerAddress: 'Jl. Kesehatan Raya No. 45, Kebayoran Baru, Jakarta Selatan 12130',
    partnerPhone: '021-7788-9900',
  },
};

function QrMatrixSvg({
  value,
  sizePx = 44,
}: {
  value: string;
  sizePx?: number;
}) {
  const matrix = useMemo(() => buildDocumentQrMatrix(value, 21), [value]);
  const n = matrix.length;
  return (
    <svg
      width={sizePx}
      height={sizePx}
      viewBox={`0 0 ${n + 2} ${n + 2}`}
      className="bg-white border border-slate-300 rounded-xs shrink-0"
      shapeRendering="crispEdges"
    >
      <rect x={0} y={0} width={n + 2} height={n + 2} fill="#FFFFFF" />
      {matrix.map((row, r) =>
        row.map((on, c) =>
          on ? (
            <rect key={`${r}-${c}`} x={c + 1} y={r + 1} width={1} height={1} fill="#0F172A" />
          ) : null
        )
      )}
    </svg>
  );
}

function ToggleSwitch({
  checked,
  disabled,
  onChange,
  accentHex,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  accentHex: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none disabled:opacity-50 ${
        checked ? '' : 'bg-slate-300'
      }`}
      style={checked ? { backgroundColor: accentHex } : undefined}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

function textBlockCss(style: PrintTextBlockStyle): React.CSSProperties {
  return {
    fontWeight: style.bold ? 700 : 400,
    fontStyle: style.italic ? 'italic' : 'normal',
    textDecoration: style.underline ? 'underline' : 'none',
    textAlign: style.align,
  };
}

export function DocumentPrintTemplatesPanel({
  data,
  accentColor,
}: DocumentPrintTemplatesPanelProps) {
  const { activeCompany, companies, switchCompany, getToken, user } = useAuth();
  const { t, language } = useI18n();
  const isEn = language === 'en';

  const companyId = activeCompany?.id ?? data.activeCompany?.id ?? 0;
  const canEdit = Boolean(
    user?.role === 'admin' ||
      activeCompany?.role === 'admin' ||
      activeCompany?.allowedActions?.settings?.includes('edit') ||
      (activeCompany?.allowedModules ?? []).includes('settings')
  );

  const [selectedDocType, setSelectedDocType] =
    useState<TemplateDocumentType>('customer_do');
  const [activeTypoBlock, setActiveTypoBlock] =
    useState<TypographyBlockKey>('titleStyle');
  const [switchingCompany, setSwitchingCompany] = useState(false);

  const [templateMap, setTemplateMap] = useState<
    Partial<Record<TemplateDocumentType, DocumentPrintTemplateConfig>>
  >({});
  const [draft, setDraft] = useState<DocumentPrintTemplateConfig>(() =>
    buildDefaultDocumentPrintTemplate(companyId, 'customer_do')
  );
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [testingPdf, setTestingPdf] = useState(false);
  const [testDocLang, setTestDocLang] = useState<PreferenceLanguage>('id');
  const settingsSave = useSettingsSave();
  const [statusMsg, setStatusMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [testPreviewModal, setTestPreviewModal] = useState<{
    blobUrl: string;
    blob: Blob;
    filename: string;
  } | null>(null);
  const testIframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    return () => {
      if (testPreviewModal?.blobUrl) {
        URL.revokeObjectURL(testPreviewModal.blobUrl);
      }
    };
  }, [testPreviewModal]);

  const loadTemplates = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{
        companyId: number;
        templates: DocumentPrintTemplateConfig[];
      }>('/api/document-print-templates', getToken);
      const nextMap: Partial<Record<TemplateDocumentType, DocumentPrintTemplateConfig>> = {};
      for (const tpl of res.templates || []) {
        nextMap[tpl.documentType] = tpl;
      }
      setTemplateMap(nextMap);
      setDraft(
        nextMap[selectedDocType]
          ? structuredClone(nextMap[selectedDocType]!)
          : buildDefaultDocumentPrintTemplate(companyId, selectedDocType)
      );
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: translateApiError(
          err,
          t,
          isEn
            ? 'Failed to load print templates.'
            : 'Gagal memuat template cetak dokumen.'
        ),
      });
    } finally {
      setLoading(false);
    }
  }, [companyId, getToken, isEn, selectedDocType, t]);

  useEffect(() => {
    void loadTemplates();
  }, [companyId]); // reload when active company switches

  const baselineTemplate = useMemo(
    () =>
      templateMap[selectedDocType]
        ? templateMap[selectedDocType]!
        : buildDefaultDocumentPrintTemplate(companyId, selectedDocType),
    [templateMap, selectedDocType, companyId]
  );

  const extractEditableTemplate = (tpl: DocumentPrintTemplateConfig) => ({
    paperSize: tpl.paperSize,
    orientation: tpl.orientation,
    marginTopMm: tpl.marginTopMm,
    marginRightMm: tpl.marginRightMm,
    marginBottomMm: tpl.marginBottomMm,
    marginLeftMm: tpl.marginLeftMm,
    headerConfig: tpl.headerConfig,
    footerConfig: tpl.footerConfig,
    tableConfig: tpl.tableConfig,
    signatureConfig: tpl.signatureConfig,
  });

  const dirty = useMemo(
    () =>
      !deepEqualSettings(
        extractEditableTemplate(draft),
        extractEditableTemplate(baselineTemplate)
      ),
    [draft, baselineTemplate]
  );

  const performSwitchCompany = async (nextCoId: number) => {
    setSwitchingCompany(true);
    setStatusMsg(null);
    try {
      await switchCompany(nextCoId);
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: translateApiError(
          err,
          t,
          isEn
            ? 'Failed to switch active company.'
            : 'Gagal berpindah perusahaan aktif.'
        ),
      });
    } finally {
      setSwitchingCompany(false);
    }
  };

  const handleSelectCompany = (nextCoId: number) => {
    if (!nextCoId || nextCoId === companyId || switchingCompany) return;
    if (settingsSave) {
      settingsSave.requestLeaveGuard(() => void performSwitchCompany(nextCoId), [
        'printTemplates',
      ]);
      return;
    }
    void performSwitchCompany(nextCoId);
  };

  const performSelectDocType = (nextType: TemplateDocumentType) => {
    setSelectedDocType(nextType);
    setStatusMsg(null);
    const saved = templateMap[nextType];
    setDraft(
      saved ? structuredClone(saved) : buildDefaultDocumentPrintTemplate(companyId, nextType)
    );
  };

  const handleSelectDocType = (nextType: TemplateDocumentType) => {
    if (nextType === selectedDocType) return;
    if (settingsSave) {
      settingsSave.requestLeaveGuard(() => performSelectDocType(nextType), [
        'printTemplates',
      ]);
      return;
    }
    performSelectDocType(nextType);
  };

  const updateDraft = (
    updater: (prev: DocumentPrintTemplateConfig) => DocumentPrintTemplateConfig
  ) => {
    setDraft((prev) => updater(prev));
    setStatusMsg(null);
  };

  const handleCancelChanges = () => {
    const saved = templateMap[selectedDocType];
    setDraft(
      saved
        ? structuredClone(saved)
        : buildDefaultDocumentPrintTemplate(companyId, selectedDocType)
    );
    setStatusMsg(null);
  };

  const handleSave = async () => {
    if (!canEdit || !companyId) {
      throw new Error(t('settings.save.errPrintTemplateForbidden'));
    }
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        template: DocumentPrintTemplateConfig;
      }>(`/api/document-print-templates/${encodeURIComponent(selectedDocType)}`, getToken, {
        method: 'PUT',
        body: JSON.stringify(extractEditableTemplate(draft)),
      });
      setTemplateMap((prev) => ({
        ...prev,
        [selectedDocType]: res.template,
      }));
      setDraft(structuredClone(res.template));
      setStatusMsg({
        type: 'success',
        text: isEn
          ? 'Print template saved to active company database.'
          : 'Template cetak berhasil disimpan ke database perusahaan aktif.',
      });
    } catch (err) {
      const msg = translateApiError(
        err,
        t,
        isEn ? 'Failed to save print template.' : 'Gagal menyimpan template cetak.'
      );
      setStatusMsg({ type: 'error', text: msg });
      throw new Error(msg);
    } finally {
      setSaving(false);
    }
  };

  useRegisterSettingsSection(
    canEdit
      ? {
          id: 'printTemplates',
          label: t('settings.save.secPrintTemplates'),
          subMenus: ['print_templates'],
          isDirty: dirty,
          save: handleSave,
          discard: handleCancelChanges,
        }
      : null
  );

  const handleResetDefault = async () => {
    if (!canEdit || !companyId) return;
    setResetting(true);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        template: DocumentPrintTemplateConfig;
      }>(
        `/api/document-print-templates/${encodeURIComponent(selectedDocType)}/reset`,
        getToken,
        { method: 'POST' }
      );
      setTemplateMap((prev) => ({
        ...prev,
        [selectedDocType]: res.template,
      }));
      setDraft(structuredClone(res.template));
      setStatusMsg({
        type: 'success',
        text: isEn
          ? 'Template restored to factory default.'
          : 'Template dikembalikan ke pengaturan default.',
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: translateApiError(
          err,
          t,
          isEn
            ? 'Failed to reset print template.'
            : 'Gagal mereset template cetak.'
        ),
      });
    } finally {
      setResetting(false);
    }
  };

  const handleTestPdf = async (langOverride?: PreferenceLanguage) => {
    if (!companyId || testingPdf) return;
    const targetLang = langOverride ?? testDocLang;
    setTestingPdf(true);
    setStatusMsg(null);
    try {
      const { blob, filename } = await fetchTemplateTestPdfBlob(
        selectedDocType,
        getToken,
        {
          paperSize: draft.paperSize,
          orientation: draft.orientation,
          marginTopMm: draft.marginTopMm,
          marginRightMm: draft.marginRightMm,
          marginBottomMm: draft.marginBottomMm,
          marginLeftMm: draft.marginLeftMm,
          headerConfig: draft.headerConfig,
          footerConfig: draft.footerConfig,
          tableConfig: draft.tableConfig,
          signatureConfig: draft.signatureConfig,
        },
        targetLang
      );
      const blobUrl = URL.createObjectURL(blob);
      setTestPreviewModal((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return { blobUrl, blob, filename };
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: translateApiError(err, t, t('print.errTestPdf')),
      });
    } finally {
      setTestingPdf(false);
    }
  };

  const availableCompanies = useMemo(() => {
    if (companies && companies.length > 0) return companies;
    if (data.allCompanies && data.allCompanies.length > 0) {
      return data.allCompanies.map((c) => ({
        id: c.id,
        code: c.code,
        legalName: c.legalName,
        shortName: c.shortName,
        companyRole: c.companyRole,
        logoUrl: c.logoUrl ?? null,
        address: c.address ?? null,
        phone: c.phone ?? null,
        email: c.email ?? null,
        npwp: c.npwp ?? null,
        bpomFacilityCode: c.bpomFacilityCode ?? null,
      }));
    }
    return [];
  }, [companies, data.allCompanies]);

  const activeCoProfile = useMemo(() => {
    const fromAll = (data.allCompanies || []).find((c) => c.id === companyId);
    const co = activeCompany ?? data.activeCompany;
    return {
      code: fromAll?.code || co?.code || 'ERP',
      legalName:
        fromAll?.legalName || co?.legalName || data.user.companyName || 'Perusahaan Aktif',
      shortName: fromAll?.shortName || co?.shortName || 'ERP',
      companyRole: fromAll?.companyRole || co?.companyRole || 'trading',
      address: fromAll?.address || data.appSettings.companyAddress || '',
      phone: fromAll?.phone || data.appSettings.companyPhone || '',
      email: fromAll?.email || data.appSettings.companyEmail || '',
      npwp: fromAll?.npwp || '',
      bpomFacilityCode:
        fromAll?.bpomFacilityCode || data.appSettings.bpomFacilityCode || '',
      logoUrl: fromAll?.logoUrl || co?.logoUrl || null,
    };
  }, [
    activeCompany,
    companyId,
    data.activeCompany,
    data.allCompanies,
    data.appSettings,
    data.user.companyName,
  ]);

  const activeBank = useMemo(() => {
    const banks = (data.bankAccounts || []).filter((b) => b.isActive);
    return banks[0] ?? null;
  }, [data.bankAccounts]);

  const previewAccent = useMemo(() => {
    if (
      draft.headerConfig.accentColor &&
      /^#[0-9a-fA-F]{6}$/.test(draft.headerConfig.accentColor)
    ) {
      return draft.headerConfig.accentColor;
    }
    if (accentColor && /^#[0-9a-fA-F]{6}$/.test(accentColor)) {
      return accentColor;
    }
    return activeCoProfile.companyRole === 'trading' ? '#017E84' : '#22c55e';
  }, [activeCoProfile.companyRole, accentColor, draft.headerConfig.accentColor]);

  const sampleDoc = SAMPLE_HEADER_BY_DOC[selectedDocType];
  const sampleDocNumber = `${activeCoProfile.code}/${sampleDoc.docNumberPrefix}`;
  const visibleColumns = draft.tableConfig.columns.filter((c) => c.visible);
  const visibleSignatures = draft.signatureConfig.enabled
    ? draft.signatureConfig.columns.filter((s) => s.visible)
    : [];

  const subtotalVisible =
    draft.tableConfig.columns.find((c) => c.key === 'subtotal')?.visible ??
    selectedDocType !== 'customer_do';
  const hasAnyPriceColumnVisible =
    subtotalVisible ||
    Boolean(draft.tableConfig.columns.find((c) => c.key === 'unitPrice')?.visible) ||
    Boolean(draft.tableConfig.columns.find((c) => c.key === 'tax')?.visible);

  const sampleSubtotal = SAMPLE_ITEMS_SHARED.reduce((s, r) => s + r.subtotal, 0);
  const sampleTax = Math.round(sampleSubtotal * 0.11);
  const sampleTotal = sampleSubtotal + sampleTax;
  const sampleQtySum = SAMPLE_ITEMS_SHARED.reduce((s, r) => s + r.qty, 0);

  const isLabelPreview =
    draft.paperSize === 'Label_100x100' || selectedDocType === 'shipping_label';

  const typo: PrintTypographyConfig = draft.headerConfig.typography;
  const currentBlockStyle = typo[activeTypoBlock];

  const updateTypoBlockStyle = (patch: Partial<PrintTextBlockStyle>) => {
    updateDraft((p) => ({
      ...p,
      headerConfig: {
        ...p.headerConfig,
        typography: {
          ...p.headerConfig.typography,
          [activeTypoBlock]: {
            ...p.headerConfig.typography[activeTypoBlock],
            ...patch,
          },
        },
      },
    }));
  };

  const docMetaCurrent = TEMPLATE_DOCUMENT_TYPE_META[selectedDocType];
  const paperLabelDisplay = isLabelPreview
    ? '100×100 mm'
    : `${draft.paperSize} ${draft.orientation === 'landscape' ? 'Landscape' : 'Portrait'}`;

  const effectivePreviewBankName =
    draft.footerConfig.bankNameOverride?.trim() || activeBank?.bankName || 'Bank Mandiri';
  const effectivePreviewBankNo =
    draft.footerConfig.bankAccountNumberOverride?.trim() ||
    activeBank?.accountNumber ||
    '123-000-8899-001';
  const effectivePreviewBankHolder =
    draft.footerConfig.bankAccountHolderOverride?.trim() ||
    activeBank?.accountName ||
    activeCoProfile.legalName;

  const previewPaperDimensions = useMemo(() => {
    if (isLabelPreview) {
      return { width: '320px', minHeight: '320px' };
    }
    if (draft.orientation === 'landscape') {
      return draft.paperSize === 'A5'
        ? { width: '480px', minHeight: '340px' }
        : { width: '560px', minHeight: '400px' };
    }
    if (draft.paperSize === 'A5') {
      return { width: '360px', minHeight: '510px' };
    }
    if (draft.paperSize === 'Letter') {
      return { width: '450px', minHeight: '582px' };
    }
    return { width: '440px', minHeight: '622px' };
  }, [draft.orientation, draft.paperSize, isLabelPreview]);

  return (
    <div className="w-full min-w-0 space-y-4">
      {statusMsg && (
        <div
          className={`px-4 py-2.5 rounded border text-xs flex items-center gap-2 ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span className="flex-1">{statusMsg.text}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-slate-400 hover:text-slate-700"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 3-COLUMN LAYOUT: COL 1 DOC & COMPANY | COL 2 NUMBERED FORM 1-4 | COL 3 LIVE PREVIEW & ACTIONS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start w-full min-w-0">
        {/* =================================================================
            COLUMN 1: PILIH DOKUMEN & COMPANY
        ================================================================= */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-md p-4 space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              {isEn ? 'Select Document & Company' : 'Pilih Dokumen & Company'}
            </h2>
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />}
          </div>

          {/* 1. Company Switcher */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              1. {isEn ? 'Active Company' : 'Company'}
            </label>
            <div className="relative">
              <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
              <select
                value={companyId}
                disabled={switchingCompany || availableCompanies.length <= 1}
                onChange={(e) => void handleSelectCompany(Number(e.target.value))}
                className="w-full pl-8 pr-2.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded focus:outline-none focus:border-slate-500 disabled:bg-slate-50"
              >
                {availableCompanies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.legalName}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[11px] text-slate-500">
              {isEn
                ? 'Letterhead, NPWP, logo & bank follow this active company.'
                : 'Kop, logo, NPWP, BPOM & rekening bank mengikuti entitas ini.'}
            </p>
          </div>

          {/* 2. Jenis Dokumen List */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <label className="block text-xs font-semibold text-slate-700">
              2. {isEn ? 'Document Type' : 'Jenis Dokumen'}
            </label>
            <div className="space-y-1.5">
              {ORDERED_DOC_LIST.filter((dt) =>
                VALID_TEMPLATE_DOCUMENT_TYPES.includes(dt)
              ).map((dt) => {
                const meta = TEMPLATE_DOCUMENT_TYPE_META[dt];
                const isSelected = selectedDocType === dt;
                const IconComp = dt === 'shipping_label' ? Tag : FileText;
                return (
                  <button
                    key={dt}
                    type="button"
                    onClick={() => handleSelectDocType(dt)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded border text-left text-xs transition-colors ${
                      isSelected
                        ? 'font-semibold bg-emerald-50/70 border-emerald-500 text-slate-900'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <IconComp
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: isSelected ? previewAccent : '#64748B' }}
                      />
                      <span className="truncate">
                        {isEn ? meta.shortEn : meta.shortId}
                      </span>
                    </span>
                    {isSelected && (
                      <Check
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: previewAccent }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* =================================================================
            COLUMN 2: NUMBERED SETTINGS FORM (1 - 4)
        ================================================================= */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-4 sm:p-5 space-y-5 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900">
                {isEn
                  ? `${docMetaCurrent.shortEn} Settings — ${activeCoProfile.legalName}`
                  : `Pengaturan ${docMetaCurrent.shortId} — ${activeCoProfile.legalName}`}
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {isEn ? docMetaCurrent.descEn : docMetaCurrent.descId}
              </p>
            </div>
            {dirty && (
              <span className="px-2 py-0.5 text-[10px] font-semibold bg-amber-50 border border-amber-200 text-amber-800 rounded whitespace-nowrap">
                {isEn ? 'Unsaved draft' : 'Belum disimpan'}
              </span>
            )}
          </div>

          {/* 1. KERTAS & LAYOUT */}
          <section className="space-y-3 text-xs">
            <h3 className="font-bold text-slate-900 text-[13px]">
              1. {isEn ? 'Paper & Layout' : 'Kertas & Layout'}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  {isEn ? 'Paper Size' : 'Ukuran Kertas'}
                </label>
                <select
                  value={draft.paperSize}
                  disabled={!canEdit}
                  onChange={(e) => {
                    const nextSize = e.target.value as TemplatePaperSize;
                    updateDraft((p) => {
                      const switchingToLabel = nextSize === 'Label_100x100';
                      const wasLabel = p.paperSize === 'Label_100x100';
                      return {
                        ...p,
                        paperSize: nextSize,
                        orientation: switchingToLabel ? 'portrait' : p.orientation,
                        marginTopMm: switchingToLabel ? 5 : wasLabel ? 14 : p.marginTopMm,
                        marginRightMm: switchingToLabel ? 5 : wasLabel ? 14 : p.marginRightMm,
                        marginBottomMm: switchingToLabel ? 5 : wasLabel ? 18 : p.marginBottomMm,
                        marginLeftMm: switchingToLabel ? 5 : wasLabel ? 14 : p.marginLeftMm,
                      };
                    });
                  }}
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded text-xs"
                >
                  {VALID_PAPER_SIZES.map((ps) => (
                    <option key={ps} value={ps}>
                      {isEn ? PAPER_SIZE_META[ps].labelEn : PAPER_SIZE_META[ps].labelId}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  {isEn ? 'Orientation' : 'Orientasi'}
                </label>
                <div className="grid grid-cols-2 border border-slate-300 rounded overflow-hidden">
                  {VALID_ORIENTATIONS.map((ori) => {
                    const active = draft.orientation === ori;
                    const disabled = !canEdit || isLabelPreview;
                    return (
                      <button
                        key={ori}
                        type="button"
                        disabled={disabled}
                        onClick={() => updateDraft((p) => ({ ...p, orientation: ori }))}
                        className={`py-2 px-2 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 ${
                          active
                            ? 'bg-emerald-50 text-emerald-900 font-semibold'
                            : 'bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            active ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        />
                        <span>{ori === 'portrait' ? 'Portrait' : 'Landscape'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  {isEn ? 'Margins (mm)' : 'Margin (Atas / Kanan / Bawah / Kiri mm)'}
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { key: 'marginTopMm', ph: 'A' },
                      { key: 'marginRightMm', ph: 'Ka' },
                      { key: 'marginBottomMm', ph: 'B' },
                      { key: 'marginLeftMm', ph: 'Ki' },
                    ] as const
                  ).map((m) => (
                    <input
                      key={m.key}
                      type="number"
                      min={2}
                      max={40}
                      disabled={!canEdit}
                      title={m.key}
                      value={draft[m.key]}
                      onChange={(e) => {
                        const val = Math.max(2, Math.min(40, Number(e.target.value) || 2));
                        updateDraft((p) => ({ ...p, [m.key]: val }));
                      }}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs text-center tabular-nums"
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  {isEn ? 'Letterhead Accent Color' : 'Warna Aksen Kop'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    disabled={!canEdit}
                    value={previewAccent}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        headerConfig: { ...p.headerConfig, accentColor: e.target.value },
                      }))
                    }
                    className="w-8 h-8 rounded border border-slate-300 cursor-pointer p-0.5 bg-white shrink-0"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={draft.headerConfig.accentColor || previewAccent}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (/^#[0-9a-fA-F]{0,6}$/.test(val) || val === '') {
                        updateDraft((p) => ({
                          ...p,
                          headerConfig: { ...p.headerConfig, accentColor: val },
                        }));
                      }
                    }}
                    placeholder="#22c55e"
                    className="flex-1 min-w-0 px-2 py-1.5 border border-slate-300 rounded font-mono text-xs"
                  />
                  {draft.headerConfig.accentColor && canEdit && (
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          headerConfig: { ...p.headerConfig, accentColor: '' },
                        }))
                      }
                      className="px-2 py-1 text-[10px] border border-slate-200 rounded text-slate-600 hover:bg-slate-50"
                      title="Gunakan warna default entitas"
                    >
                      Auto
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5 mt-1.5">
                  {ACCENT_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      disabled={!canEdit}
                      title={preset.name}
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          headerConfig: { ...p.headerConfig, accentColor: preset.hex },
                        }))
                      }
                      className={`w-4 h-4 rounded-sm border transition-transform hover:scale-110 ${
                        previewAccent.toLowerCase() === preset.hex.toLowerCase()
                          ? 'ring-2 ring-offset-1 ring-slate-700 border-white'
                          : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Word-style Typography & Text Formatting Toolbar */}
            <div className="rounded border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-700">
                  {isEn ? 'Font Sizes (pt) & Text Formatting' : 'Ukuran Font (pt) & Format Teks'}
                </span>
                <span className="text-[10px] text-slate-500">
                  Bold · Italic · Underline · Align
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { key: 'titleFontSize', label: isEn ? 'Title' : 'Judul', min: 9, max: 24 },
                    { key: 'bodyFontSize', label: isEn ? 'Body' : 'Detail', min: 6.5, max: 14 },
                    { key: 'tableFontSize', label: isEn ? 'Table' : 'Tabel', min: 6, max: 12 },
                    { key: 'footerFontSize', label: 'Footer', min: 6, max: 12 },
                  ] as const
                ).map((f) => (
                  <div key={f.key}>
                    <label className="block text-[10px] text-slate-500 mb-0.5">{f.label}</label>
                    <input
                      type="number"
                      step={0.5}
                      min={f.min}
                      max={f.max}
                      disabled={!canEdit}
                      value={typo[f.key]}
                      onChange={(e) => {
                        const v = Math.max(f.min, Math.min(f.max, Number(e.target.value) || f.min));
                        updateDraft((p) => ({
                          ...p,
                          headerConfig: {
                            ...p.headerConfig,
                            typography: { ...p.headerConfig.typography, [f.key]: v },
                          },
                        }));
                      }}
                      className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px] tabular-nums"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap gap-1">
                  {TYPOGRAPHY_BLOCKS.map((blk) => (
                    <button
                      key={blk.key}
                      type="button"
                      onClick={() => setActiveTypoBlock(blk.key)}
                      className={`px-2 py-1 text-[10px] font-medium rounded border ${
                        activeTypoBlock === blk.key
                          ? 'bg-slate-800 text-white border-slate-800'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {isEn ? blk.labelEn : blk.labelId}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 bg-white border border-slate-300 rounded p-0.5">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => updateTypoBlockStyle({ bold: !currentBlockStyle.bold })}
                    title="Bold"
                    className={`p-1 rounded ${
                      currentBlockStyle.bold
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => updateTypoBlockStyle({ italic: !currentBlockStyle.italic })}
                    title="Italic"
                    className={`p-1 rounded ${
                      currentBlockStyle.italic
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() =>
                      updateTypoBlockStyle({ underline: !currentBlockStyle.underline })
                    }
                    title="Underline"
                    className={`p-1 rounded ${
                      currentBlockStyle.underline
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Underline className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-px h-4 bg-slate-200 mx-0.5" />
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => updateTypoBlockStyle({ align: 'left' })}
                    title="Align Left"
                    className={`p-1 rounded ${
                      currentBlockStyle.align === 'left'
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <AlignLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => updateTypoBlockStyle({ align: 'center' })}
                    title="Align Center"
                    className={`p-1 rounded ${
                      currentBlockStyle.align === 'center'
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <AlignCenter className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => updateTypoBlockStyle({ align: 'right' })}
                    title="Align Right"
                    className={`p-1 rounded ${
                      currentBlockStyle.align === 'right'
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <AlignRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 2. HEADER & KOP SURAT */}
          <section className="space-y-2.5 pt-3 border-t border-slate-100 text-xs">
            <h3 className="font-bold text-slate-900 text-[13px]">
              2. {isEn ? 'Header & Letterhead' : 'Header & Kop Surat'}
            </h3>
            <div className="space-y-2">
              {(
                [
                  {
                    key: 'showLogo',
                    label: isEn ? 'Show Company Logo' : 'Tampilkan Logo Perusahaan',
                  },
                  {
                    key: 'showLegalName',
                    label: isEn ? 'Show Legal Company Name' : 'Tampilkan Nama Legal Perusahaan',
                  },
                  {
                    key: 'showAddress',
                    label: isEn ? 'Show Company Address' : 'Tampilkan Alamat Perusahaan',
                  },
                  {
                    key: 'showPhone',
                    label: isEn ? 'Show Phone & Email' : 'Tampilkan Telepon & Email',
                  },
                  {
                    key: 'showNpwp',
                    label: isEn ? 'Show Company NPWP' : 'Tampilkan NPWP Perusahaan',
                  },
                  {
                    key: 'showBpom',
                    label: isEn
                      ? 'Show CPOBAB / BPOM Facility Code'
                      : 'Tampilkan Nomor Izin CPOBAB/BPOM',
                  },
                  {
                    key: 'showQrCode',
                    label: isEn
                      ? 'Document Validation QR Code'
                      : 'QR Code Validasi Dokumen',
                  },
                  {
                    key: 'showExpeditionInfo',
                    label: isEn
                      ? 'Show Expedition / Shipping Info (Courier, Plate, Driver)'
                      : 'Info Ekspedisi / Pengiriman (Kurir, Nopol, Driver)',
                  },
                ] as const
              ).map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-3 py-1"
                >
                  <span className="text-slate-700">{row.label}</span>
                  <ToggleSwitch
                    checked={draft.headerConfig[row.key]}
                    disabled={!canEdit}
                    accentHex={previewAccent}
                    onChange={(val) =>
                      updateDraft((p) => ({
                        ...p,
                        headerConfig: {
                          ...p.headerConfig,
                          [row.key]: val,
                          ...(row.key === 'showPhone' ? { showEmail: val } : {}),
                        },
                      }))
                    }
                  />
                </div>
              ))}
            </div>

            {draft.headerConfig.showExpeditionInfo && (
              <div className="grid grid-cols-3 gap-2 pt-1.5">
                <input
                  type="text"
                  disabled={!canEdit}
                  placeholder={isEn ? 'Default Courier' : 'Default Ekspedisi'}
                  value={draft.headerConfig.defaultCourierName}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      headerConfig: { ...p.headerConfig, defaultCourierName: e.target.value },
                    }))
                  }
                  className="px-2 py-1.5 border border-slate-300 rounded text-[11px]"
                />
                <input
                  type="text"
                  disabled={!canEdit}
                  placeholder={isEn ? 'Default Plate' : 'Default Nopol'}
                  value={draft.headerConfig.defaultVehiclePlate}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      headerConfig: { ...p.headerConfig, defaultVehiclePlate: e.target.value },
                    }))
                  }
                  className="px-2 py-1.5 border border-slate-300 rounded text-[11px]"
                />
                <input
                  type="text"
                  disabled={!canEdit}
                  placeholder={isEn ? 'Default Driver' : 'Default Pengemudi'}
                  value={draft.headerConfig.defaultDriverName}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      headerConfig: { ...p.headerConfig, defaultDriverName: e.target.value },
                    }))
                  }
                  className="px-2 py-1.5 border border-slate-300 rounded text-[11px]"
                />
              </div>
            )}
          </section>

          {/* 3. KOLOM TABEL ITEM (12 KOLOM + REPEAT HEADER PER PAGE) */}
          <section className="space-y-2.5 pt-3 border-t border-slate-100 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-slate-900 text-[13px]">
                3. {isEn ? 'Item Table Columns' : 'Kolom Tabel Item'}
              </h3>
              <span className="text-[11px] font-mono text-slate-500">
                {visibleColumns.length}/{draft.tableConfig.columns.length}{' '}
                {isEn ? 'active' : 'tampil'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded border border-slate-200 bg-slate-50/70">
              <span className="text-[11px] font-medium text-slate-700">
                {isEn
                  ? 'Repeat table header on every page (multi-page)'
                  : 'Ulangi header tabel di setiap halaman (multi-halaman)'}
              </span>
              <ToggleSwitch
                checked={draft.tableConfig.repeatHeaderOnEveryPage}
                disabled={!canEdit}
                accentHex={previewAccent}
                onChange={(val) =>
                  updateDraft((p) => ({
                    ...p,
                    tableConfig: { ...p.tableConfig, repeatHeaderOnEveryPage: val },
                  }))
                }
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {draft.tableConfig.columns.map((col, idx) => (
                <div
                  key={col.key}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded border text-xs ${
                    col.visible
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : 'bg-slate-50/60 border-slate-200'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={col.visible}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        tableConfig: {
                          ...p.tableConfig,
                          columns: p.tableConfig.columns.map((c, i) =>
                            i === idx ? { ...c, visible: e.target.checked } : c
                          ),
                        },
                      }))
                    }
                    className="rounded border-slate-300 shrink-0"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={col.label}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        tableConfig: {
                          ...p.tableConfig,
                          columns: p.tableConfig.columns.map((c, i) =>
                            i === idx ? { ...c, label: e.target.value } : c
                          ),
                        },
                      }))
                    }
                    title={col.key}
                    className="flex-1 min-w-0 px-1.5 py-0.5 text-[11px] bg-white border border-slate-200 rounded"
                  />
                </div>
              ))}
            </div>
          </section>

          {/* 4. FOOTER & TANDA TANGAN */}
          <section className="space-y-3 pt-3 border-t border-slate-100 text-xs">
            <h3 className="font-bold text-slate-900 text-[13px]">
              4. {isEn ? 'Footer & Signatures' : 'Footer & Tanda Tangan'}
            </h3>

            {/* Signature Enable Toggle + Columns */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-700 font-medium">
                  {isEn ? 'Show Signature Columns' : 'Tampilkan Kolom Tanda Tangan'}
                </span>
                <ToggleSwitch
                  checked={draft.signatureConfig.enabled}
                  disabled={!canEdit}
                  accentHex={previewAccent}
                  onChange={(val) =>
                    updateDraft((p) => ({
                      ...p,
                      signatureConfig: { ...p.signatureConfig, enabled: val },
                    }))
                  }
                />
              </div>

              {draft.signatureConfig.enabled && (
                <div className="pl-2 border-l-2 border-slate-200 space-y-1.5">
                  {draft.signatureConfig.columns.map((sig, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={sig.visible}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            signatureConfig: {
                              ...p.signatureConfig,
                              columns: p.signatureConfig.columns.map((s, i) =>
                                i === idx ? { ...s, visible: e.target.checked } : s
                              ),
                            },
                          }))
                        }
                      />
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={sig.label}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            signatureConfig: {
                              ...p.signatureConfig,
                              columns: p.signatureConfig.columns.map((s, i) =>
                                i === idx ? { ...s, label: e.target.value } : s
                              ),
                            },
                          }))
                        }
                        className="flex-1 px-2 py-1 bg-white border border-slate-300 rounded text-xs"
                      />
                      {canEdit && draft.signatureConfig.columns.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft((p) => ({
                              ...p,
                              signatureConfig: {
                                ...p.signatureConfig,
                                columns: p.signatureConfig.columns.filter((_, i) => i !== idx),
                              },
                            }))
                          }
                          className="p-1 text-slate-400 hover:text-rose-600 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {canEdit && draft.signatureConfig.columns.length < 4 && (
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          signatureConfig: {
                            ...p.signatureConfig,
                            columns: [
                              ...p.signatureConfig.columns,
                              {
                                label: isEn ? 'Approved By' : 'Disetujui Oleh',
                                visible: true,
                              },
                            ],
                          },
                        }))
                      }
                      className="px-2 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{isEn ? 'Add Signature Column' : 'Tambah Kolom Tanda Tangan'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Custom Footer Notes */}
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {isEn ? 'Default Footer Notes' : 'Catatan Footer Default'}
              </label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={draft.footerConfig.customNotes}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    footerConfig: { ...p.footerConfig, customNotes: e.target.value },
                  }))
                }
                placeholder={
                  isEn
                    ? 'Thank you for your business. Please verify batch numbers upon receipt...'
                    : 'Terima kasih atas kerja sama Anda. Harap periksa kesesuaian batch saat barang diterima.'
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs"
              />
            </div>

            {/* Total Koli Summary Option */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-700 font-medium">
                  {isEn
                    ? 'Show Overall Total Packages (Koli / Carton)'
                    : 'Total Koli / Karton Keseluruhan'}
                </span>
                <ToggleSwitch
                  checked={draft.footerConfig.showTotalKoli}
                  disabled={!canEdit}
                  accentHex={previewAccent}
                  onChange={(val) =>
                    updateDraft((p) => ({
                      ...p,
                      footerConfig: { ...p.footerConfig, showTotalKoli: val },
                    }))
                  }
                />
              </div>

              {draft.footerConfig.showTotalKoli && (
                <div className="grid grid-cols-2 gap-2 pl-2 border-l-2 border-slate-200">
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">
                      {isEn ? 'Package Unit Label' : 'Label Satuan Kemasan'}
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={draft.footerConfig.koliUnitLabel}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          footerConfig: { ...p.footerConfig, koliUnitLabel: e.target.value },
                        }))
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">
                      {isEn ? 'Default Count (0 = blank)' : 'Default Koli (0 = isi manual)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={99999}
                      disabled={!canEdit}
                      value={draft.footerConfig.defaultTotalKoli}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          footerConfig: {
                            ...p.footerConfig,
                            defaultTotalKoli: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px]"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Bank Info & Due Date + Page Number */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-700 font-medium">
                  {isEn ? 'Show Bank & Payment Info' : 'Info Bank & Pembayaran'}
                </span>
                <ToggleSwitch
                  checked={draft.footerConfig.showBankAccount}
                  disabled={!canEdit}
                  accentHex={previewAccent}
                  onChange={(val) =>
                    updateDraft((p) => ({
                      ...p,
                      footerConfig: { ...p.footerConfig, showBankAccount: val },
                    }))
                  }
                />
              </div>

              {draft.footerConfig.showBankAccount && (
                <div className="space-y-2 pl-2 border-l-2 border-slate-200">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-600">
                      {isEn ? 'Show Payment Due Date' : 'Tampilkan Tanggal Jatuh Tempo'}
                    </span>
                    <ToggleSwitch
                      checked={draft.footerConfig.showPaymentDueDate}
                      disabled={!canEdit}
                      accentHex={previewAccent}
                      onChange={(val) =>
                        updateDraft((p) => ({
                          ...p,
                          footerConfig: { ...p.footerConfig, showPaymentDueDate: val },
                        }))
                      }
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="text"
                      disabled={!canEdit}
                      placeholder={isEn ? 'Bank override' : 'Bank (opsional)'}
                      value={draft.footerConfig.bankNameOverride}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          footerConfig: { ...p.footerConfig, bankNameOverride: e.target.value },
                        }))
                      }
                      className="px-2 py-1 border border-slate-300 rounded text-[11px]"
                    />
                    <input
                      type="text"
                      disabled={!canEdit}
                      placeholder={isEn ? 'Account No.' : 'No. Rekening'}
                      value={draft.footerConfig.bankAccountNumberOverride}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          footerConfig: {
                            ...p.footerConfig,
                            bankAccountNumberOverride: e.target.value,
                          },
                        }))
                      }
                      className="px-2 py-1 border border-slate-300 rounded font-mono text-[11px]"
                    />
                    <input
                      type="text"
                      disabled={!canEdit}
                      placeholder={isEn ? 'Holder Name' : 'Atas Nama'}
                      value={draft.footerConfig.bankAccountHolderOverride}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          footerConfig: {
                            ...p.footerConfig,
                            bankAccountHolderOverride: e.target.value,
                          },
                        }))
                      }
                      className="px-2 py-1 border border-slate-300 rounded text-[11px]"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-700 font-medium">
                  {isEn ? 'Show Page Number' : 'Tampilkan Nomor Halaman'}
                </span>
                <ToggleSwitch
                  checked={draft.footerConfig.showPageNumber}
                  disabled={!canEdit}
                  accentHex={previewAccent}
                  onChange={(val) =>
                    updateDraft((p) => ({
                      ...p,
                      footerConfig: { ...p.footerConfig, showPageNumber: val },
                    }))
                  }
                />
              </div>
            </div>
          </section>
        </div>

        {/* =================================================================
            COLUMN 3: LIVE PREVIEW & ACTIONS
        ================================================================= */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-md p-4 space-y-3 min-w-0 lg:sticky lg:top-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">
                Live Preview ({paperLabelDisplay})
              </h2>
              <p className="text-[11px] text-slate-500">
                {isEn ? 'Real-time Print Preview' : 'Pratinjau Cetak'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <select
                value={testDocLang}
                onChange={(e) => setTestDocLang(e.target.value === 'en' ? 'en' : 'id')}
                aria-label={t('print.docLangLabel')}
                title={t('print.docLangLabel')}
                className="px-2 py-1.5 text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 rounded focus:outline-none"
              >
                <option value="id">ID</option>
                <option value="en">EN</option>
              </select>
              <button
                type="button"
                disabled={testingPdf || loading}
                onClick={() => void handleTestPdf()}
                className="px-3 py-1.5 text-xs font-medium bg-white border border-emerald-500 text-emerald-700 hover:bg-emerald-50 rounded inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                {testingPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Printer className="w-3.5 h-3.5" />
                )}
                <span>{t('print.testBtn')}</span>
              </button>
            </div>
          </div>

          {/* Paper Canvas */}
          <div className="bg-slate-100 border border-slate-200 rounded p-3 overflow-x-auto">
            {isLabelPreview ? (
              /* 100mm x 100mm SHIPPING LABEL PREVIEW */
              <div
                className="mx-auto bg-white shadow-md border border-slate-300 text-slate-900 flex flex-col justify-between transition-all"
                style={{
                  width: previewPaperDimensions.width,
                  minHeight: previewPaperDimensions.minHeight,
                  padding: `${Math.round(Math.min(14, Math.max(2, draft.marginTopMm)) * 2)}px`,
                }}
              >
                <div className="border border-slate-300 rounded p-2.5 flex-1 flex flex-col justify-between gap-2">
                  {/* Sender & QR */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      {draft.headerConfig.showLogo &&
                        (activeCoProfile.logoUrl ? (
                          <img
                            src={activeCoProfile.logoUrl}
                            alt={activeCoProfile.shortName}
                            className="w-7 h-7 object-contain rounded border border-slate-200 bg-white shrink-0"
                          />
                        ) : (
                          <div
                            className="w-7 h-7 rounded flex items-center justify-center text-white font-bold text-[9px] shrink-0"
                            style={{ backgroundColor: previewAccent }}
                          >
                            {activeCoProfile.code.slice(0, 4)}
                          </div>
                        ))}
                      <div className="min-w-0 text-[8.5px] text-slate-600 leading-tight">
                        <div className="font-bold text-[7.5px]" style={{ color: previewAccent }}>
                          {isEn ? 'FROM:' : 'PENGIRIM:'}
                        </div>
                        {draft.headerConfig.showLegalName && (
                          <div className="font-bold text-slate-900 text-[9px] truncate">
                            {activeCoProfile.legalName}
                          </div>
                        )}
                        {draft.headerConfig.showAddress && (
                          <div className="line-clamp-2">
                            {activeCoProfile.address || 'Alamat Perusahaan Aktif'}
                          </div>
                        )}
                        {draft.headerConfig.showPhone && activeCoProfile.phone && (
                          <div>Tel: {activeCoProfile.phone}</div>
                        )}
                      </div>
                    </div>
                    {draft.headerConfig.showQrCode && (
                      <QrMatrixSvg
                        value={`${activeCoProfile.code}|${sampleDocNumber}|${selectedDocType}`}
                        sizePx={38}
                      />
                    )}
                  </div>

                  {/* Accent Strip */}
                  <div
                    className="px-2.5 py-1.5 rounded-xs text-white flex items-center justify-between text-[9px] font-bold"
                    style={{ backgroundColor: previewAccent }}
                  >
                    <span style={textBlockCss(typo.titleStyle)}>{sampleDocNumber}</span>
                    <span className="font-mono text-[8px]">{formatDate('2026-12-16')}</span>
                  </div>

                  {/* Ship To Box */}
                  <div className="border border-slate-300 rounded bg-slate-50 p-2 space-y-0.5">
                    <div className="text-[7.5px] font-bold" style={{ color: previewAccent }}>
                      {isEn ? 'SHIP TO:' : 'KEPADA (PENERIMA):'}
                    </div>
                    <div
                      className="text-slate-900 text-[10px]"
                      style={{
                        ...textBlockCss(typo.detailsStyle),
                        fontWeight: 700,
                      }}
                    >
                      {sampleDoc.partnerName}
                    </div>
                    <div className="text-[8.5px] font-mono text-slate-700">
                      Tel: {sampleDoc.partnerPhone}
                    </div>
                    <div
                      className="text-[8.5px] text-slate-700 leading-snug"
                      style={textBlockCss(typo.detailsStyle)}
                    >
                      {sampleDoc.partnerAddress}
                    </div>
                  </div>

                  {/* Expedition & Total Koli */}
                  {(draft.headerConfig.showExpeditionInfo || draft.footerConfig.showTotalKoli) && (
                    <div className="flex items-stretch gap-2">
                      {draft.headerConfig.showExpeditionInfo && (
                        <div className="flex-1 border border-slate-200 rounded p-1.5 text-[8px]">
                          <div className="font-bold text-slate-500 uppercase text-[7px]">
                            {isEn ? 'Courier / Vehicle' : 'Ekspedisi / Armada'}
                          </div>
                          <div className="font-semibold text-slate-900 mt-0.5">
                            {draft.headerConfig.defaultCourierName || 'JNE Cargo / Armada'} ·{' '}
                            {draft.headerConfig.defaultVehiclePlate || 'B 9124 UXY'}
                          </div>
                        </div>
                      )}
                      {draft.footerConfig.showTotalKoli && (
                        <div
                          className="w-20 border rounded p-1.5 text-center bg-emerald-50/70"
                          style={{ borderColor: previewAccent }}
                        >
                          <div
                            className="text-[7px] font-bold uppercase truncate"
                            style={{ color: previewAccent }}
                          >
                            {draft.footerConfig.koliUnitLabel || 'KOLI'}
                          </div>
                          <div className="font-mono font-bold text-xs text-slate-900 mt-0.5">
                            {draft.footerConfig.defaultTotalKoli > 0
                              ? draft.footerConfig.defaultTotalKoli
                              : '6'}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Summary & Notes */}
                  <div className="text-[8px] text-slate-600 space-y-0.5 border-t border-slate-100 pt-1">
                    <div>
                      {SAMPLE_ITEMS_SHARED.length} item: {SAMPLE_ITEMS_SHARED[0].description} (+2 lainnya)
                    </div>
                    {draft.footerConfig.customNotes && (
                      <div
                        className="text-slate-500"
                        style={textBlockCss(typo.footerStyle)}
                      >
                        {draft.footerConfig.customNotes}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              /* STANDARD A4 / A5 / LETTER PREVIEW */
              <div
                className="mx-auto bg-white shadow-md border border-slate-300 text-slate-900 flex flex-col justify-between transition-all"
                style={{
                  width: previewPaperDimensions.width,
                  minHeight: previewPaperDimensions.minHeight,
                  paddingTop: `${Math.round(draft.marginTopMm * 1.4)}px`,
                  paddingRight: `${Math.round(draft.marginRightMm * 1.4)}px`,
                  paddingBottom: `${Math.round(draft.marginBottomMm * 1.4)}px`,
                  paddingLeft: `${Math.round(draft.marginLeftMm * 1.4)}px`,
                }}
              >
                <div>
                  {/* Kop Surat Header */}
                  <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-200">
                    <div className="flex items-start gap-2 min-w-0">
                      {draft.headerConfig.showLogo &&
                        (activeCoProfile.logoUrl ? (
                          <img
                            src={activeCoProfile.logoUrl}
                            alt={activeCoProfile.shortName}
                            className="w-9 h-9 object-contain rounded border border-slate-200 bg-white shrink-0"
                          />
                        ) : (
                          <div
                            className="w-9 h-9 rounded flex items-center justify-center text-white font-bold text-[10px] shrink-0"
                            style={{ backgroundColor: previewAccent }}
                          >
                            {activeCoProfile.code.slice(0, 4)}
                          </div>
                        ))}

                      <div className="min-w-0 text-[8px] text-slate-600 leading-tight space-y-0.5">
                        {draft.headerConfig.showLegalName && (
                          <div className="text-[10px] font-bold text-slate-900 leading-tight">
                            {activeCoProfile.legalName}
                          </div>
                        )}
                        {draft.headerConfig.showAddress && (
                          <div>
                            {activeCoProfile.address ||
                              'Jl. Raya Industri Herbal No. 12, Indonesia'}
                          </div>
                        )}
                        {(draft.headerConfig.showPhone || draft.headerConfig.showEmail) && (
                          <div>
                            {[
                              draft.headerConfig.showPhone
                                ? `Tel: ${activeCoProfile.phone || '(021) 555-0188'}`
                                : null,
                              draft.headerConfig.showEmail
                                ? activeCoProfile.email || 'admin@company.co.id'
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' | ')}
                          </div>
                        )}
                        {(draft.headerConfig.showNpwp || draft.headerConfig.showBpom) && (
                          <div className="font-mono text-[7.5px]">
                            {[
                              draft.headerConfig.showNpwp
                                ? `NPWP: ${activeCoProfile.npwp || '01.234.567.8-000.000'}`
                                : null,
                              draft.headerConfig.showBpom && activeCoProfile.bpomFacilityCode
                                ? `CPOBAB/BPOM: ${activeCoProfile.bpomFacilityCode}`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' | ')}
                          </div>
                        )}
                      </div>
                    </div>

                    {draft.headerConfig.showQrCode && (
                      <QrMatrixSvg
                        value={`${activeCoProfile.code}|${sampleDocNumber}|${selectedDocType}`}
                        sizePx={36}
                      />
                    )}
                  </div>

                  {/* Document Title Block */}
                  <div className="mt-2.5" style={{ textAlign: typo.titleStyle.align }}>
                    <div
                      className="text-slate-900 tracking-tight"
                      style={{
                        fontSize: `${Math.max(9.5, Math.min(14, typo.titleFontSize - 1.5))}px`,
                        ...textBlockCss(typo.titleStyle),
                      }}
                    >
                      {isEn ? sampleDoc.titleEn : sampleDoc.titleId}
                    </div>
                    <div className="text-[8.5px] font-mono text-slate-600 mt-0.5">
                      No.: {sampleDocNumber}
                    </div>
                  </div>

                  {/* Meta 2-Column */}
                  <div
                    className="grid grid-cols-2 gap-2 mt-2.5 text-[8.5px]"
                    style={textBlockCss(typo.detailsStyle)}
                  >
                    <div className="rounded border border-slate-200 bg-slate-50/60 p-2 space-y-0.5">
                      <div className="flex gap-1.5">
                        <span className="text-slate-500 w-14 shrink-0">
                          {isEn ? sampleDoc.partnerTitleEn : sampleDoc.partnerTitleId}:
                        </span>
                        <span className="font-semibold text-slate-900 truncate">
                          {sampleDoc.partnerName}
                        </span>
                      </div>
                      <div className="flex gap-1.5">
                        <span className="text-slate-500 w-14 shrink-0">
                          {isEn ? 'Date' : 'Tanggal'}:
                        </span>
                        <span className="font-mono">{formatDate('2026-12-16')}</span>
                      </div>
                      <div className="flex gap-1.5">
                        <span className="text-slate-500 w-14 shrink-0">Ref. PO:</span>
                        <span className="font-mono">PO-2026-0118</span>
                      </div>
                    </div>

                    <div className="rounded border border-slate-200 bg-slate-50/60 p-2 space-y-0.5">
                      <div className="flex justify-between">
                        <span className="text-slate-500">{isEn ? 'Entity' : 'Entitas'}:</span>
                        <span className="font-mono font-semibold">{activeCoProfile.code}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">{isEn ? 'Paper' : 'Kertas'}:</span>
                        <span className="font-mono">{draft.paperSize}</span>
                      </div>
                      {draft.footerConfig.showPaymentDueDate && (
                        <div className="flex justify-between text-amber-700 font-semibold">
                          <span>{isEn ? 'Due Date' : 'Jatuh Tempo'}:</span>
                          <span className="font-mono">{formatDate('2026-12-30')}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Expedition Info Strip */}
                  {draft.headerConfig.showExpeditionInfo && (
                    <div className="mt-2 px-2 py-1 rounded border border-emerald-200 bg-emerald-50/60 text-[8px] text-slate-700 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>
                        <strong>{isEn ? 'Carrier' : 'Ekspedisi'}:</strong>{' '}
                        {draft.headerConfig.defaultCourierName || 'JNE Cargo'}
                      </span>
                      <span>
                        <strong>{isEn ? 'Plate' : 'Nopol'}:</strong>{' '}
                        {draft.headerConfig.defaultVehiclePlate || 'B 9124 UXY'}
                      </span>
                      <span>
                        <strong>{isEn ? 'Driver' : 'Driver'}:</strong>{' '}
                        {draft.headerConfig.defaultDriverName || 'Budi Santoso'}
                      </span>
                    </div>
                  )}

                  {/* Items Table */}
                  <div className="mt-2.5 border border-slate-200 rounded overflow-hidden">
                    <table
                      className="w-full border-collapse"
                      style={{
                        fontSize: `${Math.max(7, Math.min(10, typo.tableFontSize))}px`,
                      }}
                    >
                      <thead>
                        <tr className="text-white" style={{ backgroundColor: previewAccent }}>
                          {visibleColumns.map((col) => (
                            <th
                              key={col.key}
                              className={`px-1.5 py-1 font-bold ${
                                col.key === 'no' || col.key === 'uom' || col.key === 'expiredDate'
                                  ? 'text-center'
                                  : ['qty', 'unitPrice', 'discount', 'tax', 'subtotal'].includes(col.key)
                                    ? 'text-right'
                                    : 'text-left'
                              }`}
                            >
                              {col.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {SAMPLE_ITEMS_SHARED.map((r, rIdx) => (
                          <tr
                            key={rIdx}
                            className={
                              rIdx % 2 === 1
                                ? 'bg-slate-50/70 border-t border-slate-200'
                                : 'border-t border-slate-200'
                            }
                          >
                            {visibleColumns.map((col) => {
                              let val = '-';
                              if (col.key === 'no') val = r.no;
                              else if (col.key === 'sku') val = r.sku;
                              else if (col.key === 'description') val = r.description;
                              else if (col.key === 'batchNumber') val = r.batchNumber;
                              else if (col.key === 'expiredDate') val = formatDate(r.expiredDate);
                              else if (col.key === 'qty') val = formatQty(r.qty);
                              else if (col.key === 'uom') val = r.uom;
                              else if (col.key === 'unitPrice') val = formatIDR(r.unitPrice);
                              else if (col.key === 'discount') val = r.discount;
                              else if (col.key === 'tax') val = r.tax;
                              else if (col.key === 'subtotal') val = formatIDR(r.subtotal);
                              else if (col.key === 'notes') val = r.notes;

                              const isNum = ['qty', 'unitPrice', 'discount', 'tax', 'subtotal'].includes(
                                col.key
                              );
                              return (
                                <td
                                  key={col.key}
                                  className={`px-1.5 py-1 ${
                                    col.key === 'no' || col.key === 'uom' || col.key === 'expiredDate'
                                      ? 'text-center font-mono'
                                      : isNum
                                        ? 'text-right font-mono tabular-nums'
                                        : 'text-left'
                                  }`}
                                >
                                  {val}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Bottom Summary, Total Koli & Bank */}
                  <div className="mt-2.5 grid grid-cols-12 gap-2 text-[8px]">
                    <div className="col-span-7 space-y-1.5">
                      {draft.footerConfig.showTotalKoli && (
                        <div className="rounded border border-emerald-200 bg-emerald-50/70 px-2 py-1 font-semibold text-slate-800">
                          {isEn ? 'Total Packages' : 'Total Kemasan'} (
                          {draft.footerConfig.koliUnitLabel || 'Koli / Karton'}):{' '}
                          <span className="font-mono font-bold">
                            {draft.footerConfig.defaultTotalKoli > 0
                              ? draft.footerConfig.defaultTotalKoli
                              : '______'}
                          </span>
                        </div>
                      )}

                      {draft.footerConfig.showBankAccount && (
                        <div className="rounded border border-slate-200 bg-slate-50 p-1.5">
                          <div
                            className="text-[7px] font-bold uppercase"
                            style={{ color: previewAccent }}
                          >
                            {isEn ? 'BANK ACCOUNT' : 'REKENING PEMBAYARAN'}
                          </div>
                          <div className="font-bold text-slate-900">{effectivePreviewBankName}</div>
                          <div className="font-mono text-slate-700">
                            {effectivePreviewBankNo} ({effectivePreviewBankHolder})
                          </div>
                        </div>
                      )}

                      {draft.footerConfig.customNotes?.trim() && (
                        <div
                          className="text-slate-600 whitespace-pre-line"
                          style={{
                            fontSize: `${Math.max(7, Math.min(9.5, typo.footerFontSize))}px`,
                            ...textBlockCss(typo.footerStyle),
                          }}
                        >
                          {draft.footerConfig.customNotes}
                        </div>
                      )}
                    </div>

                    <div className="col-span-5">
                      {selectedDocType === 'customer_do' ||
                      selectedDocType === 'internal_do' ||
                      selectedDocType === 'delivery_instruction' ? (
                        <div className="rounded border border-slate-200 bg-slate-50 p-1.5 space-y-0.5">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Total Item:</span>
                            <span className="font-mono font-semibold">
                              {SAMPLE_ITEMS_SHARED.length}
                            </span>
                          </div>
                          <div className="flex justify-between font-bold border-t border-slate-200 pt-0.5">
                            <span>Total Qty:</span>
                            <span className="font-mono" style={{ color: previewAccent }}>
                              {formatQty(sampleQtySum)}
                            </span>
                          </div>
                          {selectedDocType === 'customer_do' && subtotalVisible && (
                            <div className="flex justify-between font-bold border-t border-slate-200 pt-0.5">
                              <span>Total Nilai:</span>
                              <span className="font-mono">{formatIDR(sampleSubtotal)}</span>
                            </div>
                          )}
                        </div>
                      ) : (
                        hasAnyPriceColumnVisible && (
                          <div className="rounded border border-slate-200 bg-slate-50 p-1.5 space-y-0.5">
                            <div className="flex justify-between">
                              <span className="text-slate-500">Subtotal:</span>
                              <span className="font-mono">{formatIDR(sampleSubtotal)}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">PPN 11%:</span>
                              <span className="font-mono">{formatIDR(sampleTax)}</span>
                            </div>
                            <div className="flex justify-between font-bold border-t border-slate-200 pt-0.5">
                              <span>Total:</span>
                              <span className="font-mono" style={{ color: previewAccent }}>
                                {formatIDR(sampleTotal)}
                              </span>
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  {/* Preview Signatures */}
                  {visibleSignatures.length > 0 && (
                    <div
                      className="mt-4 grid gap-2 text-[8px]"
                      style={{
                        gridTemplateColumns: `repeat(${visibleSignatures.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {visibleSignatures.map((sig, sIdx) => (
                        <div key={sIdx} className="px-1">
                          <div
                            className="text-slate-700"
                            style={textBlockCss(typo.signatureStyle)}
                          >
                            {sig.label}
                          </div>
                          <div className="h-7 border-b border-slate-400 mx-1" />
                          <div
                            className="text-[7px] text-slate-400 mt-0.5"
                            style={{ textAlign: typo.signatureStyle.align }}
                          >
                            {isEn ? '( Name & Date )' : '( Nama & Tanggal )'}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Preview Footer + QR */}
                <div className="mt-3 pt-1.5 border-t border-slate-200 flex items-center justify-between text-[7.5px] text-slate-400">
                  <span>
                    {activeCoProfile.legalName} · {sampleDocNumber}
                  </span>
                  {draft.footerConfig.showPageNumber && (
                    <span>{isEn ? 'Page 1 of 1' : 'Halaman 1 dari 1'}</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Actions matching reference screenshot */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={!dirty || saving || resetting}
              onClick={handleCancelChanges}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded disabled:opacity-50"
            >
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button
              type="button"
              disabled={!canEdit || loading || saving || resetting}
              onClick={() => void handleResetDefault()}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1 disabled:opacity-50"
            >
              {resetting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5" />
              )}
              <span>Reset Default</span>
            </button>
          </div>
        </div>
      </div>

      {/* Test PDF Preview Modal */}
      {testPreviewModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-5"
          onClick={() => {
            URL.revokeObjectURL(testPreviewModal.blobUrl);
            setTestPreviewModal(null);
          }}
        >
          <div
            className="bg-white rounded-md shadow-2xl border border-slate-200 w-full max-w-4xl h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  {t('print.testPreviewTitle')} — {activeCoProfile.code}
                </h3>
                <p className="text-[11px] font-mono text-slate-500 truncate">
                  {testPreviewModal.filename}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-white border border-slate-300 rounded text-slate-700">
                  <span className="text-[11px] font-medium text-slate-500">
                    {t('print.docLangShort')}
                  </span>
                  <select
                    value={testDocLang}
                    disabled={testingPdf}
                    onChange={(e) => {
                      const nextLang: PreferenceLanguage = e.target.value === 'en' ? 'en' : 'id';
                      setTestDocLang(nextLang);
                      void handleTestPdf(nextLang);
                    }}
                    aria-label={t('print.docLangLabel')}
                    className="bg-transparent text-xs font-semibold text-slate-900 focus:outline-none cursor-pointer"
                  >
                    <option value="id">{t('print.docLangId')}</option>
                    <option value="en">{t('print.docLangEn')}</option>
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    triggerPdfBlobDownload(testPreviewModal.blob, testPreviewModal.filename)
                  }
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('print.downloadPdf')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const win = testIframeRef.current?.contentWindow;
                    if (win) {
                      win.focus();
                      win.print();
                    }
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5"
                  style={{ backgroundColor: previewAccent }}
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t('print.printNow')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(testPreviewModal.blobUrl);
                    setTestPreviewModal(null);
                  }}
                  className="p-1.5 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-200/70"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-200/70 p-2 sm:p-3 overflow-hidden">
              <iframe
                ref={testIframeRef}
                src={testPreviewModal.blobUrl}
                title={testPreviewModal.filename}
                className="w-full h-full bg-white rounded border border-slate-300"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
