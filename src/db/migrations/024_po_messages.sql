-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - PURCHASE ORDER CHATTER MESSAGES (024)
-- Adds po_messages table for Odoo-style right-side PO chatter:
--   Send message, Log note, Activities, Attachments, and automatic
--   state-change tracking ("RFQ -> RFQ Sent (Status)").
-- Idempotent & non-destructive migration with per-company RLS.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS po_messages (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  type TEXT NOT NULL DEFAULT 'note',
  body TEXT NOT NULL DEFAULT '',
  tracking_json TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_po_messages_type'
  ) THEN
    ALTER TABLE po_messages
      ADD CONSTRAINT chk_po_messages_type
      CHECK (type IN ('message', 'note', 'activity', 'tracking', 'attachment'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_po_messages_po_created
  ON po_messages (po_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_po_messages_company
  ON po_messages (company_id);

ALTER TABLE po_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_po_messages_select ON po_messages;
CREATE POLICY rls_po_messages_select ON po_messages FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = po_messages.po_id
        AND (
          po.company_id = ANY(app_selected_company_ids())
          OR po.buyer_company_id = ANY(app_selected_company_ids())
          OR po.physical_company_id = ANY(app_selected_company_ids())
          OR po.created_by_company_id = ANY(app_selected_company_ids())
          OR po.intercompany_target_company_id = ANY(app_selected_company_ids())
        )
    )
  );

DROP POLICY IF EXISTS rls_po_messages_insert ON po_messages;
CREATE POLICY rls_po_messages_insert ON po_messages FOR INSERT
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_po_messages_update ON po_messages;
CREATE POLICY rls_po_messages_update ON po_messages FOR UPDATE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_po_messages_delete ON po_messages;
CREATE POLICY rls_po_messages_delete ON po_messages FOR DELETE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

COMMIT;
