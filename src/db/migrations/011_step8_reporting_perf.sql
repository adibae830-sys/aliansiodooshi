-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - STEP 8 REPORTING & DASHBOARD INDEXES
-- Strictly additive, idempotent, and non-destructive.
-- Safe to run on existing Step 1-7 databases without altering any row data.
-- ============================================================================

BEGIN;

CREATE INDEX IF NOT EXISTS idx_step8_journal_entries_co_state_date
  ON journal_entries (company_id, state, entry_date);

CREATE INDEX IF NOT EXISTS idx_step8_invoices_co_state_move_scope_due
  ON invoices (company_id, state, move_type, invoice_scope, due_date);

CREATE INDEX IF NOT EXISTS idx_step8_payments_co_state_date
  ON payments (company_id, state, payment_date);

CREATE INDEX IF NOT EXISTS idx_step8_sales_orders_co_state_status_date
  ON sales_orders (company_id, state, delivery_status, invoice_status, order_date);

CREATE INDEX IF NOT EXISTS idx_step8_internal_dos_co_owner_status_val
  ON internal_warehouse_dos (company_id, owner_company_id, status, validated_at);

CREATE INDEX IF NOT EXISTS idx_step8_customer_dos_co_status_issued
  ON customer_delivery_orders (company_id, tracking_status, issued_at);

CREATE INDEX IF NOT EXISTS idx_step8_stock_lots_owner_phys_loc_status
  ON stock_lots (owner_company_id, physical_company_id, warehouse_location, stock_status);

CREATE INDEX IF NOT EXISTS idx_step8_qc_inspections_co_decision_created
  ON qc_inspections (company_id, decision, workflow_status, created_at);

CREATE INDEX IF NOT EXISTS idx_step8_reject_records_co_status
  ON reject_records (company_id, status);

CREATE INDEX IF NOT EXISTS idx_step8_mo_co_stage_sched
  ON manufacturing_orders (company_id, stage, scheduled_date);

CREATE INDEX IF NOT EXISTS idx_step8_po_buyer_state_date
  ON purchase_orders (buyer_company_id, state, expected_date);

COMMIT;
