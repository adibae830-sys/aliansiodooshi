-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL & TRADING
-- Migration 015: Extend Document Print Templates (A5, Label 100x100mm, New Docs)
-- Non-destructive & idempotent: safe to run on existing databases with 014
-- ============================================================================

BEGIN;

ALTER TABLE document_print_templates
  DROP CONSTRAINT IF EXISTS document_print_templates_doc_type_chk;

ALTER TABLE document_print_templates
  ADD CONSTRAINT document_print_templates_doc_type_chk CHECK (
    document_type IN (
      'sales_order',
      'purchase_order',
      'delivery_instruction',
      'internal_do',
      'customer_do',
      'invoice',
      'vendor_bill',
      'payment_receipt',
      'shipping_label'
    )
  );

ALTER TABLE document_print_templates
  DROP CONSTRAINT IF EXISTS document_print_templates_paper_size_chk;

ALTER TABLE document_print_templates
  ADD CONSTRAINT document_print_templates_paper_size_chk CHECK (
    paper_size IN ('A4', 'A5', 'Letter', 'Label_100x100')
  );

WITH new_template_defaults(document_type, paper_size, margin_top, margin_right, margin_bottom, margin_left, header_config, footer_config, table_config, signature_config) AS (
  VALUES
    (
      'purchase_order', 'A4', 14, 14, 18, 14,
      '{"showLogo":true,"showLegalName":true,"showAddress":true,"showPhone":true,"showEmail":true,"showNpwp":true,"showBpom":true,"showQrCode":true,"showExpeditionInfo":false}'::jsonb,
      '{"showBankAccount":false,"showPaymentDueDate":false,"showTotalKoli":false,"customNotes":"","showPageNumber":true}'::jsonb,
      '{"repeatHeaderOnEveryPage":true,"columns":[{"key":"no","label":"No","visible":true},{"key":"sku","label":"Kode SKU","visible":true},{"key":"description","label":"Nama Produk / Deskripsi","visible":true},{"key":"batchNumber","label":"No. Batch","visible":false},{"key":"expiredDate","label":"Exp. Date","visible":false},{"key":"qty","label":"Qty","visible":true},{"key":"uom","label":"Satuan","visible":true},{"key":"unitPrice","label":"Harga Satuan","visible":true},{"key":"discount","label":"Diskon","visible":true},{"key":"tax","label":"Pajak","visible":true},{"key":"subtotal","label":"Subtotal","visible":true},{"key":"notes","label":"Keterangan","visible":false}]}'::jsonb,
      '{"enabled":true,"columns":[{"label":"Dibuat Oleh (Purchasing)","visible":true},{"label":"Disetujui (Manajemen)","visible":true},{"label":"Konfirmasi Supplier","visible":true}]}'::jsonb
    ),
    (
      'payment_receipt', 'A4', 14, 14, 18, 14,
      '{"showLogo":true,"showLegalName":true,"showAddress":true,"showPhone":true,"showEmail":true,"showNpwp":true,"showBpom":true,"showQrCode":true,"showExpeditionInfo":false}'::jsonb,
      '{"showBankAccount":true,"showPaymentDueDate":false,"showTotalKoli":false,"customNotes":"","showPageNumber":true}'::jsonb,
      '{"repeatHeaderOnEveryPage":true,"columns":[{"key":"no","label":"No","visible":true},{"key":"sku","label":"Kode SKU","visible":true},{"key":"description","label":"Nama Produk / Deskripsi","visible":true},{"key":"batchNumber","label":"No. Batch","visible":false},{"key":"expiredDate","label":"Exp. Date","visible":false},{"key":"qty","label":"Qty","visible":true},{"key":"uom","label":"Satuan","visible":true},{"key":"unitPrice","label":"Harga Satuan","visible":true},{"key":"discount","label":"Diskon","visible":true},{"key":"tax","label":"Pajak","visible":true},{"key":"subtotal","label":"Subtotal","visible":true},{"key":"notes","label":"Keterangan","visible":false}]}'::jsonb,
      '{"enabled":true,"columns":[{"label":"Diterima / Dibayarkan Oleh","visible":true},{"label":"Kasir / Finance","visible":true}]}'::jsonb
    ),
    (
      'shipping_label', 'Label_100x100', 5, 5, 5, 5,
      '{"showLogo":true,"showLegalName":true,"showAddress":true,"showPhone":true,"showEmail":false,"showNpwp":false,"showBpom":false,"showQrCode":true,"showExpeditionInfo":true}'::jsonb,
      '{"showBankAccount":false,"showPaymentDueDate":false,"showTotalKoli":true,"customNotes":"Barang mudah pecah / simpan di tempat sejuk dan kering.","showPageNumber":false}'::jsonb,
      '{"repeatHeaderOnEveryPage":true,"columns":[{"key":"no","label":"No","visible":true},{"key":"sku","label":"Kode SKU","visible":true},{"key":"description","label":"Nama Produk / Deskripsi","visible":true},{"key":"batchNumber","label":"No. Batch","visible":true},{"key":"expiredDate","label":"Exp. Date","visible":true},{"key":"qty","label":"Qty","visible":true},{"key":"uom","label":"Satuan","visible":true},{"key":"unitPrice","label":"Harga Satuan","visible":false},{"key":"discount","label":"Diskon","visible":false},{"key":"tax","label":"Pajak","visible":false},{"key":"subtotal","label":"Subtotal","visible":false},{"key":"notes","label":"Keterangan","visible":true}]}'::jsonb,
      '{"enabled":false,"columns":[{"label":"Petugas Packing","visible":false},{"label":"Kurir / Ekspedisi","visible":false}]}'::jsonb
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
  td.paper_size,
  'portrait',
  td.margin_top,
  td.margin_right,
  td.margin_bottom,
  td.margin_left,
  td.header_config,
  td.footer_config,
  td.table_config,
  td.signature_config
FROM companies c
CROSS JOIN new_template_defaults td
ON CONFLICT (company_id, document_type, name) DO NOTHING;

COMMIT;
