-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - REPAIR MODULE (028)
-- Odoo 19 repair.order-style schema for customer / returned product repairs:
--   - repair_orders: header (draft -> confirmed -> under_repair -> done | cancel)
--   - repair_order_lines: spare part lines (add | remove | recycle)
--   - repair_messages: chatter & structured tracking (rep.msg.*)
--   - Seeds removed_parts & recycle locations for every existing warehouse
--   - Additive columns:
--       products.creates_repair_order (service trigger from SO confirm)
--       qc_inspections.repair_order_id (optional post-repair QC stage 'repair_final')
--       company_settings.repair_* (defaults editable via SettingsSaveProvider)
--   - external_source + external_id (nullable) with partial unique indexes
--   - Idempotent, non-destructive migration with per-company RLS matching 025
-- ============================================================================

BEGIN;

-- 1. Seed removed_parts & recycle locations for every existing warehouse
INSERT INTO warehouse_locations (warehouse_id, company_id, code, name, location_type, is_active)
SELECT
  w.id,
  w.company_id,
  w.code || '/Repair-Removed',
  'Bagian Lepas Repair (' || w.code || ')',
  'removed_parts',
  true
FROM warehouses w
WHERE NOT EXISTS (
  SELECT 1 FROM warehouse_locations wl
  WHERE wl.warehouse_id = w.id
    AND wl.code = w.code || '/Repair-Removed'
);

INSERT INTO warehouse_locations (warehouse_id, company_id, code, name, location_type, is_active)
SELECT
  w.id,
  w.company_id,
  w.code || '/Repair-Recycle',
  'Daur Ulang Repair (' || w.code || ')',
  'recycle',
  true
FROM warehouses w
WHERE NOT EXISTS (
  SELECT 1 FROM warehouse_locations wl
  WHERE wl.warehouse_id = w.id
    AND wl.code = w.code || '/Repair-Recycle'
);

-- 2. Additive columns on existing master / config tables
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS creates_repair_order BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE company_settings
  ADD COLUMN IF NOT EXISTS repair_require_qc BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS repair_default_src_location TEXT,
  ADD COLUMN IF NOT EXISTS repair_default_dest_location TEXT,
  ADD COLUMN IF NOT EXISTS repair_default_parts_location TEXT,
  ADD COLUMN IF NOT EXISTS repair_default_removed_location TEXT,
  ADD COLUMN IF NOT EXISTS repair_default_recycle_location TEXT;

-- 3. Repair Orders header table
CREATE TABLE IF NOT EXISTS repair_orders (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  owner_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  repair_number TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'draft',
  priority TEXT NOT NULL DEFAULT 'normal',
  under_warranty BOOLEAN NOT NULL DEFAULT false,
  partner_id INTEGER REFERENCES partners(id) ON DELETE SET NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  lot_id INTEGER REFERENCES stock_lots(id) ON DELETE SET NULL,
  lot_number TEXT,
  expiry_date TEXT,
  qty NUMERIC(12, 3) NOT NULL DEFAULT 1.000,
  uom TEXT NOT NULL DEFAULT 'Unit',
  product_src_location TEXT NOT NULL DEFAULT 'WH-SHI/Quarantine',
  product_dest_location TEXT NOT NULL DEFAULT 'WH-SHI/FG',
  parts_src_location TEXT NOT NULL DEFAULT 'WH-SHI/RM',
  removed_location TEXT NOT NULL DEFAULT 'WH-SHI/Repair-Removed',
  recycle_location TEXT NOT NULL DEFAULT 'WH-SHI/Repair-Recycle',
  source_so_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL,
  source_so_line_id INTEGER REFERENCES sales_order_lines(id) ON DELETE SET NULL,
  quotation_so_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL,
  source_customer_do_id INTEGER REFERENCES customer_delivery_orders(id) ON DELETE SET NULL,
  source_reject_id INTEGER REFERENCES reject_records(id) ON DELETE SET NULL,
  responsible_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  scheduled_date TEXT,
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  cancelled_at TIMESTAMP,
  product_stock_move_id INTEGER REFERENCES stock_moves(id) ON DELETE SET NULL,
  qc_inspection_id INTEGER REFERENCES qc_inspections(id) ON DELETE SET NULL,
  diagnosis TEXT,
  internal_notes TEXT,
  tags TEXT,
  external_source TEXT,
  external_id TEXT,
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE repair_orders
  ADD COLUMN IF NOT EXISTS tags TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_repair_orders_state'
  ) THEN
    ALTER TABLE repair_orders
      ADD CONSTRAINT chk_repair_orders_state
      CHECK (state IN ('draft', 'confirmed', 'under_repair', 'done', 'cancel'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_repair_orders_priority'
  ) THEN
    ALTER TABLE repair_orders
      ADD CONSTRAINT chk_repair_orders_priority
      CHECK (priority IN ('normal', 'urgent'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_repair_orders_qty'
  ) THEN
    ALTER TABLE repair_orders
      ADD CONSTRAINT chk_repair_orders_qty
      CHECK (qty > 0);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_repair_orders_company_number_uq
  ON repair_orders (company_id, repair_number);

CREATE UNIQUE INDEX IF NOT EXISTS idx_repair_orders_external_uq
  ON repair_orders (company_id, external_source, external_id)
  WHERE external_source IS NOT NULL AND external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_repair_orders_company_state
  ON repair_orders (company_id, state);

CREATE INDEX IF NOT EXISTS idx_repair_orders_company_partner
  ON repair_orders (company_id, partner_id)
  WHERE partner_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_repair_orders_source_so_line
  ON repair_orders (company_id, source_so_line_id)
  WHERE source_so_line_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_repair_orders_company_created
  ON repair_orders (company_id, created_at DESC, id DESC);

-- 4. Repair Order Lines (add / remove / recycle)
CREATE TABLE IF NOT EXISTS repair_order_lines (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  repair_order_id INTEGER NOT NULL REFERENCES repair_orders(id) ON DELETE CASCADE,
  line_type TEXT NOT NULL DEFAULT 'add',
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  lot_id INTEGER REFERENCES stock_lots(id) ON DELETE SET NULL,
  lot_number TEXT,
  expiry_date TEXT,
  qty_demand NUMERIC(12, 3) NOT NULL DEFAULT 1.000,
  qty_done NUMERIC(12, 3) NOT NULL DEFAULT 0.000,
  uom TEXT NOT NULL DEFAULT 'Unit',
  src_location TEXT,
  dest_location TEXT,
  unit_cost INTEGER NOT NULL DEFAULT 0,
  unit_price INTEGER NOT NULL DEFAULT 0,
  stock_move_id INTEGER REFERENCES stock_moves(id) ON DELETE SET NULL,
  notes TEXT,
  external_source TEXT,
  external_id TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_repair_order_lines_type'
  ) THEN
    ALTER TABLE repair_order_lines
      ADD CONSTRAINT chk_repair_order_lines_type
      CHECK (line_type IN ('add', 'remove', 'recycle'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_repair_order_lines_qty_demand'
  ) THEN
    ALTER TABLE repair_order_lines
      ADD CONSTRAINT chk_repair_order_lines_qty_demand
      CHECK (qty_demand > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_repair_order_lines_qty_done'
  ) THEN
    ALTER TABLE repair_order_lines
      ADD CONSTRAINT chk_repair_order_lines_qty_done
      CHECK (qty_done >= 0);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_repair_order_lines_external_uq
  ON repair_order_lines (company_id, external_source, external_id)
  WHERE external_source IS NOT NULL AND external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_repair_order_lines_order
  ON repair_order_lines (repair_order_id);

CREATE INDEX IF NOT EXISTS idx_repair_order_lines_company
  ON repair_order_lines (company_id);

-- 5. Repair Messages (chatter & structured tracking codes rep.msg.*)
CREATE TABLE IF NOT EXISTS repair_messages (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  repair_order_id INTEGER NOT NULL REFERENCES repair_orders(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  type TEXT NOT NULL DEFAULT 'note',
  body TEXT NOT NULL DEFAULT '',
  tracking_json TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_repair_messages_type'
  ) THEN
    ALTER TABLE repair_messages
      ADD CONSTRAINT chk_repair_messages_type
      CHECK (type IN ('message', 'note', 'activity', 'tracking', 'attachment'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_repair_messages_order_created
  ON repair_messages (repair_order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_repair_messages_company
  ON repair_messages (company_id);

-- 6. Link optional post-repair QC inspection back to repair_orders
ALTER TABLE qc_inspections
  ADD COLUMN IF NOT EXISTS repair_order_id INTEGER REFERENCES repair_orders(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_qc_inspections_repair_order
  ON qc_inspections (company_id, repair_order_id)
  WHERE repair_order_id IS NOT NULL;

-- 7. Per-Company Row Level Security (same pattern as 025_expenses.sql)
ALTER TABLE repair_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_repair_orders_select ON repair_orders;
CREATE POLICY rls_repair_orders_select ON repair_orders FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_repair_orders_insert ON repair_orders;
CREATE POLICY rls_repair_orders_insert ON repair_orders FOR INSERT
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_repair_orders_update ON repair_orders;
CREATE POLICY rls_repair_orders_update ON repair_orders FOR UPDATE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_repair_orders_delete ON repair_orders;
CREATE POLICY rls_repair_orders_delete ON repair_orders FOR DELETE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

ALTER TABLE repair_order_lines ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_repair_order_lines_select ON repair_order_lines;
CREATE POLICY rls_repair_order_lines_select ON repair_order_lines FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_repair_order_lines_insert ON repair_order_lines;
CREATE POLICY rls_repair_order_lines_insert ON repair_order_lines FOR INSERT
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_repair_order_lines_update ON repair_order_lines;
CREATE POLICY rls_repair_order_lines_update ON repair_order_lines FOR UPDATE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_repair_order_lines_delete ON repair_order_lines;
CREATE POLICY rls_repair_order_lines_delete ON repair_order_lines FOR DELETE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

ALTER TABLE repair_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_repair_messages_select ON repair_messages;
CREATE POLICY rls_repair_messages_select ON repair_messages FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_repair_messages_insert ON repair_messages;
CREATE POLICY rls_repair_messages_insert ON repair_messages FOR INSERT
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_repair_messages_update ON repair_messages;
CREATE POLICY rls_repair_messages_update ON repair_messages FOR UPDATE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_repair_messages_delete ON repair_messages;
CREATE POLICY rls_repair_messages_delete ON repair_messages FOR DELETE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

COMMIT;
