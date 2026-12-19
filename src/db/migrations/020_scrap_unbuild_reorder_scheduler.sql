-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - SCRAP, UNBUILD, REORDER SCHEDULER (020)
-- Tahap 4 Odoo 19 Alignment:
-- 1) stock_scraps: real scrap documents linked to stock_lots & stock_moves.
-- 2) mo_unbuilds: real unbuild/disassembly documents reversing FG -> RM lots.
-- 3) reorder_rules: per-product (min_qty, max_qty, lead_time_days, action_type)
--    for the simple "Jalankan Scheduler" replenishment runner.
-- Idempotent & non-destructive migration with multi-company RLS.
-- ============================================================================

BEGIN;

-- 1. stock_scraps
CREATE TABLE IF NOT EXISTS stock_scraps (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  scrap_number TEXT NOT NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  lot_id INTEGER REFERENCES stock_lots(id) ON DELETE SET NULL,
  lot_number TEXT,
  mo_id INTEGER REFERENCES manufacturing_orders(id) ON DELETE SET NULL,
  qty NUMERIC(12, 3) NOT NULL CHECK (qty > 0),
  source_location TEXT NOT NULL DEFAULT 'WH-SHI/RM',
  scrap_location TEXT NOT NULL DEFAULT 'WH-SHI/Scrap',
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'done' CHECK (status IN ('draft', 'done', 'cancel')),
  stock_move_id INTEGER REFERENCES stock_moves(id) ON DELETE SET NULL,
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_by_name TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  done_at TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_scraps_company_number_uq
  ON stock_scraps (company_id, scrap_number);
CREATE INDEX IF NOT EXISTS idx_stock_scraps_company_created
  ON stock_scraps (company_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_stock_scraps_product
  ON stock_scraps (product_id);
CREATE INDEX IF NOT EXISTS idx_stock_scraps_mo
  ON stock_scraps (mo_id);

-- 2. mo_unbuilds
CREATE TABLE IF NOT EXISTS mo_unbuilds (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  unbuild_number TEXT NOT NULL,
  mo_id INTEGER REFERENCES manufacturing_orders(id) ON DELETE SET NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  bom_id INTEGER REFERENCES boms(id) ON DELETE SET NULL,
  lot_id INTEGER REFERENCES stock_lots(id) ON DELETE SET NULL,
  lot_number TEXT,
  qty NUMERIC(12, 3) NOT NULL CHECK (qty > 0),
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'done' CHECK (status IN ('draft', 'done', 'cancel')),
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_by_name TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  done_at TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_mo_unbuilds_company_number_uq
  ON mo_unbuilds (company_id, unbuild_number);
CREATE INDEX IF NOT EXISTS idx_mo_unbuilds_company_created
  ON mo_unbuilds (company_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_mo_unbuilds_mo
  ON mo_unbuilds (mo_id);
CREATE INDEX IF NOT EXISTS idx_mo_unbuilds_product
  ON mo_unbuilds (product_id);

-- 3. reorder_rules
CREATE TABLE IF NOT EXISTS reorder_rules (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  min_qty NUMERIC(12, 3) NOT NULL DEFAULT '0.000' CHECK (min_qty >= 0),
  max_qty NUMERIC(12, 3) NOT NULL DEFAULT '0.000' CHECK (max_qty >= min_qty),
  lead_time_days INTEGER NOT NULL DEFAULT 7 CHECK (lead_time_days >= 0),
  action_type TEXT NOT NULL DEFAULT 'auto' CHECK (action_type IN ('auto', 'buy', 'manufacture')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reorder_rules_company_product_uq
  ON reorder_rules (company_id, product_id);
CREATE INDEX IF NOT EXISTS idx_reorder_rules_company_active
  ON reorder_rules (company_id, is_active);

-- Backfill initial reorder rules from products.min_stock for PT SHI
INSERT INTO reorder_rules (user_id, company_id, product_id, min_qty, max_qty, lead_time_days, action_type, is_active)
SELECT
  p.user_id,
  COALESCE(
    (SELECT c.id FROM companies c WHERE c.company_role = 'manufacturer_maklon' ORDER BY c.id LIMIT 1),
    p.company_id
  ),
  p.id,
  GREATEST(0, COALESCE(p.min_stock, 0)),
  GREATEST(COALESCE(p.min_stock, 0) * 2, COALESCE(p.min_stock, 0) + 10),
  GREATEST(0, COALESCE(p.delivery_lead_days, 7)),
  CASE WHEN p.category = 'finished_good' THEN 'manufacture' ELSE 'buy' END,
  true
FROM products p
WHERE COALESCE(p.min_stock, 0) > 0
  AND COALESCE(
    (SELECT c.id FROM companies c WHERE c.company_role = 'manufacturer_maklon' ORDER BY c.id LIMIT 1),
    p.company_id
  ) IS NOT NULL
ON CONFLICT (company_id, product_id) DO NOTHING;

-- 4. MULTI-COMPANY RLS POLICIES
ALTER TABLE stock_scraps ENABLE ROW LEVEL SECURITY;
ALTER TABLE mo_unbuilds ENABLE ROW LEVEL SECURITY;
ALTER TABLE reorder_rules ENABLE ROW LEVEL SECURITY;

-- 4A. stock_scraps
DROP POLICY IF EXISTS rls_stock_scraps_select ON stock_scraps;
CREATE POLICY rls_stock_scraps_select ON stock_scraps FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_stock_scraps_insert ON stock_scraps;
CREATE POLICY rls_stock_scraps_insert ON stock_scraps FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_stock_scraps_update ON stock_scraps;
CREATE POLICY rls_stock_scraps_update ON stock_scraps FOR UPDATE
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

DROP POLICY IF EXISTS rls_stock_scraps_delete ON stock_scraps;
CREATE POLICY rls_stock_scraps_delete ON stock_scraps FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

-- 4B. mo_unbuilds
DROP POLICY IF EXISTS rls_mo_unbuilds_select ON mo_unbuilds;
CREATE POLICY rls_mo_unbuilds_select ON mo_unbuilds FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_mo_unbuilds_insert ON mo_unbuilds;
CREATE POLICY rls_mo_unbuilds_insert ON mo_unbuilds FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_mo_unbuilds_update ON mo_unbuilds;
CREATE POLICY rls_mo_unbuilds_update ON mo_unbuilds FOR UPDATE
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

DROP POLICY IF EXISTS rls_mo_unbuilds_delete ON mo_unbuilds;
CREATE POLICY rls_mo_unbuilds_delete ON mo_unbuilds FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

-- 4C. reorder_rules
DROP POLICY IF EXISTS rls_reorder_rules_select ON reorder_rules;
CREATE POLICY rls_reorder_rules_select ON reorder_rules FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_reorder_rules_insert ON reorder_rules;
CREATE POLICY rls_reorder_rules_insert ON reorder_rules FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_reorder_rules_update ON reorder_rules;
CREATE POLICY rls_reorder_rules_update ON reorder_rules FOR UPDATE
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

DROP POLICY IF EXISTS rls_reorder_rules_delete ON reorder_rules;
CREATE POLICY rls_reorder_rules_delete ON reorder_rules FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

COMMIT;
