// ============================================================================
// EXPRESS ROUTER FOR /api/import/:entity/*
// Protected by requireAuth + requireCompanyContext + requirePermission('settings', 'import_data')
// + withCompanyContext (RLS transaction).
// ============================================================================

import crypto from 'node:crypto';
import express, { Router } from 'express';
import { db } from '../../db';
import {
  AuthRequest,
  requireAuth,
  requireCompanyContext,
  requirePermission,
  withCompanyContext,
} from '../../middleware/auth';
import {
  IMPORT_MAX_FILE_BYTES,
  IMPORT_MAX_TOTAL_ROWS,
  ImportEntityType,
  ImportNumberFormat,
  buildCsvTemplateString,
  groupRawBomRows,
  parseCsvText,
} from './normalize';
import {
  commitBomsImportBatch,
  commitPartnersImportBatch,
  commitProductsImportBatch,
  listImportBatches,
  previewBomsImport,
  previewPartnersImport,
  previewProductsImport,
  rollbackImportBatch,
} from './service';
import { parseXlsxBufferServer } from './xlsxParser';

function parseEntityParam(raw: string): ImportEntityType | null {
  if (raw === 'partners' || raw === 'partner') return 'partners';
  if (raw === 'products' || raw === 'product') return 'products';
  if (raw === 'boms' || raw === 'bom') return 'boms';
  return null;
}

function getActorContext(req: AuthRequest) {
  return {
    workspaceUserId: req.workspaceUserId!,
    actorUserId: req.dbUser?.id ?? req.workspaceUserId!,
    activeCompanyId: req.activeCompanyId!,
    activeCompanyCode: req.activeCompany?.code,
  };
}

export function createImportRouter(): Router {
  const router = Router();
  const importPerm = requirePermission('settings', 'import_data');

  // GET /api/import/:entity/template — download canonical CSV template
  router.get(
    '/:entity/template',
    requireAuth,
    requireCompanyContext(),
    importPerm,
    (req: AuthRequest, res) => {
      const entity = parseEntityParam(String(req.params.entity || ''));
      if (!entity) {
        return res.status(400).json({ error: 'Entitas impor tidak didukung.' });
      }
      const csv = buildCsvTemplateString(entity);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${entity}_template.csv"`);
      return res.send(csv);
    }
  );

  // POST /api/import/:entity/parse-file — server-side CSV / XLSX parser (exceljs stays server-only)
  router.post(
    '/:entity/parse-file',
    requireAuth,
    requireCompanyContext(),
    importPerm,
    express.json({ limit: '8mb' }),
    async (req: AuthRequest, res) => {
      try {
        const entity = parseEntityParam(String(req.params.entity || ''));
        if (!entity) {
          return res.status(400).json({ error: 'Entitas impor tidak didukung.' });
        }
        const fileName = String(req.body?.fileName || '').trim();
        const fileBase64 = String(req.body?.fileBase64 || '').trim();
        if (!fileName || !fileBase64) {
          return res.status(400).json({ error: 'fileName dan fileBase64 wajib diisi.' });
        }
        const lower = fileName.toLowerCase();
        if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx')) {
          return res.status(400).json({ error: 'Hanya berkas .csv atau .xlsx yang didukung.' });
        }

        const buffer = Buffer.from(fileBase64, 'base64');
        if (buffer.length === 0) {
          return res.status(400).json({ error: 'Berkas kosong.' });
        }
        if (buffer.length > IMPORT_MAX_FILE_BYTES) {
          return res.status(400).json({ error: 'Ukuran berkas melebihi batas maksimal 5 MB.' });
        }

        const fileSha256 = crypto.createHash('sha256').update(buffer).digest('hex');
        const parsed = lower.endsWith('.xlsx')
          ? await parseXlsxBufferServer(buffer)
          : parseCsvText(buffer.toString('utf8'));

        if (parsed.rows.length === 0) {
          return res.status(400).json({ error: 'Tidak ada baris data yang ditemukan dalam berkas.' });
        }
        if (parsed.rows.length > IMPORT_MAX_TOTAL_ROWS) {
          return res.status(400).json({
            error: `Jumlah baris melebihi batas maksimal ${IMPORT_MAX_TOTAL_ROWS.toLocaleString('id-ID')} baris.`,
          });
        }

        if (entity === 'boms') {
          const groupedBoms = groupRawBomRows(parsed.rows);
          if (groupedBoms.length === 0) {
            return res.status(400).json({ error: 'Tidak ada data BoM yang ditemukan dalam berkas.' });
          }
          return res.json({
            entityType: entity,
            fileName: fileName.slice(0, 200),
            fileSha256,
            headers: parsed.headers,
            totalRows: groupedBoms.length,
            rawRowCount: parsed.rows.length,
            rows: groupedBoms,
          });
        }

        return res.json({
          entityType: entity,
          fileName: fileName.slice(0, 200),
          fileSha256,
          headers: parsed.headers,
          totalRows: parsed.rows.length,
          rows: parsed.rows,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal membaca berkas impor.';
        return res.status(400).json({ error: msg });
      }
    }
  );

  // POST /api/import/:entity/preview — dry-run validation (max 500 rows/request)
  router.post(
    '/:entity/preview',
    requireAuth,
    requireCompanyContext(),
    importPerm,
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const entity = parseEntityParam(String(req.params.entity || ''));
        if (!entity) {
          return res.status(400).json({ error: 'Entitas impor tidak didukung.' });
        }
        const rows = req.body?.rows;
        const options = req.body?.options || {};
        const numberFormat: ImportNumberFormat =
          options.numberFormat === 'id-ID' ? 'id-ID' : 'en-US';
        const ctx = getActorContext(req);

        const headers = Array.isArray(options.headers)
          ? options.headers.map((h: unknown) => String(h ?? ''))
          : undefined;
        const result =
          entity === 'partners'
            ? await previewPartnersImport(db, ctx, rows, {
                batchCode: options.batchCode,
                rowOffset: options.rowOffset,
                shareToAllCompanies: Boolean(options.shareToAllCompanies),
                headers,
              })
            : entity === 'products'
              ? await previewProductsImport(db, ctx, rows, {
                  batchCode: options.batchCode,
                  rowOffset: options.rowOffset,
                  numberFormat,
                  shareToAllCompanies: Boolean(options.shareToAllCompanies),
                  allowSkuFallback: Boolean(options.allowSkuFallback),
                  roundUnitCost: Boolean(options.roundUnitCost),
                  headers,
                })
              : await previewBomsImport(db, ctx, rows, {
                  batchCode: options.batchCode,
                  rowOffset: options.rowOffset,
                  numberFormat,
                  shareToAllCompanies: Boolean(options.shareToAllCompanies),
                  dosageForm: options.dosageForm ? String(options.dosageForm) : undefined,
                  bpomStatus: options.bpomStatus ? String(options.bpomStatus) : undefined,
                  headers,
                });

        return res.json(result);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal memvalidasi pratinjau impor.';
        return res.status(400).json({ error: msg });
      }
    })
  );

  // POST /api/import/:entity/commit — commit one batch (max 500 rows/request)
  router.post(
    '/:entity/commit',
    requireAuth,
    requireCompanyContext(),
    importPerm,
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const entity = parseEntityParam(String(req.params.entity || ''));
        if (!entity) {
          return res.status(400).json({ error: 'Entitas impor tidak didukung.' });
        }
        const rows = req.body?.rows;
        const options = req.body?.options || {};
        const numberFormat: ImportNumberFormat =
          options.numberFormat === 'id-ID' ? 'id-ID' : 'en-US';
        const ctx = getActorContext(req);

        const result =
          entity === 'partners'
            ? await commitPartnersImportBatch(db, ctx, rows, {
                batchCode: String(options.batchCode || ''),
                fileName: options.fileName,
                fileSha256: options.fileSha256,
                rowOffset: options.rowOffset,
                shareToAllCompanies: Boolean(options.shareToAllCompanies),
                chunkIndex: options.chunkIndex,
                totalChunks: options.totalChunks,
              })
            : entity === 'products'
              ? await commitProductsImportBatch(db, ctx, rows, {
                  batchCode: String(options.batchCode || ''),
                  fileName: options.fileName,
                  fileSha256: options.fileSha256,
                  rowOffset: options.rowOffset,
                  numberFormat,
                  shareToAllCompanies: Boolean(options.shareToAllCompanies),
                  allowSkuFallback: Boolean(options.allowSkuFallback),
                  confirmSkuFallback: Boolean(options.confirmSkuFallback),
                  roundUnitCost: Boolean(options.roundUnitCost),
                  chunkIndex: options.chunkIndex,
                  totalChunks: options.totalChunks,
                })
              : await commitBomsImportBatch(db, ctx, rows, {
                  batchCode: String(options.batchCode || ''),
                  fileName: options.fileName,
                  fileSha256: options.fileSha256,
                  rowOffset: options.rowOffset,
                  numberFormat,
                  shareToAllCompanies: Boolean(options.shareToAllCompanies),
                  dosageForm: options.dosageForm ? String(options.dosageForm) : undefined,
                  bpomStatus: options.bpomStatus ? String(options.bpomStatus) : undefined,
                  chunkIndex: options.chunkIndex,
                  totalChunks: options.totalChunks,
                });

        return res.json(result);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal menjalankan commit impor.';
        return res.status(400).json({ error: msg });
      }
    })
  );

  // GET /api/import/:entity/batches — list import batches for active company
  router.get(
    '/:entity/batches',
    requireAuth,
    requireCompanyContext(),
    importPerm,
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const entity = parseEntityParam(String(req.params.entity || ''));
        if (!entity) {
          return res.status(400).json({ error: 'Entitas impor tidak didukung.' });
        }
        const batches = await listImportBatches(db, req.activeCompanyId!, entity);
        return res.json({ batches });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat riwayat batch impor.';
        return res.status(400).json({ error: msg });
      }
    })
  );

  // POST /api/import/:entity/batches/:batchCode/rollback — undo one batch safely
  router.post(
    '/:entity/batches/:batchCode/rollback',
    requireAuth,
    requireCompanyContext(),
    importPerm,
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const entity = parseEntityParam(String(req.params.entity || ''));
        if (!entity) {
          return res.status(400).json({ error: 'Entitas impor tidak didukung.' });
        }
        const result = await rollbackImportBatch(
          db,
          getActorContext(req),
          entity,
          String(req.params.batchCode || '')
        );
        return res.json(result);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal membatalkan batch impor.';
        return res.status(400).json({ error: msg });
      }
    })
  );

  return router;
}
