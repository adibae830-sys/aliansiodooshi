import { and, asc, eq } from 'drizzle-orm';
import { db, rawDb } from './index.ts';
import {
  documentPrintTemplatesCache,
  invalidateDocumentPrintTemplatesCache,
} from './cache.ts';
import { writeAuditLog } from './companies.ts';
import { documentPrintTemplates } from './schema.ts';
import {
  buildDefaultDocumentPrintTemplate,
  DocumentPrintTemplateConfig,
  isValidTemplateDocumentType,
  normalizeDocumentPrintTemplate,
  TemplateDocumentType,
  VALID_ORIENTATIONS,
  VALID_PAPER_SIZES,
  VALID_TEMPLATE_DOCUMENT_TYPES,
} from '../lib/documentPrintTemplates.ts';

export class DocumentPrintTemplateError extends Error {
  status: number;
  code: string;

  constructor(code: string, status: number, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function getPgCode(err: unknown): string | undefined {
  const errObj = err as { code?: string; cause?: { code?: string } };
  return errObj?.code || errObj?.cause?.code;
}

function handleWriteError(err: unknown): never {
  const code = getPgCode(err);
  if (code === '42P01') {
    throw new DocumentPrintTemplateError(
      'PRINT_TEMPLATES_TABLE_MISSING',
      503,
      'Tabel document_print_templates belum tersedia di database. Jalankan migrasi 014 & 015 terlebih dahulu.'
    );
  }
  if (code === '23514') {
    throw new DocumentPrintTemplateError(
      'PRINT_TEMPLATES_MIGRATION_REQUIRED',
      503,
      'Skema constraint document_print_templates di database perlu diperbarui. Jalankan migrasi src/db/migrations/015_document_print_templates_v2.sql di SQL Editor Supabase.'
    );
  }
  throw err;
}

export function assertValidTemplateDocumentType(raw: string): TemplateDocumentType {
  if (!isValidTemplateDocumentType(raw)) {
    throw new DocumentPrintTemplateError(
      'INVALID_DOCUMENT_TYPE',
      400,
      `Jenis dokumen "${raw}" tidak valid. Pilihan: ${VALID_TEMPLATE_DOCUMENT_TYPES.join(', ')}.`
    );
  }
  return raw;
}

/**
 * Lists all document print templates for the active company (using db inside RLS context).
 * Falls back cleanly to defaults if migration 014/015 has not been applied yet.
 */
export async function listCompanyDocumentPrintTemplates(
  companyId: number
): Promise<DocumentPrintTemplateConfig[]> {
  try {
    const rows = await db
      .select()
      .from(documentPrintTemplates)
      .where(
        and(
          eq(documentPrintTemplates.companyId, companyId),
          eq(documentPrintTemplates.isActive, true)
        )
      )
      .orderBy(asc(documentPrintTemplates.id));

    const byType = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      const existing = byType.get(row.documentType);
      if (!existing || row.isDefault) {
        byType.set(row.documentType, row);
      }
    }

    return VALID_TEMPLATE_DOCUMENT_TYPES.map((docType) => {
      const row = byType.get(docType);
      const normalized = normalizeDocumentPrintTemplate(companyId, docType, row ?? null);
      documentPrintTemplatesCache.set(`${companyId}:${docType}`, normalized, 30000);
      return normalized;
    });
  } catch (err) {
    if (getPgCode(err) === '42P01') {
      return VALID_TEMPLATE_DOCUMENT_TYPES.map((docType) =>
        buildDefaultDocumentPrintTemplate(companyId, docType)
      );
    }
    throw err;
  }
}

/**
 * Reads template for active company inside RLS context (used by Settings UI/API).
 */
export async function getCompanyDocumentPrintTemplate(
  companyId: number,
  documentType: TemplateDocumentType
): Promise<DocumentPrintTemplateConfig> {
  const cacheKey = `${companyId}:${documentType}`;
  const cached = documentPrintTemplatesCache.get(cacheKey) as
    | DocumentPrintTemplateConfig
    | undefined;
  if (cached) {
    return structuredClone(cached);
  }

  try {
    const rows = await db
      .select()
      .from(documentPrintTemplates)
      .where(
        and(
          eq(documentPrintTemplates.companyId, companyId),
          eq(documentPrintTemplates.documentType, documentType),
          eq(documentPrintTemplates.isActive, true)
        )
      )
      .orderBy(asc(documentPrintTemplates.id));

    const preferred = rows.find((r) => r.isDefault) ?? rows[0] ?? null;
    const normalized = normalizeDocumentPrintTemplate(companyId, documentType, preferred);
    documentPrintTemplatesCache.set(cacheKey, normalized, 30000);
    return structuredClone(normalized);
  } catch (err) {
    if (getPgCode(err) === '42P01') {
      return buildDefaultDocumentPrintTemplate(companyId, documentType);
    }
    throw err;
  }
}

/**
 * Reads the document owner company's template for PDF rendering.
 * Uses `db` when ownerCompanyId === activeCompanyId, or `rawDb` when Trading prints
 * a linked PT SHI internal_do / delivery_instruction after RBAC & link checks pass.
 */
export async function getDocumentPrintTemplateForPdf(
  ownerCompanyId: number,
  activeCompanyId: number,
  documentType: TemplateDocumentType
): Promise<DocumentPrintTemplateConfig> {
  const cacheKey = `${ownerCompanyId}:${documentType}`;
  const cached = documentPrintTemplatesCache.get(cacheKey) as
    | DocumentPrintTemplateConfig
    | undefined;
  if (cached) {
    return structuredClone(cached);
  }

  try {
    const queryDb = ownerCompanyId === activeCompanyId ? db : rawDb;
    const rows = await queryDb
      .select()
      .from(documentPrintTemplates)
      .where(
        and(
          eq(documentPrintTemplates.companyId, ownerCompanyId),
          eq(documentPrintTemplates.documentType, documentType),
          eq(documentPrintTemplates.isActive, true)
        )
      )
      .orderBy(asc(documentPrintTemplates.id));

    const preferred = rows.find((r) => r.isDefault) ?? rows[0] ?? null;
    const normalized = normalizeDocumentPrintTemplate(ownerCompanyId, documentType, preferred);
    documentPrintTemplatesCache.set(cacheKey, normalized, 30000);
    return structuredClone(normalized);
  } catch (err) {
    if (getPgCode(err) === '42P01') {
      return buildDefaultDocumentPrintTemplate(ownerCompanyId, documentType);
    }
    throw err;
  }
}

export async function upsertCompanyDocumentPrintTemplate(
  companyId: number,
  actorUserId: number,
  documentType: TemplateDocumentType,
  input: Record<string, unknown>
): Promise<DocumentPrintTemplateConfig> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new DocumentPrintTemplateError(
      'INVALID_PAYLOAD',
      400,
      'Payload konfigurasi template cetak tidak valid.'
    );
  }

  if (
    input.paperSize !== undefined &&
    (typeof input.paperSize !== 'string' ||
      !VALID_PAPER_SIZES.includes(input.paperSize as (typeof VALID_PAPER_SIZES)[number]))
  ) {
    throw new DocumentPrintTemplateError(
      'INVALID_PAPER_SIZE',
      400,
      `Ukuran kertas tidak valid. Pilihan: ${VALID_PAPER_SIZES.join(', ')}.`
    );
  }

  if (
    input.orientation !== undefined &&
    (typeof input.orientation !== 'string' ||
      !VALID_ORIENTATIONS.includes(input.orientation as (typeof VALID_ORIENTATIONS)[number]))
  ) {
    throw new DocumentPrintTemplateError(
      'INVALID_ORIENTATION',
      400,
      'Orientasi halaman tidak valid. Pilih portrait atau landscape.'
    );
  }

  for (const field of ['marginTopMm', 'marginRightMm', 'marginBottomMm', 'marginLeftMm'] as const) {
    if (input[field] !== undefined) {
      const val = Number(input[field]);
      if (!Number.isFinite(val) || val < 2 || val > 40) {
        throw new DocumentPrintTemplateError(
          'INVALID_MARGIN',
          400,
          `Margin (${field}) harus antara 2 mm hingga 40 mm.`
        );
      }
    }
  }

  const existing = await getCompanyDocumentPrintTemplate(companyId, documentType);
  const merged = normalizeDocumentPrintTemplate(companyId, documentType, {
    ...existing,
    name: typeof input.name === 'string' && input.name.trim() ? input.name.trim() : 'Default',
    isDefault: true,
    isActive: typeof input.isActive === 'boolean' ? input.isActive : true,
    paperSize:
      typeof input.paperSize === 'string' ? input.paperSize : existing.paperSize,
    orientation:
      typeof input.orientation === 'string' ? input.orientation : existing.orientation,
    marginTopMm:
      input.marginTopMm !== undefined ? Number(input.marginTopMm) : existing.marginTopMm,
    marginRightMm:
      input.marginRightMm !== undefined ? Number(input.marginRightMm) : existing.marginRightMm,
    marginBottomMm:
      input.marginBottomMm !== undefined ? Number(input.marginBottomMm) : existing.marginBottomMm,
    marginLeftMm:
      input.marginLeftMm !== undefined ? Number(input.marginLeftMm) : existing.marginLeftMm,
    headerConfig:
      input.headerConfig && typeof input.headerConfig === 'object'
        ? { ...existing.headerConfig, ...(input.headerConfig as Record<string, unknown>) }
        : existing.headerConfig,
    footerConfig:
      input.footerConfig && typeof input.footerConfig === 'object'
        ? { ...existing.footerConfig, ...(input.footerConfig as Record<string, unknown>) }
        : existing.footerConfig,
    tableConfig:
      input.tableConfig && typeof input.tableConfig === 'object'
        ? input.tableConfig
        : existing.tableConfig,
    signatureConfig:
      input.signatureConfig && typeof input.signatureConfig === 'object'
        ? input.signatureConfig
        : existing.signatureConfig,
  });

  const now = new Date();
  try {
    await db
      .insert(documentPrintTemplates)
      .values({
        companyId,
        documentType,
        name: merged.name,
        isDefault: true,
        isActive: merged.isActive,
        paperSize: merged.paperSize,
        orientation: merged.orientation,
        marginTopMm: merged.marginTopMm,
        marginRightMm: merged.marginRightMm,
        marginBottomMm: merged.marginBottomMm,
        marginLeftMm: merged.marginLeftMm,
        headerConfig: merged.headerConfig,
        footerConfig: merged.footerConfig,
        tableConfig: merged.tableConfig,
        signatureConfig: merged.signatureConfig,
        createdAt: now,
        updatedAt: now,
        updatedByUserId: actorUserId,
      })
      .onConflictDoUpdate({
        target: [
          documentPrintTemplates.companyId,
          documentPrintTemplates.documentType,
          documentPrintTemplates.name,
        ],
        set: {
          isDefault: true,
          isActive: merged.isActive,
          paperSize: merged.paperSize,
          orientation: merged.orientation,
          marginTopMm: merged.marginTopMm,
          marginRightMm: merged.marginRightMm,
          marginBottomMm: merged.marginBottomMm,
          marginLeftMm: merged.marginLeftMm,
          headerConfig: merged.headerConfig,
          footerConfig: merged.footerConfig,
          tableConfig: merged.tableConfig,
          signatureConfig: merged.signatureConfig,
          updatedAt: now,
          updatedByUserId: actorUserId,
        },
      });

    invalidateDocumentPrintTemplatesCache(companyId);

    const [saved] = await db
      .select()
      .from(documentPrintTemplates)
      .where(
        and(
          eq(documentPrintTemplates.companyId, companyId),
          eq(documentPrintTemplates.documentType, documentType),
          eq(documentPrintTemplates.name, merged.name)
        )
      )
      .limit(1);

    const normalized = normalizeDocumentPrintTemplate(companyId, documentType, saved ?? null);
    documentPrintTemplatesCache.set(`${companyId}:${documentType}`, normalized, 30000);

    await writeAuditLog(db, {
      companyId,
      userId: actorUserId,
      action: 'UPDATE_PRINT_TEMPLATE',
      entityType: 'document_print_template',
      entityId: saved?.id ?? null,
      summary: `Memperbarui template cetak dokumen ${documentType} (${normalized.paperSize} ${normalized.orientation})`,
      beforeJson: JSON.stringify(existing),
      afterJson: JSON.stringify(normalized),
    });

    return normalized;
  } catch (err) {
    handleWriteError(err);
  }
}

export async function resetCompanyDocumentPrintTemplate(
  companyId: number,
  actorUserId: number,
  documentType: TemplateDocumentType
): Promise<DocumentPrintTemplateConfig> {
  const existing = await getCompanyDocumentPrintTemplate(companyId, documentType);
  const def = buildDefaultDocumentPrintTemplate(companyId, documentType);
  const now = new Date();

  try {
    await db
      .insert(documentPrintTemplates)
      .values({
        companyId,
        documentType,
        name: 'Default',
        isDefault: true,
        isActive: true,
        paperSize: def.paperSize,
        orientation: def.orientation,
        marginTopMm: def.marginTopMm,
        marginRightMm: def.marginRightMm,
        marginBottomMm: def.marginBottomMm,
        marginLeftMm: def.marginLeftMm,
        headerConfig: def.headerConfig,
        footerConfig: def.footerConfig,
        tableConfig: def.tableConfig,
        signatureConfig: def.signatureConfig,
        createdAt: now,
        updatedAt: now,
        updatedByUserId: actorUserId,
      })
      .onConflictDoUpdate({
        target: [
          documentPrintTemplates.companyId,
          documentPrintTemplates.documentType,
          documentPrintTemplates.name,
        ],
        set: {
          isDefault: true,
          isActive: true,
          paperSize: def.paperSize,
          orientation: def.orientation,
          marginTopMm: def.marginTopMm,
          marginRightMm: def.marginRightMm,
          marginBottomMm: def.marginBottomMm,
          marginLeftMm: def.marginLeftMm,
          headerConfig: def.headerConfig,
          footerConfig: def.footerConfig,
          tableConfig: def.tableConfig,
          signatureConfig: def.signatureConfig,
          updatedAt: now,
          updatedByUserId: actorUserId,
        },
      });

    invalidateDocumentPrintTemplatesCache(companyId);

    const [saved] = await db
      .select()
      .from(documentPrintTemplates)
      .where(
        and(
          eq(documentPrintTemplates.companyId, companyId),
          eq(documentPrintTemplates.documentType, documentType),
          eq(documentPrintTemplates.name, 'Default')
        )
      )
      .limit(1);

    const normalized = normalizeDocumentPrintTemplate(companyId, documentType, saved ?? null);
    documentPrintTemplatesCache.set(`${companyId}:${documentType}`, normalized, 30000);

    await writeAuditLog(db, {
      companyId,
      userId: actorUserId,
      action: 'RESET_PRINT_TEMPLATE',
      entityType: 'document_print_template',
      entityId: saved?.id ?? null,
      summary: `Reset template cetak dokumen ${documentType} ke pengaturan default`,
      beforeJson: JSON.stringify(existing),
      afterJson: JSON.stringify(normalized),
    });

    return normalized;
  } catch (err) {
    handleWriteError(err);
  }
}
