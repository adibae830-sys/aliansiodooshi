-- ============================================================================
-- KOREKSI DATA MANUAL: Lokasi Konsumsi Bahan Repair Order (line_type = 'add')
-- ============================================================================
-- PERINGATAN:
--   - File ini TIDAK dijalankan otomatis oleh migrasi maupun bootstrap.
--   - Jalankan secara MANUAL di Supabase SQL Editor (atau psql).
--   - Skrip ini TIDAK mengubah stock_lots, qty_on_hand, maupun kuantitas apa pun.
--   - Skrip ini TIDAK menambah baris di warehouse_locations dan TIDAK membuat
--     tabel/kolom baru.
--   - Pergerakan unit utama (repair_orders.product_stock_move_id) dan baris
--     remove/recycle TIDAK disentuh.
--   - Idempotent: aman bila dijalankan ulang.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- BAGIAN 1: DRY-RUN (SELECT) — jalankan dulu untuk memeriksa semua RO terdampak
-- ----------------------------------------------------------------------------

-- 1a. Ringkasan jumlah baris per Repair Order
SELECT
  ro.repair_number,
  ro.state,
  COUNT(*) AS affected_add_lines
FROM repair_orders ro
JOIN repair_order_lines rol ON rol.repair_order_id = ro.id
LEFT JOIN stock_moves sm ON sm.id = rol.stock_move_id
WHERE rol.line_type = 'add'
  AND (
    rol.dest_location IS DISTINCT FROM 'Repair/Consumed'
    OR (
      sm.id IS NOT NULL
      AND sm.id IS DISTINCT FROM ro.product_stock_move_id
      AND (
        sm.to_location IS DISTINCT FROM 'Repair/Consumed'
        OR sm.stock_status IS DISTINCT FROM 'consumed'
      )
    )
  )
GROUP BY ro.repair_number, ro.state
ORDER BY ro.repair_number;

-- 1b. Detail baris yang akan dikoreksi
SELECT
  ro.repair_number,
  rol.id AS line_id,
  rol.line_type,
  p.name AS product_name,
  rol.qty_demand,
  rol.qty_done,
  rol.dest_location AS line_dest_now,
  sm.id AS move_id,
  sm.from_location,
  sm.to_location AS move_to_now,
  sm.stock_status AS move_status_now
FROM repair_orders ro
JOIN repair_order_lines rol ON rol.repair_order_id = ro.id
JOIN products p ON p.id = rol.product_id
LEFT JOIN stock_moves sm ON sm.id = rol.stock_move_id
WHERE rol.line_type = 'add'
  AND (
    rol.dest_location IS DISTINCT FROM 'Repair/Consumed'
    OR (
      sm.id IS NOT NULL
      AND sm.id IS DISTINCT FROM ro.product_stock_move_id
      AND (
        sm.to_location IS DISTINCT FROM 'Repair/Consumed'
        OR sm.stock_status IS DISTINCT FROM 'consumed'
      )
    )
  )
ORDER BY ro.repair_number, rol.id;

-- ----------------------------------------------------------------------------
-- BAGIAN 2: UPDATE (TRANSAKSI + IDEMPOTENT + HITUNGAN BARIS)
-- Jalankan bagian ini HANYA setelah hasil DRY-RUN di atas diverifikasi.
-- ----------------------------------------------------------------------------

BEGIN;

DO $$
DECLARE
  v_moves_updated INTEGER := 0;
  v_lines_updated INTEGER := 0;
BEGIN
  UPDATE stock_moves sm
  SET
    to_location = 'Repair/Consumed',
    stock_status = 'consumed',
    notes = CASE
      WHEN COALESCE(sm.notes, '') LIKE '%[koreksi lokasi konsumsi]%' THEN sm.notes
      ELSE COALESCE(sm.notes, '') || ' [koreksi lokasi konsumsi]'
    END
  FROM repair_order_lines rol
  JOIN repair_orders ro ON ro.id = rol.repair_order_id
  WHERE sm.id = rol.stock_move_id
    AND rol.line_type = 'add'
    AND sm.id IS DISTINCT FROM ro.product_stock_move_id
    AND (
      sm.to_location IS DISTINCT FROM 'Repair/Consumed'
      OR sm.stock_status IS DISTINCT FROM 'consumed'
    );
  GET DIAGNOSTICS v_moves_updated = ROW_COUNT;

  UPDATE repair_order_lines rol
  SET dest_location = 'Repair/Consumed'
  WHERE rol.line_type = 'add'
    AND rol.dest_location IS DISTINCT FROM 'Repair/Consumed';
  GET DIAGNOSTICS v_lines_updated = ROW_COUNT;

  RAISE NOTICE 'Koreksi selesai: % baris stock_moves dan % baris repair_order_lines diperbarui ke Repair/Consumed (tanpa mengubah stock_lots).',
    v_moves_updated, v_lines_updated;
END $$;

-- ----------------------------------------------------------------------------
-- BAGIAN 3: VERIFIKASI SETELAH UPDATE (harus mengembalikan 0 baris)
-- ----------------------------------------------------------------------------

SELECT
  ro.repair_number,
  rol.id AS line_id,
  rol.dest_location,
  sm.id AS move_id,
  sm.to_location,
  sm.stock_status
FROM repair_orders ro
JOIN repair_order_lines rol ON rol.repair_order_id = ro.id
LEFT JOIN stock_moves sm ON sm.id = rol.stock_move_id
WHERE rol.line_type = 'add'
  AND (
    rol.dest_location IS DISTINCT FROM 'Repair/Consumed'
    OR (
      sm.id IS NOT NULL
      AND sm.id IS DISTINCT FROM ro.product_stock_move_id
      AND (
        sm.to_location IS DISTINCT FROM 'Repair/Consumed'
        OR sm.stock_status IS DISTINCT FROM 'consumed'
      )
    )
  )
ORDER BY ro.repair_number, rol.id;

COMMIT;
