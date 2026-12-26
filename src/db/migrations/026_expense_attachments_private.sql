-- ============================================================================
-- Migration 026: Private Expense Receipt Attachments
-- Makes expense_attachments.public_url nullable so receipts stored in the
-- private bucket ('expense-receipts') only persist storage_bucket + storage_path
-- and are served exclusively via short-lived signed URLs.
-- Idempotent and preserves existing column/data.
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'expense_attachments'
      AND column_name = 'public_url'
      AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE expense_attachments
      ALTER COLUMN public_url DROP NOT NULL;
  END IF;
END $$;
