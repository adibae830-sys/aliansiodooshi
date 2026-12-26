-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - EXPENSES (BIAYA KARYAWAN) MODULE (025)
-- Odoo 19 hr_expense-style schema:
--   - expense_categories: per-company expense categories linked to COA & tax
--   - expenses: individual employee expense claims (computed state NOT stored;
--     derived from approval_state + journal_entry_id + reversal_entry_id + payment_id)
--   - expense_attachments: multi-file receipt attachments metadata
--   - expense_messages: Odoo-style right-side chatter messages & tracking
--   - user_companies.expense_approver_user_id: nullable per-company approver
--   - Idempotent COA seed for ALL existing companies (never overwrites existing):
--       21410030 - Hutang ke Karyawan (Utang, allow_reconcile = true)
--       61700010 - Biaya Perjalanan/Operasional (Beban, allow_reconcile = false)
-- Idempotent & non-destructive migration with per-company RLS.
-- ============================================================================

BEGIN;

-- 1. Nullable per-company expense approver on user_companies
ALTER TABLE user_companies
  ADD COLUMN IF NOT EXISTS expense_approver_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

-- 2. Expense Categories
CREATE TABLE IF NOT EXISTS expense_categories (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  expense_account_id INTEGER NOT NULL REFERENCES chart_of_accounts(id) ON DELETE RESTRICT,
  default_tax_id INTEGER REFERENCES tax_configurations(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_expense_categories_company_name_uq
  ON expense_categories (company_id, LOWER(name));

CREATE INDEX IF NOT EXISTS idx_expense_categories_company
  ON expense_categories (company_id);

-- 3. Expenses (computed display state is intentionally NOT stored)
--    state derivation rule (application layer):
--      approval_state = 'refused'                      -> 'refused'
--      payment_id IS NOT NULL AND reversal_entry_id IS NULL -> 'paid'
--      journal_entry_id IS NOT NULL AND reversal_entry_id IS NULL -> 'posted'
--      approval_state = 'approved'                     -> 'approved'
--      approval_state = 'submitted'                    -> 'submitted'
--      otherwise                                       -> 'draft'
CREATE TABLE IF NOT EXISTS expenses (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  expense_number TEXT NOT NULL,
  description TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES expense_categories(id) ON DELETE RESTRICT,
  employee_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  expense_date TEXT NOT NULL,
  quantity NUMERIC(12, 3) NOT NULL DEFAULT 1,
  unit_amount INTEGER NOT NULL DEFAULT 0,
  tax_id INTEGER REFERENCES tax_configurations(id) ON DELETE SET NULL,
  tax_amount INTEGER NOT NULL DEFAULT 0,
  total_amount INTEGER NOT NULL DEFAULT 0,
  payment_mode TEXT NOT NULL DEFAULT 'own_account',
  vendor_partner_id INTEGER REFERENCES partners(id) ON DELETE SET NULL,
  reference TEXT,
  notes TEXT,
  approval_state TEXT NOT NULL DEFAULT 'draft',
  refuse_reason TEXT,
  approver_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  submitted_at TIMESTAMP,
  approved_at TIMESTAMP,
  refused_at TIMESTAMP,
  journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
  reversal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
  payment_id INTEGER REFERENCES payments(id) ON DELETE SET NULL,
  split_from_expense_id INTEGER REFERENCES expenses(id) ON DELETE SET NULL,
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_expenses_payment_mode'
  ) THEN
    ALTER TABLE expenses
      ADD CONSTRAINT chk_expenses_payment_mode
      CHECK (payment_mode IN ('own_account', 'company_account'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_expenses_approval_state'
  ) THEN
    ALTER TABLE expenses
      ADD CONSTRAINT chk_expenses_approval_state
      CHECK (approval_state IN ('draft', 'submitted', 'approved', 'refused'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_expenses_amounts_nonneg'
  ) THEN
    ALTER TABLE expenses
      ADD CONSTRAINT chk_expenses_amounts_nonneg
      CHECK (unit_amount >= 0 AND tax_amount >= 0 AND total_amount >= 0 AND quantity > 0);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_expenses_company_number_uq
  ON expenses (company_id, expense_number);

CREATE INDEX IF NOT EXISTS idx_expenses_company_employee
  ON expenses (company_id, employee_user_id);

CREATE INDEX IF NOT EXISTS idx_expenses_company_approval_state
  ON expenses (company_id, approval_state);

CREATE INDEX IF NOT EXISTS idx_expenses_company_date
  ON expenses (company_id, expense_date DESC);

-- 4. Expense Attachments (multi-file receipts)
CREATE TABLE IF NOT EXISTS expense_attachments (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL DEFAULT 0,
  storage_bucket TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  public_url TEXT NOT NULL,
  uploaded_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expense_attachments_expense
  ON expense_attachments (expense_id);

CREATE INDEX IF NOT EXISTS idx_expense_attachments_company
  ON expense_attachments (company_id);

-- 5. Expense Chatter Messages
CREATE TABLE IF NOT EXISTS expense_messages (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  type TEXT NOT NULL DEFAULT 'note',
  body TEXT NOT NULL DEFAULT '',
  tracking_json TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_expense_messages_type'
  ) THEN
    ALTER TABLE expense_messages
      ADD CONSTRAINT chk_expense_messages_type
      CHECK (type IN ('message', 'note', 'activity', 'tracking', 'attachment'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_expense_messages_expense_created
  ON expense_messages (expense_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_expense_messages_company
  ON expense_messages (company_id);

-- 6. Per-Company Row Level Security (same pattern as 024_po_messages.sql)
ALTER TABLE expense_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_expense_categories_select ON expense_categories;
CREATE POLICY rls_expense_categories_select ON expense_categories FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_expense_categories_insert ON expense_categories;
CREATE POLICY rls_expense_categories_insert ON expense_categories FOR INSERT
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_expense_categories_update ON expense_categories;
CREATE POLICY rls_expense_categories_update ON expense_categories FOR UPDATE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_expense_categories_delete ON expense_categories;
CREATE POLICY rls_expense_categories_delete ON expense_categories FOR DELETE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_expenses_select ON expenses;
CREATE POLICY rls_expenses_select ON expenses FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_expenses_insert ON expenses;
CREATE POLICY rls_expenses_insert ON expenses FOR INSERT
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_expenses_update ON expenses;
CREATE POLICY rls_expenses_update ON expenses FOR UPDATE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_expenses_delete ON expenses;
CREATE POLICY rls_expenses_delete ON expenses FOR DELETE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

ALTER TABLE expense_attachments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_expense_attachments_select ON expense_attachments;
CREATE POLICY rls_expense_attachments_select ON expense_attachments FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_expense_attachments_insert ON expense_attachments;
CREATE POLICY rls_expense_attachments_insert ON expense_attachments FOR INSERT
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_expense_attachments_update ON expense_attachments;
CREATE POLICY rls_expense_attachments_update ON expense_attachments FOR UPDATE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_expense_attachments_delete ON expense_attachments;
CREATE POLICY rls_expense_attachments_delete ON expense_attachments FOR DELETE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

ALTER TABLE expense_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_expense_messages_select ON expense_messages;
CREATE POLICY rls_expense_messages_select ON expense_messages FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_expense_messages_insert ON expense_messages;
CREATE POLICY rls_expense_messages_insert ON expense_messages FOR INSERT
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_expense_messages_update ON expense_messages;
CREATE POLICY rls_expense_messages_update ON expense_messages FOR UPDATE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_expense_messages_delete ON expense_messages;
CREATE POLICY rls_expense_messages_delete ON expense_messages FOR DELETE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

-- 7. Seed default Expense COA accounts for ALL existing companies (never overwrite existing)
DO $$
DECLARE
  rec RECORD;
  v_user_id INTEGER;
BEGIN
  FOR rec IN SELECT id, workspace_owner_id FROM companies ORDER BY id ASC LOOP
    v_user_id := COALESCE(
      rec.workspace_owner_id,
      (SELECT uc.user_id FROM user_companies uc WHERE uc.company_id = rec.id AND uc.is_active = true ORDER BY uc.id ASC LIMIT 1),
      (SELECT id FROM users ORDER BY id ASC LIMIT 1)
    );
    IF v_user_id IS NULL THEN
      CONTINUE;
    END IF;

    INSERT INTO chart_of_accounts (user_id, company_id, code, name, account_type, allow_reconcile)
    SELECT v_user_id, rec.id, a.code, a.name, a.account_type, a.allow_reconcile
    FROM (
      VALUES
        ('21410030', 'Hutang ke Karyawan', 'Utang', true),
        ('61700010', 'Biaya Perjalanan/Operasional', 'Beban', false)
    ) AS a(code, name, account_type, allow_reconcile)
    WHERE NOT EXISTS (
      SELECT 1 FROM chart_of_accounts coa
      WHERE coa.company_id = rec.id AND coa.code = a.code
    );
  END LOOP;
END $$;

COMMIT;
