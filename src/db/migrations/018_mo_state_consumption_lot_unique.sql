-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - MO STATE, BOM CONSUMPTION & UNIQUE LOT (018)
-- Tahap 2 Odoo 19 Alignment:
-- 1) manufacturing_orders.state ('draft'|'confirmed'|'progress'|'to_close'|'done'|'cancel')
--    computed from stage + mo_workorders (preserves legacy stage column verbatim).
-- 2) boms.consumption ('flexible'|'warning'|'strict') default 'flexible'.
-- 3) Unique batch_lot_number per company on manufacturing_orders.
-- Idempotent & non-destructive migration (preserves historical rows & RLS).
-- ============================================================================

BEGIN;

-- 1. manufacturing_orders.state (derived from stage & mo_workorders)
ALTER TABLE manufacturing_orders
  ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT 'confirmed';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_manufacturing_orders_state'
      AND conrelid = 'manufacturing_orders'::regclass
  ) THEN
    ALTER TABLE manufacturing_orders
      ADD CONSTRAINT chk_manufacturing_orders_state
      CHECK (state IN ('draft', 'confirmed', 'progress', 'to_close', 'done', 'cancel'));
  END IF;
END $$;

-- 2. boms.consumption ('flexible' | 'warning' | 'strict')
ALTER TABLE boms
  ADD COLUMN IF NOT EXISTS consumption TEXT NOT NULL DEFAULT 'flexible';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_boms_consumption'
      AND conrelid = 'boms'::regclass
  ) THEN
    ALTER TABLE boms
      ADD CONSTRAINT chk_boms_consumption
      CHECK (consumption IN ('flexible', 'warning', 'strict'));
  END IF;
END $$;

-- 3. Backfill manufacturing_orders.state from existing stage + mo_workorders
UPDATE manufacturing_orders mo
SET state = CASE
  WHEN mo.stage = 'cancelled' THEN 'cancel'
  WHEN mo.stage = 'done' THEN 'done'
  WHEN mo.stage = 'draft' THEN 'draft'
  WHEN mo.stage = 'qc_passed' THEN 'to_close'
  WHEN EXISTS (
    SELECT 1 FROM mo_workorders mw
    WHERE mw.mo_id = mo.id AND mw.state <> 'cancel'
  ) AND NOT EXISTS (
    SELECT 1 FROM mo_workorders mw
    WHERE mw.mo_id = mo.id AND mw.state <> 'cancel' AND mw.state <> 'done'
  ) THEN 'to_close'
  WHEN EXISTS (
    SELECT 1 FROM mo_workorders mw
    WHERE mw.mo_id = mo.id AND mw.state IN ('progress', 'done')
  ) THEN 'progress'
  WHEN mo.stage IN ('weighing_mixing', 'filling_packaging') THEN 'progress'
  ELSE 'confirmed'
END;

CREATE INDEX IF NOT EXISTS idx_mo_company_state
  ON manufacturing_orders (company_id, state);

-- 4. Safely deduplicate any pre-existing duplicate (company_id, batch_lot_number)
--    before creating the unique index (non-destructive: keeps first row intact).
WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY company_id, batch_lot_number
      ORDER BY id ASC
    ) AS rn
  FROM manufacturing_orders
  WHERE company_id IS NOT NULL
    AND batch_lot_number IS NOT NULL
    AND btrim(batch_lot_number) <> ''
)
UPDATE manufacturing_orders mo
SET batch_lot_number = mo.batch_lot_number || '-DUP-' || mo.id::text
FROM ranked r
WHERE mo.id = r.id
  AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mo_company_batch_lot_uq
  ON manufacturing_orders (company_id, batch_lot_number)
  WHERE company_id IS NOT NULL AND btrim(batch_lot_number) <> '';

-- 5. Preserve multi-company RLS on manufacturing_orders & boms
ALTER TABLE manufacturing_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE boms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_mo_select ON manufacturing_orders;
CREATE POLICY rls_mo_select ON manufacturing_orders FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR owner_company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_mo_insert ON manufacturing_orders;
CREATE POLICY rls_mo_insert ON manufacturing_orders FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_mo_update ON manufacturing_orders;
CREATE POLICY rls_mo_update ON manufacturing_orders FOR UPDATE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  )
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_mo_delete ON manufacturing_orders;
CREATE POLICY rls_mo_delete ON manufacturing_orders FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

COMMIT;
