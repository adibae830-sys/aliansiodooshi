-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - DECIMAL TAX RATE SUPPORT (031)
-- Target: Supabase / PostgreSQL (idempotent & non-destructive).
--
-- Aligns sales_order_lines.tax_rate and invoice_lines.tax_rate with
-- repair_order_lines.tax_rate / repair_order_operations.tax_rate (NUMERIC(5,2))
-- so fractional tax rates (e.g. 1.1%, 2.2%, 11.5%) are stored without rounding.
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'sales_order_lines'
      AND column_name = 'tax_rate'
      AND data_type <> 'numeric'
  ) THEN
    ALTER TABLE sales_order_lines
      ALTER COLUMN tax_rate DROP DEFAULT,
      ALTER COLUMN tax_rate TYPE NUMERIC(5, 2) USING tax_rate::numeric(5, 2),
      ALTER COLUMN tax_rate SET DEFAULT 0,
      ALTER COLUMN tax_rate SET NOT NULL;
    RAISE NOTICE 'Altered sales_order_lines.tax_rate to NUMERIC(5,2).';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'invoice_lines'
      AND column_name = 'tax_rate'
      AND data_type <> 'numeric'
  ) THEN
    ALTER TABLE invoice_lines
      ALTER COLUMN tax_rate DROP DEFAULT,
      ALTER COLUMN tax_rate TYPE NUMERIC(5, 2) USING tax_rate::numeric(5, 2),
      ALTER COLUMN tax_rate SET DEFAULT 0,
      ALTER COLUMN tax_rate SET NOT NULL;
    RAISE NOTICE 'Altered invoice_lines.tax_rate to NUMERIC(5,2).';
  END IF;
END
$$;
