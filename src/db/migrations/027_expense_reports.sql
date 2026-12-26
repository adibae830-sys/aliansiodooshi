-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - EXPENSE REPORTS (027)
-- Odoo 19 hr.expense.sheet-style schema + Odoo historical import readiness:
--   - expense_reports: per-company expense report header (sequence EXR/YYYY/NNNN)
--   - expense_report_messages: chatter & structured tracking (exp.rpt.msg.*)
--   - expenses.report_id: nullable FK to expense_reports (NULL = "To Submit")
--   - payments.expense_report_id: nullable FK to expense_reports (enables
--     accurate 'not_paid' | 'partial' | 'paid' status derivation)
--   - tax_configurations.price_include: boolean DEFAULT false (only taxes
--     explicitly flagged inclusive compute untaxed = round(total / (1 + rate/100)))
--   - external_source + external_id (nullable) with partial unique indexes on:
--       expense_reports, expenses, expense_attachments, expense_categories,
--       user_companies
--   - Idempotent, non-destructive backfill of legacy expenses & payments
--     (never drops old columns; skips rows where report_id IS NOT NULL)
--   - Per-company Row Level Security matching 025_expenses.sql
-- ============================================================================

BEGIN;

-- 1. Tax inclusive flag (default false so existing taxes keep exact current math)
ALTER TABLE tax_configurations
  ADD COLUMN IF NOT EXISTS price_include BOOLEAN NOT NULL DEFAULT false;

-- 2. External ID columns for idempotent Odoo mapping on existing master tables
ALTER TABLE user_companies
  ADD COLUMN IF NOT EXISTS external_source TEXT,
  ADD COLUMN IF NOT EXISTS external_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_companies_external_uq
  ON user_companies (company_id, external_source, external_id)
  WHERE external_source IS NOT NULL AND external_id IS NOT NULL;

ALTER TABLE expense_categories
  ADD COLUMN IF NOT EXISTS external_source TEXT,
  ADD COLUMN IF NOT EXISTS external_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_expense_categories_external_uq
  ON expense_categories (company_id, external_source, external_id)
  WHERE external_source IS NOT NULL AND external_id IS NOT NULL;

-- 3. Expense Reports table (Odoo hr.expense.sheet)
CREATE TABLE IF NOT EXISTS expense_reports (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  report_number TEXT NOT NULL,
  name TEXT NOT NULL,
  employee_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  accounting_date TEXT,
  approver_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  approval_state TEXT NOT NULL DEFAULT 'draft',
  refuse_reason TEXT,
  submitted_at TIMESTAMP,
  approved_at TIMESTAMP,
  refused_at TIMESTAMP,
  journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
  reversal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
  payment_id INTEGER REFERENCES payments(id) ON DELETE SET NULL,
  external_source TEXT,
  external_id TEXT,
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_expense_reports_approval_state'
  ) THEN
    ALTER TABLE expense_reports
      ADD CONSTRAINT chk_expense_reports_approval_state
      CHECK (approval_state IN ('draft', 'submitted', 'approved', 'refused'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_expense_reports_company_number_uq
  ON expense_reports (company_id, report_number);

CREATE UNIQUE INDEX IF NOT EXISTS idx_expense_reports_external_uq
  ON expense_reports (company_id, external_source, external_id)
  WHERE external_source IS NOT NULL AND external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_expense_reports_company_employee
  ON expense_reports (company_id, employee_user_id);

CREATE INDEX IF NOT EXISTS idx_expense_reports_company_state
  ON expense_reports (company_id, approval_state);

CREATE INDEX IF NOT EXISTS idx_expense_reports_company_je
  ON expense_reports (company_id, journal_entry_id)
  WHERE journal_entry_id IS NOT NULL;

-- 4. Link expenses -> expense_reports + external ID columns (keep all old columns)
ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS report_id INTEGER REFERENCES expense_reports(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS external_source TEXT,
  ADD COLUMN IF NOT EXISTS external_id TEXT;

CREATE INDEX IF NOT EXISTS idx_expenses_company_report
  ON expenses (company_id, report_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_expenses_external_uq
  ON expenses (company_id, external_source, external_id)
  WHERE external_source IS NOT NULL AND external_id IS NOT NULL;

-- 5. External ID columns on expense_attachments
ALTER TABLE expense_attachments
  ADD COLUMN IF NOT EXISTS external_source TEXT,
  ADD COLUMN IF NOT EXISTS external_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_expense_attachments_external_uq
  ON expense_attachments (company_id, external_source, external_id)
  WHERE external_source IS NOT NULL AND external_id IS NOT NULL;

-- 6. Link payments -> expense_reports (nullable, enables partial/paid tracking)
ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS expense_report_id INTEGER REFERENCES expense_reports(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_payments_expense_report
  ON payments (company_id, expense_report_id)
  WHERE expense_report_id IS NOT NULL;

-- 7. Expense Report Chatter Messages table
CREATE TABLE IF NOT EXISTS expense_report_messages (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  report_id INTEGER NOT NULL REFERENCES expense_reports(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  type TEXT NOT NULL DEFAULT 'note',
  body TEXT NOT NULL DEFAULT '',
  tracking_json TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_expense_report_messages_type'
  ) THEN
    ALTER TABLE expense_report_messages
      ADD CONSTRAINT chk_expense_report_messages_type
      CHECK (type IN ('message', 'note', 'activity', 'tracking', 'attachment'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_expense_report_messages_report_created
  ON expense_report_messages (report_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_expense_report_messages_company
  ON expense_report_messages (company_id);

-- 8. Per-Company Row Level Security (same pattern as 025_expenses.sql)
ALTER TABLE expense_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_expense_reports_select ON expense_reports;
CREATE POLICY rls_expense_reports_select ON expense_reports FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_expense_reports_insert ON expense_reports;
CREATE POLICY rls_expense_reports_insert ON expense_reports FOR INSERT
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_expense_reports_update ON expense_reports;
CREATE POLICY rls_expense_reports_update ON expense_reports FOR UPDATE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_expense_reports_delete ON expense_reports;
CREATE POLICY rls_expense_reports_delete ON expense_reports FOR DELETE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

ALTER TABLE expense_report_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_expense_report_messages_select ON expense_report_messages;
CREATE POLICY rls_expense_report_messages_select ON expense_report_messages FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_expense_report_messages_insert ON expense_report_messages;
CREATE POLICY rls_expense_report_messages_insert ON expense_report_messages FOR INSERT
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_expense_report_messages_update ON expense_report_messages;
CREATE POLICY rls_expense_report_messages_update ON expense_report_messages FOR UPDATE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_expense_report_messages_delete ON expense_report_messages;
CREATE POLICY rls_expense_report_messages_delete ON expense_report_messages FOR DELETE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

-- 9. Idempotent backfill of legacy expenses -> expense_reports
--    (Only touches rows with report_id IS NULL. Draft rows with no journal/payment stay NULL = "To Submit".)
DO $$
DECLARE
  rec RECORD;
  v_seq INTEGER;
  v_year INTEGER;
  v_report_number TEXT;
  v_report_id INTEGER;
  v_emp_name TEXT;
  v_report_name TEXT;
  v_acc_date TEXT;
  v_existing_max INTEGER;
BEGIN
  -- Group A: Legacy rows sharing a journal_entry_id (1 report per company + employee + journal_entry_id)
  FOR rec IN
    SELECT
      e.company_id,
      e.employee_user_id,
      e.journal_entry_id,
      MIN(e.expense_date) AS min_date,
      MAX(e.expense_date) AS max_date,
      MAX(e.accounting_date_fallback) AS accounting_date,
      (ARRAY_AGG(e.approver_user_id ORDER BY e.id DESC))[1] AS approver_user_id,
      CASE
        WHEN BOOL_OR(e.approval_state = 'refused') THEN 'refused'
        WHEN BOOL_OR(e.approval_state = 'approved') THEN 'approved'
        WHEN BOOL_OR(e.approval_state = 'submitted') THEN 'submitted'
        ELSE 'draft'
      END AS approval_state,
      MAX(e.refuse_reason) AS refuse_reason,
      MIN(e.submitted_at) AS submitted_at,
      MAX(e.approved_at) AS approved_at,
      MAX(e.refused_at) AS refused_at,
      (ARRAY_AGG(e.reversal_entry_id ORDER BY e.id DESC) FILTER (WHERE e.reversal_entry_id IS NOT NULL))[1] AS reversal_entry_id,
      (ARRAY_AGG(e.payment_id ORDER BY e.id DESC) FILTER (WHERE e.payment_id IS NOT NULL))[1] AS payment_id,
      (ARRAY_AGG(e.created_by_user_id ORDER BY e.id ASC) FILTER (WHERE e.created_by_user_id IS NOT NULL))[1] AS created_by_user_id,
      MIN(e.created_at) AS created_at,
      MAX(e.updated_at) AS updated_at,
      ARRAY_AGG(e.id ORDER BY e.id ASC) AS expense_ids,
      ARRAY_AGG(DISTINCT e.payment_id) FILTER (WHERE e.payment_id IS NOT NULL) AS payment_ids
    FROM (
      SELECT
        exp.*,
        COALESCE(je.entry_date, exp.expense_date) AS accounting_date_fallback
      FROM expenses exp
      LEFT JOIN journal_entries je ON je.id = exp.journal_entry_id
      WHERE exp.report_id IS NULL
        AND exp.journal_entry_id IS NOT NULL
    ) e
    GROUP BY e.company_id, e.employee_user_id, e.journal_entry_id
    ORDER BY e.company_id ASC, MIN(e.id) ASC
  LOOP
    v_acc_date := COALESCE(rec.accounting_date, rec.max_date, TO_CHAR(NOW(), 'YYYY-MM-DD'));
    v_year := COALESCE(NULLIF(SUBSTRING(v_acc_date FROM 1 FOR 4), '')::INTEGER, EXTRACT(YEAR FROM NOW())::INTEGER);

    -- Check if a report already exists for this exact company+employee+journal_entry_id (extra idempotency)
    SELECT id INTO v_report_id
    FROM expense_reports
    WHERE company_id = rec.company_id
      AND employee_user_id = rec.employee_user_id
      AND journal_entry_id = rec.journal_entry_id
    ORDER BY id ASC
    LIMIT 1;

    IF v_report_id IS NULL THEN
      SELECT COALESCE(
        MAX(NULLIF(SUBSTRING(report_number FROM '([0-9]+)$'), '')::INTEGER),
        0
      ) INTO v_existing_max
      FROM expense_reports
      WHERE company_id = rec.company_id
        AND report_number LIKE '%EXR/' || v_year::TEXT || '/%';

      INSERT INTO company_sequences (company_id, doc_type, prefix, fiscal_year, next_number, padding)
      VALUES (rec.company_id, 'EXR', 'EXR', v_year, v_existing_max + 1, 4)
      ON CONFLICT (company_id, doc_type, fiscal_year) DO NOTHING;

      SELECT GREATEST(next_number, v_existing_max + 1) INTO v_seq
      FROM company_sequences
      WHERE company_id = rec.company_id AND doc_type = 'EXR' AND fiscal_year = v_year
      FOR UPDATE;

      LOOP
        v_report_number := 'EXR/' || v_year::TEXT || '/' || LPAD(v_seq::TEXT, 4, '0');
        EXIT WHEN NOT EXISTS (
          SELECT 1 FROM expense_reports
          WHERE company_id = rec.company_id AND report_number = v_report_number
        );
        v_seq := v_seq + 1;
      END LOOP;

      UPDATE company_sequences
      SET next_number = v_seq + 1
      WHERE company_id = rec.company_id AND doc_type = 'EXR' AND fiscal_year = v_year;

      SELECT COALESCE(NULLIF(display_name, ''), email, 'User #' || rec.employee_user_id::TEXT)
        INTO v_emp_name
      FROM users WHERE id = rec.employee_user_id;

      v_report_name := CASE
        WHEN rec.min_date = rec.max_date THEN COALESCE(v_emp_name, 'Employee') || ': ' || rec.min_date
        ELSE COALESCE(v_emp_name, 'Employee') || ': ' || rec.min_date || ' - ' || rec.max_date
      END;

      INSERT INTO expense_reports (
        company_id, report_number, name, employee_user_id, accounting_date,
        approver_user_id, approval_state, refuse_reason, submitted_at, approved_at, refused_at,
        journal_entry_id, reversal_entry_id, payment_id,
        created_by_user_id, created_at, updated_at
      )
      VALUES (
        rec.company_id, v_report_number, v_report_name, rec.employee_user_id, v_acc_date,
        rec.approver_user_id, rec.approval_state, rec.refuse_reason, rec.submitted_at, rec.approved_at, rec.refused_at,
        rec.journal_entry_id, rec.reversal_entry_id, rec.payment_id,
        rec.created_by_user_id, COALESCE(rec.created_at, NOW()), COALESCE(rec.updated_at, NOW())
      )
      RETURNING id INTO v_report_id;
    END IF;

    UPDATE expenses
    SET report_id = v_report_id
    WHERE id = ANY(rec.expense_ids) AND report_id IS NULL;

    IF rec.payment_ids IS NOT NULL AND ARRAY_LENGTH(rec.payment_ids, 1) > 0 THEN
      UPDATE payments
      SET expense_report_id = v_report_id
      WHERE company_id = rec.company_id
        AND id = ANY(rec.payment_ids)
        AND expense_report_id IS NULL;
    END IF;
  END LOOP;

  -- Group B: Remaining legacy non-draft expenses without journal_entry_id (1 report per expense)
  FOR rec IN
    SELECT *
    FROM expenses
    WHERE report_id IS NULL
      AND journal_entry_id IS NULL
      AND (
        approval_state IN ('submitted', 'approved', 'refused')
        OR reversal_entry_id IS NOT NULL
        OR payment_id IS NOT NULL
      )
    ORDER BY company_id ASC, id ASC
  LOOP
    v_acc_date := COALESCE(rec.expense_date, TO_CHAR(NOW(), 'YYYY-MM-DD'));
    v_year := COALESCE(NULLIF(SUBSTRING(v_acc_date FROM 1 FOR 4), '')::INTEGER, EXTRACT(YEAR FROM NOW())::INTEGER);

    SELECT COALESCE(
      MAX(NULLIF(SUBSTRING(report_number FROM '([0-9]+)$'), '')::INTEGER),
      0
    ) INTO v_existing_max
    FROM expense_reports
    WHERE company_id = rec.company_id
      AND report_number LIKE '%EXR/' || v_year::TEXT || '/%';

    INSERT INTO company_sequences (company_id, doc_type, prefix, fiscal_year, next_number, padding)
    VALUES (rec.company_id, 'EXR', 'EXR', v_year, v_existing_max + 1, 4)
    ON CONFLICT (company_id, doc_type, fiscal_year) DO NOTHING;

    SELECT GREATEST(next_number, v_existing_max + 1) INTO v_seq
    FROM company_sequences
    WHERE company_id = rec.company_id AND doc_type = 'EXR' AND fiscal_year = v_year
    FOR UPDATE;

    LOOP
      v_report_number := 'EXR/' || v_year::TEXT || '/' || LPAD(v_seq::TEXT, 4, '0');
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM expense_reports
        WHERE company_id = rec.company_id AND report_number = v_report_number
      );
      v_seq := v_seq + 1;
    END LOOP;

    UPDATE company_sequences
    SET next_number = v_seq + 1
    WHERE company_id = rec.company_id AND doc_type = 'EXR' AND fiscal_year = v_year;

    SELECT COALESCE(NULLIF(display_name, ''), email, 'User #' || rec.employee_user_id::TEXT)
      INTO v_emp_name
    FROM users WHERE id = rec.employee_user_id;

    v_report_name := COALESCE(v_emp_name, 'Employee') || ': ' || v_acc_date;

    INSERT INTO expense_reports (
      company_id, report_number, name, employee_user_id, accounting_date,
      approver_user_id, approval_state, refuse_reason, submitted_at, approved_at, refused_at,
      journal_entry_id, reversal_entry_id, payment_id,
      created_by_user_id, created_at, updated_at
    )
    VALUES (
      rec.company_id, v_report_number, v_report_name, rec.employee_user_id, v_acc_date,
      rec.approver_user_id, rec.approval_state, rec.refuse_reason, rec.submitted_at, rec.approved_at, rec.refused_at,
      NULL, rec.reversal_entry_id, rec.payment_id,
      rec.created_by_user_id, COALESCE(rec.created_at, NOW()), COALESCE(rec.updated_at, NOW())
    )
    RETURNING id INTO v_report_id;

    UPDATE expenses
    SET report_id = v_report_id
    WHERE id = rec.id AND report_id IS NULL;

    IF rec.payment_id IS NOT NULL THEN
      UPDATE payments
      SET expense_report_id = v_report_id
      WHERE company_id = rec.company_id
        AND id = rec.payment_id
        AND expense_report_id IS NULL;
    END IF;
  END LOOP;
END $$;

COMMIT;
