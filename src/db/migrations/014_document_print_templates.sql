-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL & TRADING
-- Migration 014: Configurable Document Print Templates per Company
-- Non-destructive, idempotent, strict multi-company RLS isolation
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS document_print_templates (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT 'Default',
  is_default BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  paper_size TEXT NOT NULL DEFAULT 'A4',
  orientation TEXT NOT NULL DEFAULT 'portrait',
  margin_top_mm INTEGER NOT NULL DEFAULT 14,
  margin_right_mm INTEGER NOT NULL DEFAULT 14,
  margin_bottom_mm INTEGER NOT NULL DEFAULT 18,
  margin_left_mm INTEGER NOT NULL DEFAULT 14,
  header_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  footer_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  table_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  signature_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  updated_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT document_print_templates_doc_type_chk CHECK (
    document_type IN (
      'sales_order',
      'delivery_instruction',
      'internal_do',
      'customer_do',
      'invoice',
      'vendor_bill'
    )
  ),
  CONSTRAINT document_print_templates_paper_size_chk CHECK (
    paper_size IN ('A4', 'Letter')
  ),
  CONSTRAINT document_print_templates_orientation_chk CHECK (
    orientation IN ('portrait', 'landscape')
  ),
  CONSTRAINT document_print_templates_company_doc_name_uq UNIQUE (company_id, document_type, name)
);

CREATE INDEX IF NOT EXISTS idx_document_print_templates_company_doc
  ON document_print_templates(company_id, document_type);

ALTER TABLE document_print_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_document_print_templates_company ON document_print_templates;
CREATE POLICY rls_document_print_templates_company ON document_print_templates
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

-- Seed default templates idempotently for every existing company
WITH template_defaults(document_type, header_config, footer_config, table_config, signature_config) AS (
  VALUES
    (
      'sales_order',
      '{"showLogo":true,"showLegalName":true,"showAddress":true,"showPhone":true,"showEmail":true,"showNpwp":true,"showBpom":true}'::jsonb,
      '{"showBankAccount":false,"customNotes":"","showPageNumber":true}'::jsonb,
      '{"columns":[{"key":"no","label":"No","visible":true},{"key":"description","label":"Produk / Deskripsi","visible":true},{"key":"qty","label":"Qty","visible":true},{"key":"unitPrice","label":"Harga Satuan","visible":true},{"key":"tax","label":"Pajak","visible":true},{"key":"subtotal","label":"Subtotal","visible":true}]}'::jsonb,
      '{"columns":[{"label":"Disetujui Oleh (Sales / Manajemen)","visible":true},{"label":"Persetujuan Pelanggan","visible":true}]}'::jsonb
    ),
    (
      'delivery_instruction',
      '{"showLogo":true,"showLegalName":true,"showAddress":true,"showPhone":true,"showEmail":true,"showNpwp":true,"showBpom":true}'::jsonb,
      '{"showBankAccount":false,"customNotes":"","showPageNumber":true}'::jsonb,
      '{"columns":[{"key":"no","label":"No","visible":true},{"key":"sku","label":"SKU","visible":true},{"key":"product","label":"Nama Produk","visible":true},{"key":"prefBatch","label":"Pref. Batch","visible":true},{"key":"qtyInstructed","label":"Instruksi","visible":true},{"key":"qtyFulfilled","label":"Terpenuhi","visible":true}]}'::jsonb,
      '{"columns":[{"label":"Diterbitkan Oleh (Sales / PPIC)","visible":true},{"label":"Diterima Oleh (Gudang FG SHI)","visible":true}]}'::jsonb
    ),
    (
      'internal_do',
      '{"showLogo":true,"showLegalName":true,"showAddress":true,"showPhone":true,"showEmail":true,"showNpwp":true,"showBpom":true}'::jsonb,
      '{"showBankAccount":false,"customNotes":"","showPageNumber":true}'::jsonb,
      '{"columns":[{"key":"no","label":"No","visible":true},{"key":"product","label":"Produk (SKU & Nama)","visible":true},{"key":"batch","label":"Batch","visible":true},{"key":"expiry","label":"Exp. Date","visible":true},{"key":"location","label":"Lokasi","visible":true},{"key":"planned","label":"Rencana","visible":true},{"key":"actual","label":"Aktual","visible":true}]}'::jsonb,
      '{"columns":[{"label":"Picker / Admin Gudang FG","visible":true},{"label":"Kepala Gudang SHI","visible":true},{"label":"Serah Terima / Ekspedisi","visible":true}]}'::jsonb
    ),
    (
      'customer_do',
      '{"showLogo":true,"showLegalName":true,"showAddress":true,"showPhone":true,"showEmail":true,"showNpwp":true,"showBpom":true}'::jsonb,
      '{"showBankAccount":false,"customNotes":"","showPageNumber":true}'::jsonb,
      '{"columns":[{"key":"no","label":"No","visible":true},{"key":"sku","label":"SKU","visible":true},{"key":"product","label":"Nama Barang / Produk","visible":true},{"key":"batch","label":"No. Batch / Lot","visible":true},{"key":"qty","label":"Qty Kirim","visible":true},{"key":"uom","label":"Satuan","visible":true},{"key":"unitPrice","label":"Harga Satuan","visible":false},{"key":"subtotal","label":"Total Harga","visible":false}]}'::jsonb,
      '{"columns":[{"label":"Pengirim (Trading)","visible":true},{"label":"Pengemudi / Ekspedisi","visible":true},{"label":"Penerima (Customer)","visible":true}]}'::jsonb
    ),
    (
      'invoice',
      '{"showLogo":true,"showLegalName":true,"showAddress":true,"showPhone":true,"showEmail":true,"showNpwp":true,"showBpom":true}'::jsonb,
      '{"showBankAccount":true,"customNotes":"","showPageNumber":true}'::jsonb,
      '{"columns":[{"key":"no","label":"No","visible":true},{"key":"description","label":"Deskripsi Item / Jasa","visible":true},{"key":"qty","label":"Qty","visible":true},{"key":"unitPrice","label":"Harga Satuan","visible":true},{"key":"tax","label":"Pajak","visible":true},{"key":"subtotal","label":"Subtotal","visible":true}]}'::jsonb,
      '{"columns":[{"label":"Hormat Kami (Finance)","visible":true},{"label":"Penerima / Pelanggan","visible":true}]}'::jsonb
    ),
    (
      'vendor_bill',
      '{"showLogo":true,"showLegalName":true,"showAddress":true,"showPhone":true,"showEmail":true,"showNpwp":true,"showBpom":true}'::jsonb,
      '{"showBankAccount":false,"customNotes":"","showPageNumber":true}'::jsonb,
      '{"columns":[{"key":"no","label":"No","visible":true},{"key":"description","label":"Deskripsi Item / Jasa","visible":true},{"key":"qty","label":"Qty","visible":true},{"key":"unitPrice","label":"Harga Satuan","visible":true},{"key":"tax","label":"Pajak","visible":true},{"key":"subtotal","label":"Subtotal","visible":true}]}'::jsonb,
      '{"columns":[{"label":"Dibuat Oleh (Purchasing / Admin)","visible":true},{"label":"Disetujui (Finance)","visible":true}]}'::jsonb
    )
)
INSERT INTO document_print_templates (
  company_id,
  document_type,
  name,
  is_default,
  is_active,
  paper_size,
  orientation,
  margin_top_mm,
  margin_right_mm,
  margin_bottom_mm,
  margin_left_mm,
  header_config,
  footer_config,
  table_config,
  signature_config
)
SELECT
  c.id,
  td.document_type,
  'Default',
  true,
  true,
  'A4',
  'portrait',
  14,
  14,
  18,
  14,
  td.header_config,
  td.footer_config,
  td.table_config,
  td.signature_config
FROM companies c
CROSS JOIN template_defaults td
ON CONFLICT (company_id, document_type, name) DO NOTHING;

COMMIT;
