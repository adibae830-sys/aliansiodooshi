/**
 * Idempotent staging data generator for payload & lookup benchmarking:
 *   - 10,000 products   (SKU prefix: STG-PRD-00001..10000)
 *   -  5,000 partners   (name prefix: [STG-00001..05000])
 *   - 25,000 stock lots (lot prefix: STG-LOT-00001..25000; ~20% qtyOnHand = 0)
 *   -  1,000 BoMs       (code prefix: STG-BOM-00001..01000) + 4,000 bom_lines
 *
 * SAFETY GUARDS:
 *   1. Refuses to run unless STAGING_CONFIRM=yes
 *   2. Refuses to run if DATABASE_URL is missing or malformed
 *   3. Refuses to run unless PROD_PROJECT_REF (or PROD_DB_REFS) is set
 *   4. Refuses to run if STAGING_PROJECT_REF equals PROD_PROJECT_REF / PROD_DB_REFS
 *   5. Refuses to run if DATABASE_URL matches PROD_PROJECT_REF / PROD_DB_REFS
 *      or contains a production marker (prod, production, live, main)
 *   6. Requires either STAGING_PROJECT_REF matching host/user pooler OR a staging
 *      marker (staging, stg, stage, localhost, 127.0.0.1)
 *
 * Usage (staging ONLY):
 *   STAGING_CONFIRM=yes STAGING_PROJECT_REF="<ref>" PROD_PROJECT_REF="<prod_ref>" \
 *   DATABASE_URL="postgresql://..." npx tsx scripts/seed-staging.ts
 */
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

export const SEED_COUNTS = {
  products: 10_000,
  partners: 5_000,
  stockLots: 25_000,
  boms: 1_000,
  bomLinesPerBom: 4,
  batchSize: 500,
} as const;

const STAGING_MARKERS = ['staging', 'stg', 'stage', 'localhost', '127.0.0.1'] as const;
const PRODUCTION_MARKERS = ['prod', 'production', 'live', 'main'] as const;

export interface SafeTargetResult {
  ok: true;
  sanitizedTarget: string;
}

export interface UnsafeTargetResult {
  ok: false;
  reason: string;
}

export function assertSafeStagingTarget(
  env: Record<string, string | undefined>
): SafeTargetResult | UnsafeTargetResult {
  if (String(env.STAGING_CONFIRM ?? '').trim() !== 'yes') {
    return {
      ok: false,
      reason: 'Refusing to seed: wajib set env STAGING_CONFIRM=yes.',
    };
  }

  const rawUrl = String(env.DATABASE_URL ?? '').trim();
  if (!rawUrl) {
    return {
      ok: false,
      reason: 'Refusing to seed: DATABASE_URL tidak ditemukan.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      ok: false,
      reason: 'Refusing to seed: format DATABASE_URL tidak valid.',
    };
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    return {
      ok: false,
      reason: `Refusing to seed: protokol DATABASE_URL tidak didukung (${parsed.protocol}).`,
    };
  }

  // Inspect only identity parts (hostname, username project ref, db pathname) — ignore query tricks
  const host = parsed.hostname.toLowerCase();
  const dbName = decodeURIComponent(parsed.pathname.replace(/^\/+/, '')).toLowerCase();
  const userPart = decodeURIComponent(parsed.username || '').toLowerCase();
  const identity = `${host}|${dbName}|${userPart}`;
  const poolerIdentity = `${host}|${userPart}`;
  const sanitizedTarget = `${host}:${parsed.port || '5432'}/${dbName || 'postgres'}`;

  const stagingRef = String(env.STAGING_PROJECT_REF ?? '').trim().toLowerCase();

  // Required explicit production project reference blocklist (comma-separated)
  const blockedRefs = [env.PROD_PROJECT_REF, env.PROD_DB_REFS]
    .filter(Boolean)
    .flatMap((v) => String(v).split(','))
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  if (blockedRefs.length === 0) {
    return {
      ok: false,
      reason: 'Refusing to seed: isi PROD_PROJECT_REF dengan kode project produksi agar bisa diblokir.',
    };
  }

  if (stagingRef && blockedRefs.includes(stagingRef)) {
    return {
      ok: false,
      reason: 'Refusing to seed: STAGING_PROJECT_REF sama dengan PROD_PROJECT_REF / PROD_DB_REFS.',
    };
  }

  for (const ref of blockedRefs) {
    if (identity.includes(ref)) {
      return {
        ok: false,
        reason: `Refusing to seed: DATABASE_URL cocok dengan project produksi yang diblokir (${sanitizedTarget}).`,
      };
    }
  }

  // Block any production marker word boundary (e.g. "db-prod", "herbal_production", "live")
  for (const marker of PRODUCTION_MARKERS) {
    const re = new RegExp(`(^|[^a-z0-9])${marker}([^a-z0-9]|$)`, 'i');
    if (re.test(identity)) {
      return {
        ok: false,
        reason: `Refusing to seed: terdeteksi penanda produksi "${marker}" pada target ${sanitizedTarget}.`,
      };
    }
  }

  // Staging marker satisfied by STAGING_PROJECT_REF matching host/pooler user, or legacy word markers
  const matchesStagingRef = Boolean(stagingRef) && poolerIdentity.includes(stagingRef);
  const hasStagingMarker = STAGING_MARKERS.some((marker) => {
    const escaped = marker.replace(/\./g, '\\.');
    if (marker === 'localhost' || marker === '127.0.0.1') {
      return host === marker;
    }
    const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    return re.test(identity);
  });

  if (!matchesStagingRef && !hasStagingMarker) {
    return {
      ok: false,
      reason: `Refusing to seed: DATABASE_URL (${sanitizedTarget}) tidak cocok dengan STAGING_PROJECT_REF dan tidak mengandung penanda staging (staging / stg / stage / localhost).`,
    };
  }

  return { ok: true, sanitizedTarget };
}

function pad(num: number, size: number): string {
  return String(num).padStart(size, '0');
}

export function buildStagingSku(index: number): string {
  return `STG-PRD-${pad(index, 5)}`;
}

export function buildStagingLotNumber(index: number): string {
  return `STG-LOT-${pad(index, 5)}`;
}

export function buildStagingBomCode(index: number): string {
  return `STG-BOM-${pad(index, 5)}`;
}

export function buildStagingPartnerName(index: number): string {
  const role = index % 5 === 0 ? 'Vendor' : index % 2 === 0 ? 'Mitra' : 'Klien';
  return `[STG-${pad(index, 5)}] PT Herbal ${role} Nusantara ${index}`;
}

async function resolveOwnerAndCompany(
  pool: Pool,
  env: Record<string, string | undefined>
): Promise<{ userId: number; companyId: number }> {
  const envUserId = Number(env.STAGING_USER_ID);
  const envCompanyId = Number(env.STAGING_COMPANY_ID);

  let userId = Number.isInteger(envUserId) && envUserId > 0 ? envUserId : 0;
  if (!userId) {
    const uRes = await pool.query<{ id: number }>(
      'SELECT id FROM users ORDER BY id ASC LIMIT 1'
    );
    if (uRes.rows.length === 0) {
      throw new Error(
        'Belum ada baris di tabel users. Login sekali di app staging atau set STAGING_USER_ID sebelum seeding.'
      );
    }
    userId = uRes.rows[0].id;
  }

  let companyId = Number.isInteger(envCompanyId) && envCompanyId > 0 ? envCompanyId : 0;
  if (!companyId) {
    const cRes = await pool.query<{ id: number }>(
      'SELECT id FROM companies ORDER BY id ASC LIMIT 1'
    );
    if (cRes.rows.length === 0) {
      throw new Error(
        'Belum ada baris di tabel companies. Jalankan migrasi & bootstrap staging atau set STAGING_COMPANY_ID.'
      );
    }
    companyId = cRes.rows[0].id;
  }

  return { userId, companyId };
}

async function seedPartners(pool: Pool, userId: number, companyId: number): Promise<number[]> {
  const existing = await pool.query<{ id: number; name: string }>(
    `SELECT id, name FROM partners WHERE user_id = $1 AND name LIKE '[STG-%' ORDER BY name ASC`,
    [userId]
  );
  const existingNames = new Set(existing.rows.map((r) => r.name));
  const toInsert: number[] = [];
  for (let i = 1; i <= SEED_COUNTS.partners; i++) {
    if (!existingNames.has(buildStagingPartnerName(i))) toInsert.push(i);
  }

  const cities = ['Jakarta', 'Bandung', 'Surabaya', 'Semarang', 'Yogyakarta', 'Solo', 'Bekasi'];
  const pTypes = ['client', 'supplier', 'both', 'customer', 'client'] as const;
  let inserted = 0;

  for (let start = 0; start < toInsert.length; start += SEED_COUNTS.batchSize) {
    const chunk = toInsert.slice(start, start + SEED_COUNTS.batchSize);
    const values: unknown[] = [];
    const tuples: string[] = [];
    chunk.forEach((idx, pos) => {
      const base = pos * 9;
      tuples.push(
        `($${base + 1}, $${base + 2}, true, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9})`
      );
      values.push(
        userId,
        companyId,
        buildStagingPartnerName(idx),
        pTypes[idx % pTypes.length],
        `0812${pad(idx, 8)}`,
        `stg-${pad(idx, 5)}@example.invalid`,
        cities[idx % cities.length],
        `Jl. Industri Staging No. ${idx}`,
        'Data dummy staging (idempotent)'
      );
    });
    await pool.query(
      `INSERT INTO partners (user_id, company_id, is_shared, name, partner_type, phone, email, city, address, notes)
       VALUES ${tuples.join(', ')}`,
      values
    );
    inserted += chunk.length;
  }

  const allRes = await pool.query<{ id: number }>(
    `SELECT id FROM partners WHERE user_id = $1 AND name LIKE '[STG-%' ORDER BY id ASC`,
    [userId]
  );
  console.log(`partners: inserted=${inserted}, total_staging=${allRes.rows.length}`);
  return allRes.rows.map((r) => r.id);
}

async function seedProducts(pool: Pool, userId: number, companyId: number): Promise<number[]> {
  const existing = await pool.query<{ id: number; sku: string }>(
    `SELECT id, sku FROM products WHERE user_id = $1 AND sku LIKE 'STG-PRD-%'`,
    [userId]
  );
  const existingSkus = new Set(existing.rows.map((r) => r.sku));
  const toInsert: number[] = [];
  for (let i = 1; i <= SEED_COUNTS.products; i++) {
    if (!existingSkus.has(buildStagingSku(i))) toInsert.push(i);
  }

  const herbs = [
    'Temulawak',
    'Kunyit',
    'Jahe Merah',
    'Sambiloto',
    'Meniran',
    'Pegagan',
    'Mengkudu',
    'Kencur',
    'Daun Kelor',
    'Habbatussauda',
  ];
  const forms = ['Kapsul', 'Ekstrak', 'Serbuk', 'Sirup', 'Botol PET', 'Box Karton', 'Label'];
  const cats = ['finished_good', 'raw_material', 'packaging'] as const;
  const uoms = ['Pcs', 'kg', 'gram', 'liter', 'botol', 'box'] as const;
  let inserted = 0;

  for (let start = 0; start < toInsert.length; start += SEED_COUNTS.batchSize) {
    const chunk = toInsert.slice(start, start + SEED_COUNTS.batchSize);
    const values: unknown[] = [];
    const tuples: string[] = [];
    chunk.forEach((idx, pos) => {
      const cat = idx <= 2000 ? cats[0] : idx <= 7500 ? cats[1] : cats[2];
      const uom = cat === 'finished_good' ? 'botol' : cat === 'raw_material' ? 'kg' : uoms[idx % uoms.length];
      const sku = buildStagingSku(idx);
      const barcode = `8999${pad(idx, 9)}`;
      const name = `${forms[idx % forms.length]} ${herbs[idx % herbs.length]} Staging #${pad(idx, 5)}`;
      const unitCost = 5_000 + (idx % 200) * 500;
      const salePrice = cat === 'finished_good' ? unitCost * 2 : 0;
      const canSell = cat === 'finished_good';
      const canPurchase = cat !== 'finished_good';
      const base = pos * 15;
      tuples.push(
        `($${base + 1}, $${base + 2}, true, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, 'factory', $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}, $${base + 11}, $${base + 12}, $${base + 13}, $${base + 14}, $${base + 15})`
      );
      values.push(
        userId,
        companyId,
        sku,
        barcode,
        name,
        cat,
        uom,
        unitCost,
        salePrice,
        String(10 + (idx % 50)),
        canSell,
        canPurchase,
        idx % 25 === 0,
        idx % 14,
        'staging-seed'
      );
    });
    await pool.query(
      `INSERT INTO products (
         user_id, company_id, is_shared, sku, barcode, name, category, ownership,
         uom, unit_cost, sale_price, min_stock, can_sell, can_purchase,
         is_favorite, delivery_lead_days, tags
       ) VALUES ${tuples.join(', ')}`,
      values
    );
    inserted += chunk.length;
  }

  const allRes = await pool.query<{ id: number }>(
    `SELECT id FROM products WHERE user_id = $1 AND sku LIKE 'STG-PRD-%' ORDER BY sku ASC`,
    [userId]
  );
  console.log(`products: inserted=${inserted}, total_staging=${allRes.rows.length}`);
  return allRes.rows.map((r) => r.id);
}

async function seedStockLots(
  pool: Pool,
  userId: number,
  companyId: number,
  productIds: number[]
): Promise<void> {
  if (productIds.length === 0) return;
  const existing = await pool.query<{ lot_number: string }>(
    `SELECT lot_number FROM stock_lots WHERE user_id = $1 AND lot_number LIKE 'STG-LOT-%'`,
    [userId]
  );
  const existingLots = new Set(existing.rows.map((r) => r.lot_number));
  const toInsert: number[] = [];
  for (let i = 1; i <= SEED_COUNTS.stockLots; i++) {
    if (!existingLots.has(buildStagingLotNumber(i))) toInsert.push(i);
  }

  const locs = ['WH-SHI/FG', 'WH-SHI/RM', 'WH-SHI/Packaging', 'WH-SHI/Quarantine'] as const;
  let inserted = 0;

  for (let start = 0; start < toInsert.length; start += SEED_COUNTS.batchSize) {
    const chunk = toInsert.slice(start, start + SEED_COUNTS.batchSize);
    const values: unknown[] = [];
    const tuples: string[] = [];
    chunk.forEach((idx, pos) => {
      const productId = productIds[(idx - 1) % productIds.length];
      // ~20% lots intentionally have qty_on_hand = 0 to test default empty-lot hiding
      const qtyOnHand = idx % 5 === 0 ? '0.00' : String((idx % 250) + 5);
      const isFg = (idx - 1) % productIds.length < 2000;
      const loc = isFg ? 'WH-SHI/FG' : locs[idx % locs.length];
      const stockStatus = loc === 'WH-SHI/Quarantine' ? 'quarantine' : 'available';
      const qcStatus = stockStatus === 'quarantine' ? 'pending' : 'passed';
      const year = 2027 + (idx % 3);
      const month = pad((idx % 12) + 1, 2);
      const day = pad((idx % 28) + 1, 2);
      const base = pos * 11;
      tuples.push(
        `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, 'shi_owned', $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}, $${base + 11})`
      );
      values.push(
        userId,
        companyId,
        companyId,
        companyId,
        stockStatus,
        productId,
        buildStagingLotNumber(idx),
        loc,
        qtyOnHand,
        `${year}-${month}-${day}`,
        qcStatus
      );
    });
    await pool.query(
      `INSERT INTO stock_lots (
         user_id, company_id, physical_company_id, owner_company_id, ownership_type,
         stock_status, product_id, lot_number, warehouse_location, qty_on_hand, expiry_date, qc_status
       ) VALUES ${tuples.join(', ')}`,
      values
    );
    inserted += chunk.length;
  }

  const totalRes = await pool.query<{ total: number; zero_cnt: number }>(
    `SELECT count(*)::int AS total,
            count(*) filter (where qty_on_hand::numeric = 0)::int AS zero_cnt
     FROM stock_lots WHERE user_id = $1 AND lot_number LIKE 'STG-LOT-%'`,
    [userId]
  );
  console.log(
    `stock_lots: inserted=${inserted}, total_staging=${totalRes.rows[0]?.total ?? 0}, zero_qty=${totalRes.rows[0]?.zero_cnt ?? 0}`
  );
}

async function seedBoms(
  pool: Pool,
  userId: number,
  companyId: number,
  productIds: number[],
  partnerIds: number[]
): Promise<void> {
  if (productIds.length < 2100) return;
  const existing = await pool.query<{ id: number; code: string }>(
    `SELECT id, code FROM boms WHERE user_id = $1 AND code LIKE 'STG-BOM-%'`,
    [userId]
  );
  const existingCodes = new Set(existing.rows.map((r) => r.code));
  const toInsert: number[] = [];
  for (let i = 1; i <= SEED_COUNTS.boms; i++) {
    if (!existingCodes.has(buildStagingBomCode(i))) toInsert.push(i);
  }

  const dosages = ['Kapsul', 'Sirup', 'Serbuk Instan', 'Teh Celup'] as const;
  let insertedBoms = 0;
  let insertedLines = 0;

  for (let start = 0; start < toInsert.length; start += 100) {
    const chunk = toInsert.slice(start, start + 100);
    const values: unknown[] = [];
    const tuples: string[] = [];
    chunk.forEach((idx, pos) => {
      const fgId = productIds[(idx - 1) % 2000];
      const clientId = partnerIds.length > 0 ? partnerIds[(idx - 1) % partnerIds.length] : null;
      const base = pos * 9;
      tuples.push(
        `($${base + 1}, $${base + 2}, true, $${base + 3}, 'v1.0', 'active', true, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, 'Terdaftar', 'manufacture', 'flexible', $${base + 8}, $${base + 9})`
      );
      values.push(
        userId,
        companyId,
        buildStagingBomCode(idx),
        fgId,
        clientId,
        String(100 + (idx % 5) * 50),
        dosages[idx % dosages.length],
        8_000 + (idx % 10) * 500,
        'Data dummy staging (idempotent)'
      );
    });

    const bomRes = await pool.query<{ id: number; code: string }>(
      `INSERT INTO boms (
         user_id, company_id, is_shared, code, version, version_status, is_active,
         product_id, client_id, batch_size, dosage_form, bpom_status, bom_type,
         consumption, maklon_fee_per_unit, notes
       ) VALUES ${tuples.join(', ')}
       RETURNING id, code`,
      values
    );
    insertedBoms += bomRes.rows.length;

    const lineValues: unknown[] = [];
    const lineTuples: string[] = [];
    let lPos = 0;
    for (const row of bomRes.rows) {
      const idx = Number(row.code.replace('STG-BOM-', '')) || 1;
      for (let j = 0; j < SEED_COUNTS.bomLinesPerBom; j++) {
        const compIdx = 2000 + ((idx * 7 + j * 13) % (productIds.length - 2000));
        const base = lPos * 5;
        lineTuples.push(`($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, 0, 'trading_owned')`);
        lineValues.push(userId, companyId, row.id, productIds[compIdx], String(0.5 + j * 0.75));
        lPos += 1;
      }
    }
    if (lineTuples.length > 0) {
      await pool.query(
        `INSERT INTO bom_lines (user_id, company_id, bom_id, component_id, qty_per_batch, allowance_pct, supply_source)
         VALUES ${lineTuples.join(', ')}`,
        lineValues
      );
      insertedLines += lineTuples.length;
    }
  }

  const totalRes = await pool.query<{ total: number }>(
    `SELECT count(*)::int AS total FROM boms WHERE user_id = $1 AND code LIKE 'STG-BOM-%'`,
    [userId]
  );
  console.log(
    `boms: inserted=${insertedBoms} (bom_lines=${insertedLines}), total_staging=${totalRes.rows[0]?.total ?? 0}`
  );
}

async function main() {
  const check = assertSafeStagingTarget(process.env);
  if (!check.ok) {
    console.error(`[SEED-STAGING BLOCKED] ${check.reason}`);
    process.exit(1);
  }

  console.log(`[SEED-STAGING] Target verified: ${check.sanitizedTarget}`);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const { userId, companyId } = await resolveOwnerAndCompany(pool, process.env);
    console.log(`[SEED-STAGING] Seeding under userId=${userId}, companyId=${companyId}`);
    const t0 = Date.now();
    const partnerIds = await seedPartners(pool, userId, companyId);
    const productIds = await seedProducts(pool, userId, companyId);
    await seedStockLots(pool, userId, companyId, productIds);
    await seedBoms(pool, userId, companyId, productIds, partnerIds);
    console.log(`[SEED-STAGING] Selesai dalam ${((Date.now() - t0) / 1000).toFixed(2)}s`);
  } finally {
    await pool.end();
  }
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((err) => {
    console.error('[SEED-STAGING ERROR]', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
