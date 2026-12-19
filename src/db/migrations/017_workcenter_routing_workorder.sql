-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - WORKCENTER, ROUTING & WORKORDER (017)
-- Tahap 1 Odoo 19 Alignment (Workcenters, BoM Operations, MO Workorders).
-- Idempotent & non-destructive migration (preserves historical rows & stages).
-- ============================================================================

BEGIN;

-- 1. WORKCENTERS (Master Stasiun Kerja Produksi per Company SHI)
CREATE TABLE IF NOT EXISTS workcenters (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  capacity_per_hour NUMERIC(12, 2) NOT NULL DEFAULT '100.00',
  cost_per_hour NUMERIC(14, 2) NOT NULL DEFAULT '0.00',
  working_state TEXT NOT NULL DEFAULT 'normal', -- 'normal' | 'blocked' | 'done'
  standard TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_workcenters_company_code_uq
  ON workcenters (company_id, code);
CREATE INDEX IF NOT EXISTS idx_workcenters_company_active
  ON workcenters (company_id, is_active);

-- 2. BOM OPERATIONS (Routing Operasi per Formula BoM)
CREATE TABLE IF NOT EXISTS bom_operations (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  bom_id INTEGER NOT NULL REFERENCES boms(id) ON DELETE CASCADE,
  sequence INTEGER NOT NULL DEFAULT 10,
  name TEXT NOT NULL,
  workcenter_id INTEGER NOT NULL REFERENCES workcenters(id) ON DELETE RESTRICT,
  duration_expected_min NUMERIC(12, 2) NOT NULL DEFAULT '30.00',
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bom_operations_bom_seq
  ON bom_operations (bom_id, sequence, id);
CREATE INDEX IF NOT EXISTS idx_bom_operations_company_wc
  ON bom_operations (company_id, workcenter_id);

-- 3. MO WORKORDERS (Eksekusi Operasi Work Order per Manufacturing Order)
CREATE TABLE IF NOT EXISTS mo_workorders (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  mo_id INTEGER NOT NULL REFERENCES manufacturing_orders(id) ON DELETE CASCADE,
  bom_operation_id INTEGER REFERENCES bom_operations(id) ON DELETE SET NULL,
  sequence INTEGER NOT NULL DEFAULT 10,
  name TEXT NOT NULL,
  workcenter_id INTEGER REFERENCES workcenters(id) ON DELETE SET NULL,
  state TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'ready' | 'progress' | 'done' | 'cancel'
  duration_expected_min NUMERIC(12, 2) NOT NULL DEFAULT '30.00',
  duration_real_min NUMERIC(12, 4) NOT NULL DEFAULT '0.0000',
  scheduled_start TEXT,
  started_at TIMESTAMP,
  finished_at TIMESTAMP,
  operator_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  blocked_by_workorder_id INTEGER REFERENCES mo_workorders(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mo_workorders_mo_seq
  ON mo_workorders (mo_id, sequence, id);
CREATE INDEX IF NOT EXISTS idx_mo_workorders_company_state
  ON mo_workorders (company_id, state);
CREATE INDEX IF NOT EXISTS idx_mo_workorders_wc_state
  ON mo_workorders (workcenter_id, state);

-- 4. MULTI-COMPANY RLS POLICIES (SHI WRITE, LINKED TRADING READ-ONLY WHERE RELEVANT)
ALTER TABLE workcenters ENABLE ROW LEVEL SECURITY;
ALTER TABLE bom_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE mo_workorders ENABLE ROW LEVEL SECURITY;

-- 4A. workcenters
DROP POLICY IF EXISTS rls_workcenters_select ON workcenters;
CREATE POLICY rls_workcenters_select ON workcenters FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR EXISTS (
      SELECT 1 FROM mo_workorders mwo
      JOIN manufacturing_orders mo ON mo.id = mwo.mo_id
      WHERE mwo.workcenter_id = workcenters.id
        AND mo.owner_company_id = ANY(app_selected_company_ids())
    )
  );

DROP POLICY IF EXISTS rls_workcenters_insert ON workcenters;
CREATE POLICY rls_workcenters_insert ON workcenters FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_workcenters_update ON workcenters;
CREATE POLICY rls_workcenters_update ON workcenters FOR UPDATE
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

DROP POLICY IF EXISTS rls_workcenters_delete ON workcenters;
CREATE POLICY rls_workcenters_delete ON workcenters FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

-- 4B. bom_operations
DROP POLICY IF EXISTS rls_bom_operations_select ON bom_operations;
CREATE POLICY rls_bom_operations_select ON bom_operations FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR EXISTS (
      SELECT 1 FROM boms b
      WHERE b.id = bom_operations.bom_id
        AND (
          b.company_id IS NULL
          OR b.is_shared = true
          OR b.company_id = ANY(app_selected_company_ids())
        )
    )
  );

DROP POLICY IF EXISTS rls_bom_operations_insert ON bom_operations;
CREATE POLICY rls_bom_operations_insert ON bom_operations FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_bom_operations_update ON bom_operations;
CREATE POLICY rls_bom_operations_update ON bom_operations FOR UPDATE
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

DROP POLICY IF EXISTS rls_bom_operations_delete ON bom_operations;
CREATE POLICY rls_bom_operations_delete ON bom_operations FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

-- 4C. mo_workorders
DROP POLICY IF EXISTS rls_mo_workorders_select ON mo_workorders;
CREATE POLICY rls_mo_workorders_select ON mo_workorders FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR EXISTS (
      SELECT 1 FROM manufacturing_orders mo
      WHERE mo.id = mo_workorders.mo_id
        AND (
          mo.company_id = ANY(app_selected_company_ids())
          OR mo.owner_company_id = ANY(app_selected_company_ids())
        )
    )
  );

DROP POLICY IF EXISTS rls_mo_workorders_insert ON mo_workorders;
CREATE POLICY rls_mo_workorders_insert ON mo_workorders FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_mo_workorders_update ON mo_workorders;
CREATE POLICY rls_mo_workorders_update ON mo_workorders FOR UPDATE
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

DROP POLICY IF EXISTS rls_mo_workorders_delete ON mo_workorders;
CREATE POLICY rls_mo_workorders_delete ON mo_workorders FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

-- 5. SEED 3 DEFAULT WORKCENTERS FOR EXISTING MANUFACTURER (PT SHI) COMPANIES
INSERT INTO workcenters (
  user_id, company_id, code, name, capacity_per_hour, cost_per_hour, working_state, standard, is_active
)
SELECT
  COALESCE(
    c.workspace_owner_id,
    (SELECT uc.user_id FROM user_companies uc WHERE uc.company_id = c.id ORDER BY uc.id ASC LIMIT 1),
    (SELECT id FROM users ORDER BY id ASC LIMIT 1)
  ) AS user_id,
  c.id AS company_id,
  seed.code,
  seed.name,
  seed.capacity_per_hour,
  seed.cost_per_hour,
  'normal',
  seed.standard,
  true
FROM companies c
CROSS JOIN (
  VALUES
    ('WC-TIMBANG-01', 'Ruang Timbang & Ekstraksi Herbal', 4.00::numeric(12,2), 150000.00::numeric(14,2), 'CPOBAB Ruang Kelas E'),
    ('WC-FILLING-02', 'Line Filling Kapsul, Cair & Kemas Primer', 7500.00::numeric(12,2), 250000.00::numeric(14,2), 'CPOBAB / BPOM'),
    ('WC-QC-LAB', 'Laboratorium Quality Control & Stabilitas', 10.00::numeric(12,2), 120000.00::numeric(14,2), 'Uji Mikrobiologi & Kadar Air')
) AS seed(code, name, capacity_per_hour, cost_per_hour, standard)
WHERE c.company_role = 'manufacturer_maklon'
  AND EXISTS (SELECT 1 FROM users)
ON CONFLICT (company_id, code) DO NOTHING;

COMMIT;
