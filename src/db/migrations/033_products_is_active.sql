-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - PRODUCTS ARCHIVE SUPPORT (033)
-- Target: Supabase / PostgreSQL (idempotent & non-destructive).
--
-- Adds products.is_active so products can be archived/unarchived instead of
-- hard-deleted when referenced by historical transactions.
-- Archived products (is_active = false) are excluded from default lists and
-- product selection lookups.
-- ============================================================================

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_products_user_active
  ON products (user_id, is_active, id DESC);
