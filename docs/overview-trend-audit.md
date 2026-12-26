# Audit Tren Harian — Inventory > Overview

Tanggal audit: `2026-12-25`
Cakupan: 6 kartu dan 10 chip pada halaman **Inventory > Overview** (`src/components/odoo/OdooInventoryView.tsx`).

> **Prinsip integritas data**: tren harian ("jumlah item yang masih terbuka pada akhir hari `X`") hanya dihitung bila tabel memiliki **kolom tanggal masuk antrean** dan **kolom tanggal keluar antrean** yang benar-benar ditulis oleh logika backend. Jika salah satu tidak tersedia, chip ditandai **"tren tidak tersedia"** dan grafik tidak dikarang.

## Ringkasan Ketersediaan Tren

| # | Kartu | Chip | Arah `badIfUp` | Tren Harian | Tanggal Masuk | Tanggal Keluar |
|---|---|---|---|---|---|---|
| 1 | Karantina QC, Sortir & Reject (`qc_reject_warehouse`) | `GR` | `true` | **Tren tidak tersedia** | `created_at` / `received_date` | *(tidak ada)* |
| 1 | Karantina QC, Sortir & Reject (`qc_reject_warehouse`) | `Val. QC` | `true` | **Tersedia** | `qc_inspections.inspected_at` | `qc_inspections.stock_validated_at` |
| 1 | Karantina QC, Sortir & Reject (`qc_reject_warehouse`) | `Pickup` | `true` | **Tren tidak tersedia** | *(tidak ada timestamp masuk `waiting_pickup`)* | *(tidak ada `completed_at`/`cancelled_at`)* |
| 2 | Antrean Picking, Terima FG & Retur (`picking_fg`) | `Pick` | `true` | **Tersedia** *(catatan cancel)* | `component_picking_requests.created_at` | `component_picking_requests.picked_at` |
| 2 | Antrean Picking, Terima FG & Retur (`picking_fg`) | `FG` | `true` | **Tersedia (eksak)** | `fg_receipt_transfers.created_at` | `fg_receipt_transfers.received_at` |
| 2 | Antrean Picking, Terima FG & Retur (`picking_fg`) | `Retur` | `true` | **Tersedia (eksak)** | `COALESCE(material_returns.requested_at, created_at)` | `material_returns.received_at` |
| 3 | Penerimaan (`receipts`) | `Menunggu` | `true` | **Tren tidak tersedia** | `purchase_orders.created_at`, `client_material_receipts.created_at` | *(tidak ada `received_at` di kedua tabel)* |
| 4 | Order Pengiriman (`deliveries`) | `Aktif` | `false` | **Tren tidak tersedia** | *(tidak ada `confirmed_at`)* | *(tidak ada `delivered_at`/`done_at`/`cancelled_at`)* |
| 5 | Manufaktur (`manufacturing`) | `Batch` | `false` | **Tersedia** *(catatan cancel)* | `manufacturing_orders.created_at` | `COALESCE(completed_at, validated_at)` |
| 6 | Resupply Subkontraktor (`subcontract`) | `Bahan Klien` | `true` | **Tren tidak tersedia** | `client_material_receipts.created_at` | *(tidak ada `received_at`)* |

**Total**: 5 chip tersedia tren historis (`Val. QC`, `Pick`, `FG`, `Retur`, `Batch`), 5 chip **tren tidak tersedia** (`GR`, `Pickup`, `Menunggu`, `Aktif`, `Bahan Klien`).

---

## Rincian per Kartu & Chip

### 1. Karantina QC, Sortir & Reject (`qc_reject_warehouse`) — `badIfUp = true`

#### Chip `GR`
- **Filter angka sekarang** (`OdooInventoryView.tsx:466–468`):
  ```ts
  (data.goodsReceipts || []).filter(
    (g) => g.status === 'quarantined' || g.status === 'qc_pending' || g.status === 'qc_in_progress'
  ).length
  ```
- **Cakupan RLS / perusahaan** (`src/db/erp.ts:1565–1571`): `company_id IN scope OR owner_company_id IN scope`.
- **Kolom tanggal tersedia** (`goods_receipts`, `src/db/schema.ts:1259–1284`):
  - Masuk: `created_at` (`timestamp`), `received_date` (`text YYYY-MM-DD`).
  - Keluar: **tidak ada** (`completed_at`, `rejected_at`, `updated_at` tidak tersedia).
- **Status tren**: **Tren tidak tersedia**.
- **Alasan & rekomendasi**: tidak ada timestamp saat GR selesai (`completed`) atau ditolak (`rejected`). Jika kelak ingin mengaktifkan tren, tambahkan kolom `closed_at` / `completed_at` pada `goods_receipts`.

#### Chip `Val. QC`
- **Filter angka sekarang** (`OdooInventoryView.tsx:469–471`):
  ```ts
  (data.qcInspections || []).filter(
    (q) => q.qcStage === 'incoming' && q.workflowStatus === 'finalized'
  ).length
  ```
- **Cakupan RLS / perusahaan** (`src/db/erp.ts:1578–1584`): `company_id IN scope OR owner_company_id IN scope`.
- **Kolom tanggal tersedia** (`qc_inspections`, `src/db/schema.ts:1306–1341`):
  - Masuk antrean `finalized`: `inspected_at` (`timestamp`), ditulis oleh `decideQcIncoming` (`src/db/erp.ts:13015`) dan `confirmQcSorting` (`src/db/erp.ts:13181`) saat `workflowStatus` menjadi `'finalized'`.
  - Keluar antrean `stock_validated`: `stock_validated_at` (`timestamp`), ditulis oleh `validateQcIncomingStockMove` (`src/db/erp.ts:13515`).
- **Status tren**: **Tersedia**.
- **Formula SQL akhir hari `d`**:
  ```sql
  qc.qc_stage = 'incoming'
  AND qc.workflow_status IN ('finalized', 'stock_validated')
  AND qc.inspected_at IS NOT NULL
  AND qc.inspected_at < d.day + INTERVAL '1 day'
  AND (
    qc.workflow_status = 'finalized'
    OR qc.stock_validated_at IS NULL
    OR qc.stock_validated_at >= d.day + INTERVAL '1 day'
  )
  ```

#### Chip `Pickup`
- **Filter angka sekarang** (`OdooInventoryView.tsx:472–474`):
  ```ts
  (data.vendorReturns || []).filter(
    (v) => v.status === 'waiting_pickup' || v.status === 'partially_returned'
  ).length
  ```
- **Cakupan RLS / perusahaan** (`src/db/erp.ts:1620–1630`): `company_id IN scope OR buyer_company_id IN scope OR owner_company_id IN scope`.
- **Kolom tanggal tersedia** (`vendor_returns`, `src/db/schema.ts:1412–1439`):
  - `created_at` (dibuat saat status awal `'waiting_purchasing'`, **bukan** `'waiting_pickup'`).
  - `updated_at` (berubah oleh setiap suntingan catatan/jadwal).
  - `pickup_scheduled_date` (`text YYYY-MM-DD` — dipakai untuk indikator **terlambat**).
  - Keluar: **tidak ada** `completed_at` / `cancelled_at`.
- **Status tren**: **Tren tidak tersedia**.
- **Alasan & rekomendasi**: waktu masuk status `waiting_pickup` dan waktu selesai/batal tidak disimpan secara khusus.

---

### 2. Antrean Picking, Terima FG & Retur (`picking_fg`) — `badIfUp = true`

#### Chip `Pick`
- **Filter angka sekarang** (`OdooInventoryView.tsx:461–463`):
  ```ts
  componentPickings.filter(
    (p) => p.status === 'waiting_warehouse' || p.status === 'partially_picked'
  ).length
  ```
- **Cakupan RLS / perusahaan** (`src/db/erp.ts:1533–1542`): `company_id IN scope OR owner_company_id IN scope`.
- **Kolom tanggal tersedia** (`component_picking_requests`, `src/db/schema.ts:930–960`):
  - Masuk: `created_at` (`timestamp`, dibuat dengan `status = 'waiting_warehouse'`).
  - Keluar: `picked_at` (`timestamp`, ditulis oleh `pickComponentRequest` di `src/db/erp.ts:10040`).
  - **Temuan penting**: `pickComponentRequest` juga mengisi `picked_at` saat status masih `'partially_picked'` (`erp.ts:10034–10040`). Oleh karena itu query SQL memeriksa status eksplisit agar baris `partially_picked` tetap terhitung terbuka pada hari ini.
  - **Keterbatasan cancel**: `cancelComponentPicking` (`erp.ts:10262`) dan `cancelManufacturingOrder` (`erp.ts:12134`) tidak mengisi `cancelled_at`, sehingga dokumen berstatus `'cancelled'` dikecualikan dari seri historis.
- **Status tren**: **Tersedia** (dengan pengecualian cancel tanpa `cancelled_at`).
- **Formula SQL akhir hari `d`**:
  ```sql
  cpr.status <> 'cancelled'
  AND cpr.created_at < d.day + INTERVAL '1 day'
  AND (
    cpr.status IN ('waiting_warehouse', 'partially_picked')
    OR (
      cpr.status IN ('picked_by_warehouse', 'received_by_production', 'done')
      AND (cpr.picked_at IS NULL OR cpr.picked_at >= d.day + INTERVAL '1 day')
    )
  )
  ```

#### Chip `FG`
- **Filter angka sekarang** (`OdooInventoryView.tsx:464`):
  ```ts
  fgTransfers.filter((f) => f.status === 'pending_warehouse').length
  ```
- **Cakupan RLS / perusahaan** (`src/db/erp.ts:1489–1498`): `company_id IN scope OR owner_company_id IN scope`.
- **Kolom tanggal tersedia** (`fg_receipt_transfers`, `src/db/schema.ts:1006–1043`):
  - Masuk: `created_at` (`timestamp`, dibuat dengan `status = 'pending_warehouse'`).
  - Keluar: `received_at` (`timestamp`, ditulis oleh `receiveFgTransfer` di `src/db/erp.ts:11735` saat `status = 'received'`).
- **Status tren**: **Tersedia (eksak)** — hanya terdapat dua status tanpa jalur batal.
- **Formula SQL akhir hari `d`**:
  ```sql
  fgt.created_at < d.day + INTERVAL '1 day'
  AND (
    fgt.status = 'pending_warehouse'
    OR fgt.received_at IS NULL
    OR fgt.received_at >= d.day + INTERVAL '1 day'
  )
  ```

#### Chip `Retur`
- **Filter angka sekarang** (`OdooInventoryView.tsx:465`):
  ```ts
  materialReturns.filter((r) => r.status === 'requested').length
  ```
- **Cakupan RLS / perusahaan** (`src/db/erp.ts:1549–1558`): `company_id IN scope OR owner_company_id IN scope`.
- **Kolom tanggal tersedia** (`material_returns`, `src/db/schema.ts:1045–1073`):
  - Masuk: `COALESCE(requested_at, created_at)` (`timestamp`).
  - Keluar: `received_at` (`timestamp`, ditulis oleh `receiveMaterialReturn` di `src/db/erp.ts:12058` saat `status = 'received_by_warehouse'`).
- **Status tren**: **Tersedia (eksak)** — tidak ada update pembatalan aktif di backend (`cancelled` dikecualikan untuk keamanan skema).
- **Formula SQL akhir hari `d`**:
  ```sql
  mr.status <> 'cancelled'
  AND COALESCE(mr.requested_at, mr.created_at) < d.day + INTERVAL '1 day'
  AND (
    mr.status = 'requested'
    OR (
      mr.status = 'received_by_warehouse'
      AND (mr.received_at IS NULL OR mr.received_at >= d.day + INTERVAL '1 day')
    )
  )
  ```

---

### 3. Penerimaan (`receipts`) — `badIfUp = true`

#### Chip `Menunggu`
- **Filter angka sekarang** (`OdooInventoryView.tsx:492–493, 536`):
  ```ts
  data.purchaseOrders.filter((p) => p.state !== 'received').length +
  data.clientMaterialReceipts.filter((c) => c.state !== 'received').length
  ```
- **Kolom tanggal tersedia**:
  - `purchase_orders` (`src/db/schema.ts:1139–1191`): `created_at`, `expected_date` (dipakai untuk indikator **terlambat**). **Tidak ada `received_at` / `closed_at`**.
  - `client_material_receipts` (`src/db/schema.ts:1232–1257`): `created_at`. **Tidak ada `received_at`**.
- **Status tren**: **Tren tidak tersedia**.

---

### 4. Order Pengiriman (`deliveries`) — `badIfUp = false`

#### Chip `Aktif`
- **Filter angka sekarang** (`OdooInventoryView.tsx:494–496`):
  ```ts
  data.salesOrders.filter((s) =>
    ['confirmed', 'locked', 'in_production', 'ready'].includes(s.state)
  ).length
  ```
- **Kolom tanggal tersedia** (`sales_orders`, `src/db/schema.ts:569–611`): `created_at`, `order_date`, `commitment_date` (dipakai untuk indikator **terlambat**), `expiry_date`, `quotation_sent_at`. **Tidak ada `confirmed_at`, `delivered_at`, `done_at`, atau `cancelled_at`**.
- **Status tren**: **Tren tidak tersedia**.

---

### 5. Manufaktur (`manufacturing`) — `badIfUp = false`

#### Chip `Batch`
- **Filter angka sekarang** (`OdooInventoryView.tsx:497–499`):
  ```ts
  data.manufacturingOrders.filter(
    (m) => m.stage !== 'done' && m.stage !== 'cancelled'
  ).length
  ```
- **Cakupan RLS / perusahaan** (`src/db/erp.ts:1240–1253`): `user_id = workspaceUserId AND (company_id IN scope OR owner_company_id IN scope)`.
- **Kolom tanggal tersedia** (`manufacturing_orders`, `src/db/schema.ts:814–865`):
  - Masuk: `created_at` (`timestamp`), `scheduled_date` (`text YYYY-MM-DD`, dipakai untuk indikator **terlambat**).
  - Keluar selesai: `completed_at` / `validated_at` (`timestamp`), ditulis oleh `validateMoCompletion` (`erp.ts:11120–11121`) dan `receiveFgTransfer` (`erp.ts:11745`).
  - **Keterbatasan cancel**: `cancelManufacturingOrder` (`erp.ts:12155`) tidak mengisi `cancelled_at` sehingga MO berstatus `'cancelled'` dikecualikan dari seri historis.
- **Status tren**: **Tersedia** (dengan pengecualian cancel tanpa `cancelled_at`).
- **Formula SQL akhir hari `d`**:
  ```sql
  mo.user_id = $workspaceUserId
  AND mo.stage <> 'cancelled'
  AND mo.created_at < d.day + INTERVAL '1 day'
  AND (
    mo.stage <> 'done'
    OR COALESCE(mo.completed_at, mo.validated_at) IS NULL
    OR COALESCE(mo.completed_at, mo.validated_at) >= d.day + INTERVAL '1 day'
  )
  ```

---

### 6. Resupply Subkontraktor (`subcontract`) — `badIfUp = true`

#### Chip `Bahan Klien`
- **Filter angka sekarang** (`OdooInventoryView.tsx:493, 568`):
  ```ts
  data.clientMaterialReceipts.filter((c) => c.state !== 'received').length
  ```
- **Kolom tanggal tersedia** (`client_material_receipts`, `src/db/schema.ts:1232–1257`): `created_at`. **Tidak ada `received_at`**.
- **Status tren**: **Tren tidak tersedia**.

---

## Indikator Titik Status (Normal / Terlambat)

Titik kuning di header kartu hanya memakai tanggal jatuh tempo / jadwal yang benar-benar ada di skema (tanpa mengarang SLA baru):
- `qc_reject_warehouse`: `vendor_returns.pickup_scheduled_date < hari_ini` (saat `waiting_pickup` / `partially_returned`).
- `picking_fg`: `component_picking_requests` terbuka yang MO induknya memiliki `scheduled_date < hari_ini`.
- `receipts`: `purchase_orders.expected_date < hari_ini` (saat `state !== 'received'`).
- `deliveries`: `sales_orders.commitment_date < hari_ini` (saat `state IN ('confirmed','locked','in_production','ready')`).
- `manufacturing`: `manufacturing_orders.scheduled_date < hari_ini` (saat `stage NOT IN ('done','cancelled')`).
- `subcontract`: `client_material_receipts` terbuka yang MO induknya memiliki `scheduled_date < hari_ini`.
