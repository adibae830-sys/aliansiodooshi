-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - STEP 7: ACCOUNTING MULTI-COMPANY
-- Idempotent & strictly non-destructive migration (preserves 100% historical rows).
-- Run as PostgreSQL table owner after 001..009.
-- ============================================================================

BEGIN;

-- 1. Ensure PAY and JRN sequences exist for all active companies
INSERT INTO company_sequences (company_id, doc_type, prefix, fiscal_year, next_number, padding)
SELECT c.id, seq.doc_type, c.code || '/' || seq.doc_type, EXTRACT(YEAR FROM CURRENT_DATE)::int, 1, 4
FROM companies c
CROSS JOIN (
  VALUES ('PAY'), ('JRN'), ('INV'), ('BILL')
) AS seq(doc_type)
WHERE NOT EXISTS (
  SELECT 1 FROM company_sequences cs
  WHERE cs.company_id = c.id
    AND cs.doc_type = seq.doc_type
    AND cs.fiscal_year = EXTRACT(YEAR FROM CURRENT_DATE)::int
);

-- 2. Per-company accounting account mapping config (isolated per legal entity)
CREATE TABLE IF NOT EXISTS company_accounting_configs (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL UNIQUE REFERENCES companies(id) ON DELETE CASCADE,
  ar_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  ar_intercompany_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  ap_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  ap_intercompany_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  sales_revenue_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  maklon_revenue_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  inventory_clearing_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  expense_default_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  ppn_out_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  ppn_in_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  bank_default_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  cash_default_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  cogs_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 3. Additive columns on invoices, payments, journal_entries, and journal_items
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS journal_id INTEGER REFERENCES journals(id) ON DELETE SET NULL;

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS amount_paid INTEGER NOT NULL DEFAULT 0;

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS residual_amount INTEGER;

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS reversal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL;

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'bank';

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS coa_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL;

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS reversed_at TIMESTAMP;

ALTER TABLE journal_entries
  ADD COLUMN IF NOT EXISTS total_debit INTEGER NOT NULL DEFAULT 0;

ALTER TABLE journal_entries
  ADD COLUMN IF NOT EXISTS total_credit INTEGER NOT NULL DEFAULT 0;

ALTER TABLE journal_entries
  ADD COLUMN IF NOT EXISTS reversal_of_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL;

ALTER TABLE journal_entries
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE journal_entries
  ADD COLUMN IF NOT EXISTS created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE journal_items
  ADD COLUMN IF NOT EXISTS entry_date TEXT;

ALTER TABLE journal_items
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'IDR';

ALTER TABLE journal_items
  ADD COLUMN IF NOT EXISTS reconcile_ref TEXT;

-- Non-destructive backfill of payment tracking fields on historical invoices
UPDATE invoices
SET amount_paid = CASE WHEN state = 'paid' THEN amount ELSE 0 END,
    residual_amount = CASE WHEN state = 'paid' OR state = 'cancelled' THEN 0 ELSE amount END
WHERE residual_amount IS NULL;

-- 4. Indexes & uniqueness guards for multi-company accounting isolation & idempotency
CREATE UNIQUE INDEX IF NOT EXISTS uniq_journals_code_per_company
  ON journals (company_id, code);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_tax_configs_code_per_company
  ON tax_configurations (company_id, code);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_fiscal_period_per_company_ym
  ON fiscal_periods (company_id, year, month);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_je_number_per_company
  ON journal_entries (company_id, entry_number);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_je_per_source_doc
  ON journal_entries (company_id, source_doc_type, source_doc_id)
  WHERE source_doc_type IS NOT NULL
    AND source_doc_id IS NOT NULL
    AND state <> 'reversed'
    AND reversal_of_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_coa_company_code
  ON chart_of_accounts (company_id, code);

CREATE INDEX IF NOT EXISTS idx_journal_items_company_acct
  ON journal_items (company_id, account_id, journal_entry_id);

CREATE INDEX IF NOT EXISTS idx_journal_items_entry
  ON journal_items (journal_entry_id);

CREATE INDEX IF NOT EXISTS idx_payments_company_inv
  ON payments (company_id, invoice_id, payment_date);

CREATE INDEX IF NOT EXISTS idx_je_company_source
  ON journal_entries (company_id, source_doc_type, source_doc_id, state);

-- 5. Deferrable balanced double-entry constraint trigger on posted journal entries
CREATE OR REPLACE FUNCTION fn_enforce_balanced_posted_journal_entry()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_item_count INTEGER;
  v_total_debit BIGINT;
  v_total_credit BIGINT;
  v_mismatch_company INTEGER;
BEGIN
  IF NEW.state = 'posted' THEN
    SELECT
      COUNT(*)::int,
      COALESCE(SUM(debit), 0)::bigint,
      COALESCE(SUM(credit), 0)::bigint,
      COUNT(*) FILTER (WHERE company_id <> NEW.company_id)::int
    INTO v_item_count, v_total_debit, v_total_credit, v_mismatch_company
    FROM journal_items
    WHERE journal_entry_id = NEW.id;

    IF v_mismatch_company > 0 THEN
      RAISE EXCEPTION 'Isolasi GL dilanggar: ada journal_items dengan company_id berbeda pada jurnal %.', NEW.entry_number;
    END IF;

    IF v_item_count < 2 THEN
      RAISE EXCEPTION 'Jurnal % wajib memiliki minimal 2 baris item sebelum diposting.', NEW.entry_number;
    END IF;

    IF v_total_debit <= 0 OR v_total_debit <> v_total_credit THEN
      RAISE EXCEPTION 'Jurnal % tidak seimbang: Total Debit (%) <> Total Credit (%).', NEW.entry_number, v_total_debit, v_total_credit;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_journal_entry_balanced ON journal_entries;
CREATE CONSTRAINT TRIGGER trg_journal_entry_balanced
  AFTER INSERT OR UPDATE OF state ON journal_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION fn_enforce_balanced_posted_journal_entry();

-- 6. Strict single-company RLS for company_accounting_configs
ALTER TABLE company_accounting_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_company_accounting_configs ON company_accounting_configs;
CREATE POLICY rls_company_accounting_configs ON company_accounting_configs
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

-- 7. Seed Intercompany & Clearing COA accounts + default journals, taxes, bank accounts, fiscal periods, and accounting config
DO $$
DECLARE
  rec RECORD;
  v_user_id INTEGER;
  v_yr INTEGER := EXTRACT(YEAR FROM CURRENT_DATE)::int;
  v_mo INTEGER;
  v_start TEXT;
  v_end TEXT;
  v_month_names TEXT[] := ARRAY['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  v_bnk_coa INTEGER;
  v_csh_coa INTEGER;
  v_ppn_out_coa INTEGER;
  v_ppn_in_coa INTEGER;
  v_sales_coa INTEGER;
  v_maklon_coa INTEGER;
  v_ar_coa INTEGER;
  v_ar_ic_coa INTEGER;
  v_ap_coa INTEGER;
  v_ap_ic_coa INTEGER;
  v_clr_coa INTEGER;
  v_exp_coa INTEGER;
  v_cogs_coa INTEGER;
  v_bnk_jrn INTEGER;
BEGIN
  FOR rec IN SELECT id, code, company_role, workspace_owner_id FROM companies ORDER BY id ASC LOOP
    v_user_id := COALESCE(
      rec.workspace_owner_id,
      (SELECT uc.user_id FROM user_companies uc WHERE uc.company_id = rec.id AND uc.is_active = true ORDER BY uc.id ASC LIMIT 1),
      (SELECT id FROM users ORDER BY id ASC LIMIT 1)
    );
    IF v_user_id IS NULL THEN
      CONTINUE;
    END IF;

    -- Ensure new Step 7 accounts exist in each company's COA
    INSERT INTO chart_of_accounts (user_id, company_id, code, name, account_type, allow_reconcile)
    SELECT v_user_id, rec.id, a.code, a.name, a.account_type, a.allow_reconcile
    FROM (
      VALUES
        ('11110001', 'Kas', 'Bank dan Tunai', false),
        ('11120004', 'Bank', 'Bank dan Tunai', false),
        ('11210010', 'Piutang Dagang', 'Piutang', true),
        ('11210015', 'Piutang Intercompany Jasa Maklon', 'Piutang', true),
        ('11210030', 'PPN Masukan', 'Aktiva Lancar', false),
        ('11300180', 'Persediaan', 'Aktiva Lancar', false),
        ('11300210', 'Persediaan Dalam Perjalanan / Clearing Pembelian', 'Aktiva Lancar', false),
        ('21110010', 'Utang Usaha', 'Utang', true),
        ('21110025', 'Utang Intercompany Jasa Maklon', 'Utang', true),
        ('21210010', 'PPN Keluaran', 'Kewajiban Lancar', false),
        ('41100010', 'Penjualan Jasa Maklon Herbal', 'Pendapatan', false),
        ('41100020', 'Penjualan Produk Jadi Herbal', 'Pendapatan', false),
        ('51100010', 'Harga Pokok Penjualan Bahan Baku', 'Harga Pokok Penjualan', false),
        ('61600010', 'Beban Perlengkapan Kantor & ATK', 'Beban', false)
    ) AS a(code, name, account_type, allow_reconcile)
    WHERE NOT EXISTS (
      SELECT 1 FROM chart_of_accounts coa
      WHERE coa.company_id = rec.id AND coa.code = a.code
    );

    SELECT id INTO v_csh_coa FROM chart_of_accounts WHERE company_id = rec.id AND code = '11110001' LIMIT 1;
    SELECT id INTO v_bnk_coa FROM chart_of_accounts WHERE company_id = rec.id AND code = '11120004' LIMIT 1;
    SELECT id INTO v_ar_coa FROM chart_of_accounts WHERE company_id = rec.id AND code = '11210010' LIMIT 1;
    SELECT id INTO v_ar_ic_coa FROM chart_of_accounts WHERE company_id = rec.id AND code = '11210015' LIMIT 1;
    SELECT id INTO v_ppn_in_coa FROM chart_of_accounts WHERE company_id = rec.id AND code = '11210030' LIMIT 1;
    SELECT id INTO v_clr_coa FROM chart_of_accounts WHERE company_id = rec.id AND code = '11300210' LIMIT 1;
    SELECT id INTO v_ap_coa FROM chart_of_accounts WHERE company_id = rec.id AND code = '21110010' LIMIT 1;
    SELECT id INTO v_ap_ic_coa FROM chart_of_accounts WHERE company_id = rec.id AND code = '21110025' LIMIT 1;
    SELECT id INTO v_ppn_out_coa FROM chart_of_accounts WHERE company_id = rec.id AND code = '21210010' LIMIT 1;
    SELECT id INTO v_maklon_coa FROM chart_of_accounts WHERE company_id = rec.id AND code = '41100010' LIMIT 1;
    SELECT id INTO v_sales_coa FROM chart_of_accounts WHERE company_id = rec.id AND code = '41100020' LIMIT 1;
    SELECT id INTO v_cogs_coa FROM chart_of_accounts WHERE company_id = rec.id AND code = '51100010' LIMIT 1;
    SELECT id INTO v_exp_coa FROM chart_of_accounts WHERE company_id = rec.id AND code = '61600010' LIMIT 1;

    -- Default Journals (SAL, PUR, BNK1, CSH1, MISC, INV)
    INSERT INTO journals (company_id, code, name, journal_type, default_account_id, is_active)
    SELECT rec.id, j.code, j.name, j.jtype, j.def_acc, true
    FROM (
      VALUES
        ('SAL', 'Jurnal Penjualan (' || rec.code || ')', 'sales', CASE WHEN rec.company_role = 'manufacturer_maklon' THEN v_maklon_coa ELSE v_sales_coa END),
        ('PUR', 'Jurnal Pembelian (' || rec.code || ')', 'purchase', v_clr_coa),
        ('BNK1', 'Bank Operasional (' || rec.code || ')', 'bank', v_bnk_coa),
        ('CSH1', 'Kas Tunai (' || rec.code || ')', 'cash', v_csh_coa),
        ('MISC', 'Jurnal Memorial & Penyesuaian (' || rec.code || ')', 'general', NULL::integer),
        ('INV', 'Penilaian Persediaan (' || rec.code || ')', 'inventory', v_clr_coa)
    ) AS j(code, name, jtype, def_acc)
    WHERE NOT EXISTS (
      SELECT 1 FROM journals ex WHERE ex.company_id = rec.id AND ex.code = j.code
    );

    -- Default Tax Configurations (PPN 11% Keluaran & Masukan)
    INSERT INTO tax_configurations (company_id, code, name, tax_scope, rate, tax_account_id, is_active)
    SELECT rec.id, t.code, t.name, t.scope, t.rate, t.acc_id, true
    FROM (
      VALUES
        ('PPN-OUT-11', 'PPN Keluaran 11%', 'sales', 11.00, v_ppn_out_coa),
        ('PPN-IN-11', 'PPN Masukan 11%', 'purchase', 11.00, v_ppn_in_coa),
        ('PPN-0', 'Bebas PPN (0%)', 'sales', 0.00, NULL::integer)
    ) AS t(code, name, scope, rate, acc_id)
    WHERE NOT EXISTS (
      SELECT 1 FROM tax_configurations ex WHERE ex.company_id = rec.id AND ex.code = t.code
    );

    -- Default Bank Account
    SELECT id INTO v_bnk_jrn FROM journals WHERE company_id = rec.id AND code = 'BNK1' LIMIT 1;
    INSERT INTO bank_accounts (company_id, account_name, bank_name, account_number, coa_account_id, journal_id, is_active)
    SELECT rec.id, 'Rekening Operasional ' || rec.code, 'Bank BCA', '880-' || LPAD(rec.id::text, 4, '0') || '-001', v_bnk_coa, v_bnk_jrn, true
    WHERE NOT EXISTS (
      SELECT 1 FROM bank_accounts ba WHERE ba.company_id = rec.id
    );

    -- 12 Fiscal Periods for current year
    FOR v_mo IN 1..12 LOOP
      v_start := TO_CHAR(MAKE_DATE(v_yr, v_mo, 1), 'YYYY-MM-DD');
      v_end := TO_CHAR((MAKE_DATE(v_yr, v_mo, 1) + INTERVAL '1 month - 1 day')::date, 'YYYY-MM-DD');
      INSERT INTO fiscal_periods (company_id, name, year, month, start_date, end_date, status)
      SELECT rec.id, v_month_names[v_mo] || ' ' || v_yr::text, v_yr, v_mo, v_start, v_end, 'open'
      WHERE NOT EXISTS (
        SELECT 1 FROM fiscal_periods fp WHERE fp.company_id = rec.id AND fp.year = v_yr AND fp.month = v_mo
      );
    END LOOP;

    -- Per-company default account mapping
    INSERT INTO company_accounting_configs (
      company_id,
      ar_account_id,
      ar_intercompany_account_id,
      ap_account_id,
      ap_intercompany_account_id,
      sales_revenue_account_id,
      maklon_revenue_account_id,
      inventory_clearing_account_id,
      expense_default_account_id,
      ppn_out_account_id,
      ppn_in_account_id,
      bank_default_account_id,
      cash_default_account_id,
      cogs_account_id
    )
    VALUES (
      rec.id,
      v_ar_coa,
      v_ar_ic_coa,
      v_ap_coa,
      v_ap_ic_coa,
      v_sales_coa,
      v_maklon_coa,
      v_clr_coa,
      v_exp_coa,
      v_ppn_out_coa,
      v_ppn_in_coa,
      v_bnk_coa,
      v_csh_coa,
      v_cogs_coa
    )
    ON CONFLICT (company_id) DO NOTHING;
  END LOOP;
END $$;

COMMIT;
