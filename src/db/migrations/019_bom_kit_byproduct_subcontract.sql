-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - BOM KIT, BYPRODUCT, SUBCONTRACT (019)
-- Tahap 3 Odoo 19 Alignment:
-- 1) boms.bom_type ('manufacture' | 'kit' | 'subcontract') + boms.subcontract_vendor_id
--    and backfill from legacy boms.notes (e.g. "Jenis BoM: kit" / "subcontract").
-- 2) bom_lines.alternative_group for interchangeable components during picking.
-- 3) bom_byproducts (bom_id, product_id, qty_per_batch, cost_share_pct <= 100).
-- 4) bom_change_log (who, when, field_name, old_value, new_value, summary).
-- Idempotent & non-destructive migration with multi-company RLS.
-- ============================================================================

BEGIN;

-- 1. boms.bom_type & boms.subcontract_vendor_id
ALTER TABLE boms
  ADD COLUMN IF NOT EXISTS bom_type TEXT NOT NULL DEFAULT 'manufacture';

ALTER TABLE boms
  ADD COLUMN IF NOT EXISTS subcontract_vendor_id INTEGER REFERENCES partners(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_boms_bom_type'
      AND conrelid = 'boms'::regclass
  ) THEN
    ALTER TABLE boms
      ADD CONSTRAINT chk_boms_bom_type
      CHECK (bom_type IN ('manufacture', 'kit', 'subcontract'));
  END IF;
END $$;

-- Migrate legacy BoM type previously stored inside notes
UPDATE boms
SET bom_type = CASE
  WHEN LOWER(COALESCE(notes, '')) ~ '(jenis\s*bom\s*:\s*subcontract|bom\s*type\s*:\s*subcontract|\bsubkontrak\b|\bsubcontract\b)'
    THEN 'subcontract'
  WHEN LOWER(COALESCE(notes, '')) ~ '(jenis\s*bom\s*:\s*kit|bom\s*type\s*:\s*kit|\bphantom\b|\bkit\b)'
    THEN 'kit'
  ELSE bom_type
END
WHERE bom_type = 'manufacture'
  AND notes IS NOT NULL
  AND LOWER(notes) ~ '(jenis\s*bom|bom\s*type|subkontrak|subcontract|phantom|\bkit\b)';

CREATE INDEX IF NOT EXISTS idx_boms_company_type
  ON boms (company_id, bom_type);

-- 2. bom_lines.alternative_group
ALTER TABLE bom_lines
  ADD COLUMN IF NOT EXISTS alternative_group TEXT;

CREATE INDEX IF NOT EXISTS idx_bom_lines_bom_alt_group
  ON bom_lines (bom_id, alternative_group);

-- 3. bom_byproducts
CREATE TABLE IF NOT EXISTS bom_byproducts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  bom_id INTEGER NOT NULL REFERENCES boms(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  qty_per_batch NUMERIC(12, 3) NOT NULL DEFAULT '1.000',
  cost_share_pct NUMERIC(5, 2) NOT NULL DEFAULT '0.00',
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_bom_byproducts_cost_share'
      AND conrelid = 'bom_byproducts'::regclass
  ) THEN
    ALTER TABLE bom_byproducts
      ADD CONSTRAINT chk_bom_byproducts_cost_share
      CHECK (cost_share_pct >= 0 AND cost_share_pct <= 100);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_bom_byproducts_bom
  ON bom_byproducts (bom_id, id);
CREATE INDEX IF NOT EXISTS idx_bom_byproducts_company
  ON bom_byproducts (company_id, bom_id);

-- 4. bom_change_log
CREATE TABLE IF NOT EXISTS bom_change_log (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  bom_id INTEGER NOT NULL REFERENCES boms(id) ON DELETE CASCADE,
  changed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  changed_by_name TEXT,
  changed_at TIMESTAMP NOT NULL DEFAULT NOW(),
  field_name TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT,
  summary TEXT
);

CREATE INDEX IF NOT EXISTS idx_bom_change_log_bom
  ON bom_change_log (bom_id, changed_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_bom_change_log_company
  ON bom_change_log (company_id, changed_at DESC);

-- 5. MULTI-COMPANY RLS POLICIES
ALTER TABLE bom_byproducts ENABLE ROW LEVEL SECURITY;
ALTER TABLE bom_change_log ENABLE ROW LEVEL SECURITY;

-- 5A. bom_byproducts
DROP POLICY IF EXISTS rls_bom_byproducts_select ON bom_byproducts;
CREATE POLICY rls_bom_byproducts_select ON bom_byproducts FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR EXISTS (
      SELECT 1 FROM boms b
      WHERE b.id = bom_byproducts.bom_id
        AND (
          b.company_id IS NULL
          OR b.is_shared = true
          OR b.company_id = ANY(app_selected_company_ids())
        )
    )
  );

DROP POLICY IF EXISTS rls_bom_byproducts_insert ON bom_byproducts;
CREATE POLICY rls_bom_byproducts_insert ON bom_byproducts FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_bom_byproducts_update ON bom_byproducts;
CREATE POLICY rls_bom_byproducts_update ON bom_byproducts FOR UPDATE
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

DROP POLICY IF EXISTS rls_bom_byproducts_delete ON bom_byproducts;
CREATE POLICY rls_bom_byproducts_delete ON bom_byproducts FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

-- 5B. bom_change_log
DROP POLICY IF EXISTS rls_bom_change_log_select ON bom_change_log;
CREATE POLICY rls_bom_change_log_select ON bom_change_log FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR EXISTS (
      SELECT 1 FROM boms b
      WHERE b.id = bom_change_log.bom_id
        AND (
          b.company_id IS NULL
          OR b.is_shared = true
          OR b.company_id = ANY(app_selected_company_ids())
        )
    )
  );

DROP POLICY IF EXISTS rls_bom_change_log_insert ON bom_change_log;
CREATE POLICY rls_bom_change_log_insert ON bom_change_log FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_bom_change_log_update ON bom_change_log;
CREATE POLICY rls_bom_change_log_update ON bom_change_log FOR UPDATE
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

DROP POLICY IF EXISTS rls_bom_change_log_delete ON bom_change_log;
CREATE POLICY rls_bom_change_log_delete ON bom_change_log FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

COMMIT;
