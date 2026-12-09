-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - STEP 3 INTERCOMPANY SO & PO JASA MAKLON
-- Idempotent & non-destructive migration (preserves 100% historical rows).
-- Run as Supabase PostgreSQL table owner after 001, 002, and 003.
-- ============================================================================

BEGIN;

-- 1. Sales Orders: Allow finished-good Trading SO without manufacturing BoM + Step 3 lifecycle
ALTER TABLE sales_orders
  ALTER COLUMN product_id DROP NOT NULL;

ALTER TABLE sales_orders
  ALTER COLUMN bom_id DROP NOT NULL;

ALTER TABLE sales_orders
  ADD COLUMN IF NOT EXISTS so_scope TEXT NOT NULL DEFAULT 'shi_maklon_service';

ALTER TABLE sales_orders
  ADD COLUMN IF NOT EXISTS planning_status TEXT NOT NULL DEFAULT 'not_started';

-- Non-destructive backfill for historical Sales Orders (never changes existing state)
UPDATE sales_orders so
SET so_scope = 'trading_customer_so'
FROM companies c
WHERE so.company_id = c.id
  AND c.company_role = 'trading'
  AND so.so_scope = 'shi_maklon_service';

UPDATE sales_orders so
SET planning_status = CASE
  WHEN so.so_scope = 'trading_customer_so' THEN 'not_applicable'
  WHEN EXISTS (
    SELECT 1 FROM manufacturing_orders mo WHERE mo.sales_order_id = so.id
  ) THEN 'mo_created'
  WHEN so.state IN ('confirmed', 'locked', 'ready', 'delivered', 'delivered_unlocked', 'invoiced', 'invoiced_unlocked')
    THEN 'ready_for_mo'
  ELSE 'not_started'
END
WHERE so.planning_status = 'not_started';

-- Prevent duplicate active SHI Sales Orders for the same Trading Intercompany PO
CREATE UNIQUE INDEX IF NOT EXISTS uniq_shi_so_per_intercompany_po
  ON sales_orders (company_id, source_intercompany_po_id)
  WHERE source_intercompany_po_id IS NOT NULL AND state <> 'cancelled';

-- 2. Sales Order Lines: Traceability back to Trading PO Line
ALTER TABLE sales_order_lines
  ADD COLUMN IF NOT EXISTS source_po_line_id INTEGER;

CREATE INDEX IF NOT EXISTS idx_sol_sales_order_id
  ON sales_order_lines (sales_order_id);

-- 3. Purchase Orders: Multi-line table + Reference back to Trading Sales Order
ALTER TABLE purchase_orders
  ALTER COLUMN product_id DROP NOT NULL;

ALTER TABLE purchase_orders
  ADD COLUMN IF NOT EXISTS source_sales_order_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL;

ALTER TABLE purchase_orders
  ADD COLUMN IF NOT EXISTS vendor_ref TEXT;

ALTER TABLE purchase_orders
  ADD COLUMN IF NOT EXISTS notes TEXT;

CREATE INDEX IF NOT EXISTS idx_po_intercompany_target
  ON purchase_orders (intercompany_target_company_id, po_scope, state);

CREATE INDEX IF NOT EXISTS idx_po_source_sales_order
  ON purchase_orders (source_sales_order_id);

CREATE TABLE IF NOT EXISTS purchase_order_lines (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  purchase_order_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  line_order INTEGER NOT NULL DEFAULT 1,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  source_so_line_id INTEGER,
  description TEXT NOT NULL,
  uom TEXT NOT NULL DEFAULT 'Unit',
  qty_ordered NUMERIC(12, 2) NOT NULL DEFAULT '0',
  unit_cost INTEGER NOT NULL DEFAULT 0,
  tax_rate INTEGER NOT NULL DEFAULT 0,
  subtotal INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_po_lines_po_id
  ON purchase_order_lines (purchase_order_id);

-- Non-destructive backfill: create 1 purchase_order_line per existing purchase_order without lines
INSERT INTO purchase_order_lines (
  user_id,
  company_id,
  purchase_order_id,
  line_order,
  product_id,
  description,
  uom,
  qty_ordered,
  unit_cost,
  tax_rate,
  subtotal
)
SELECT
  po.user_id,
  COALESCE(po.buyer_company_id, po.company_id),
  po.id,
  1,
  po.product_id,
  COALESCE(p.name, 'Item Pembelian / Maklon'),
  COALESCE(p.uom, 'Unit'),
  po.qty,
  po.unit_cost,
  0,
  po.total_cost
FROM purchase_orders po
LEFT JOIN products p ON p.id = po.product_id
WHERE COALESCE(po.buyer_company_id, po.company_id) IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM purchase_order_lines pol WHERE pol.purchase_order_id = po.id
  );

-- 4. RLS Updates: Intercompany PO Visibility for Target SHI (Read-Only) + PO Lines RLS
ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_order_lines ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_po_select ON purchase_orders;
CREATE POLICY rls_po_select ON purchase_orders FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR buyer_company_id = ANY(app_selected_company_ids())
    OR physical_company_id = ANY(app_selected_company_ids())
    OR created_by_company_id = ANY(app_selected_company_ids())
    OR intercompany_target_company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_po_lines_select ON purchase_order_lines;
CREATE POLICY rls_po_lines_select ON purchase_order_lines FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = purchase_order_lines.purchase_order_id
        AND (
          po.company_id = ANY(app_selected_company_ids())
          OR po.buyer_company_id = ANY(app_selected_company_ids())
          OR po.physical_company_id = ANY(app_selected_company_ids())
          OR po.created_by_company_id = ANY(app_selected_company_ids())
          OR po.intercompany_target_company_id = ANY(app_selected_company_ids())
        )
    )
  );

DROP POLICY IF EXISTS rls_po_lines_insert ON purchase_order_lines;
CREATE POLICY rls_po_lines_insert ON purchase_order_lines FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = purchase_order_lines.purchase_order_id
        AND app_user_has_company_access(app_active_company_id())
        AND (
          po.company_id = app_active_company_id()
          OR po.buyer_company_id = app_active_company_id()
          OR po.created_by_company_id = app_active_company_id()
        )
    )
  );

DROP POLICY IF EXISTS rls_po_lines_update ON purchase_order_lines;
CREATE POLICY rls_po_lines_update ON purchase_order_lines FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = purchase_order_lines.purchase_order_id
        AND app_user_has_company_access(app_active_company_id())
        AND (
          po.company_id = app_active_company_id()
          OR po.buyer_company_id = app_active_company_id()
          OR po.created_by_company_id = app_active_company_id()
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = purchase_order_lines.purchase_order_id
        AND app_user_has_company_access(app_active_company_id())
        AND (
          po.company_id = app_active_company_id()
          OR po.buyer_company_id = app_active_company_id()
          OR po.created_by_company_id = app_active_company_id()
        )
    )
  );

DROP POLICY IF EXISTS rls_po_lines_delete ON purchase_order_lines;
CREATE POLICY rls_po_lines_delete ON purchase_order_lines FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = purchase_order_lines.purchase_order_id
        AND app_user_has_company_access(app_active_company_id())
        AND (
          po.company_id = app_active_company_id()
          OR po.buyer_company_id = app_active_company_id()
          OR po.created_by_company_id = app_active_company_id()
        )
    )
  );

COMMIT;
