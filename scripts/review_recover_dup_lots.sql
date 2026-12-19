-- ============================================================================
-- REVIEW SCRIPT (READ-ONLY) — PEMULIHAN NOMOR LOT DUPLIKAT LAMA (%-DUP-%)
-- ============================================================================
-- PERINGATAN:
--   * Skrip ini SENGAJA TIDAK dijalankan otomatis oleh aplikasi.
--   * Gunakan query SELECT di bawah untuk meninjau semua Manufacturing Order
--     yang sebelumnya diubah menjadi '<LOT>-DUP-<ID>' oleh migrasi 018.
--   * Setelah Anda memastikan usulan nomor lot asli aman (tidak bentrok
--     dengan produk lain), barulah jalankan UPDATE secara manual sesuai
--     keputusan tim produksi/QA.
-- ============================================================================

SELECT
  mo.id AS mo_id,
  mo.company_id,
  mo.mo_number,
  mo.product_id,
  p.sku AS product_sku,
  p.name AS product_name,
  mo.batch_lot_number AS current_lot_with_dup,
  regexp_replace(mo.batch_lot_number, '-DUP-[0-9]+$', '') AS proposed_original_lot,
  mo.stage,
  mo.expiry_date,
  EXISTS (
    SELECT 1
    FROM manufacturing_orders other
    WHERE other.company_id = mo.company_id
      AND other.id <> mo.id
      AND other.product_id <> mo.product_id
      AND upper(btrim(other.batch_lot_number)) = upper(btrim(regexp_replace(mo.batch_lot_number, '-DUP-[0-9]+$', '')))
  ) AS conflict_with_different_product,
  (
    SELECT string_agg(other.mo_number || ' (produk_id=' || other.product_id || ')', ', ' ORDER BY other.id)
    FROM manufacturing_orders other
    WHERE other.company_id = mo.company_id
      AND other.id <> mo.id
      AND upper(btrim(other.batch_lot_number)) = upper(btrim(regexp_replace(mo.batch_lot_number, '-DUP-[0-9]+$', '')))
  ) AS other_mos_using_proposed_lot
FROM manufacturing_orders mo
LEFT JOIN products p ON p.id = mo.product_id
WHERE mo.batch_lot_number LIKE '%-DUP-%'
ORDER BY mo.company_id ASC, mo.product_id ASC, mo.id ASC;

-- ============================================================================
-- CONTOH UPDATE MANUAL (DIKOMENTARI — JANGAN JALANKAN SEBELUM DIVERIFIKASI)
-- ============================================================================
-- BEGIN;
-- UPDATE manufacturing_orders mo
-- SET batch_lot_number = regexp_replace(mo.batch_lot_number, '-DUP-[0-9]+$', '')
-- WHERE mo.id = <ISI_MO_ID_YANG_SUDAH_DISETUJUI>
--   AND mo.batch_lot_number LIKE '%-DUP-%';
-- COMMIT;
