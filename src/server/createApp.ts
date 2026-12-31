import express from 'express';
import dotenv from 'dotenv';
import { desc, inArray, isNull, or } from 'drizzle-orm';
import { db, pool, rawDb, runDbTasks } from '../db/index.ts';
import { timeAsync } from './perfTiming.ts';
import { apiErrorMiddleware, appError, sendErrorResponse } from './errors.ts';
import { createExpensesRouter } from './expenses.ts';
import { createExpenseReportsRouter } from './expenseReports.ts';
import { createRepairRouter } from './repair.ts';
import { createLookupRouter } from './lookup.ts';
import {
  getWorkspaceShellCounts,
  registerPaginatedListRoutes,
  shouldUseWorkspaceShell,
  WORKSPACE_SHELL_TABLES,
} from './workspaceLite.ts';
import { auditLogs, purchaseRequests, stockMoves } from '../db/schema.ts';
import {
  getInventoryOverviewTrends,
  parseOverviewTrendDays,
} from '../db/inventoryOverviewTrends.ts';
import {
  ensureDatabaseTables,
  getMultiCompanySchemaNotice,
  isMultiCompanySchemaReady,
} from '../db/bootstrap.ts';
import {
  assertWorkspaceCompanyAccess,
  createWorkspaceCompany,
  deleteWorkspaceCompany,
  listCompanySequences,
  listUserCompanyMatrix,
  listWorkspaceCompanies,
  resolveActiveCompanyContext,
  switchUserActiveCompany,
  updateCompanyLogoUrl,
  updateCompanyProfile,
  updateCompanySequence,
  upsertUserCompanyAccess,
  writeAuditLog,
} from '../db/companies.ts';
import {
  getSupabaseStorageStatus,
  StorageUploadError,
  uploadCompanyLogoToSupabase,
} from '../lib/supabaseStorage.ts';
import {
  AuthRequest,
  clearSessionCookie,
  extractAuthToken,
  isTrustedSameOriginRequest,
  requireAdmin,
  requireAnyPermission,
  requireApproved,
  requireAuth,
  requireCompanyContext,
  requirePermission,
  setSessionCookie,
  withCompanyContext,
} from '../middleware/auth.ts';
import {
  AuthFlowError,
  authenticateGoogleUser,
  createUserSession,
  deleteCompanyUser,
  deleteSessionByToken,
  getUserBySessionToken,
  listCompanyUsers,
  loginLocalUser,
  registerLocalUser,
  updateUserAccess,
} from '../db/users.ts';
import { verifyFirebaseIdToken } from '../lib/firebase-admin.ts';
import {
  activateBomVersion,
  addManualMoComponentLine,
  addStockLot,
  advanceManufacturingStage,
  approvePurchaseRequest,
  cancelComponentPicking,
  cancelManufacturingOrder,
  confirmProductionComponentReceipt,
  confirmQcSorting,
  confirmSalesOrder,
  confirmSalesOrderAndTriggerMto,
  convertPurchaseRequestsToPo,
  createBom,
  createBomVersion,
  createComponentPickingForMo,
  createGoodsReceipt,
  createInvoiceForSalesOrder,
  createMaklonPoFromTradingSo,
  createManufacturingOrdersFromSalesOrder,
  createMaterialReturn,
  createPartner,
  createProduct,
  createQcIncomingFromGoodsReceipt,
  createRejectRecordManual,
  updateProduct,
  createSalesOrder,
  createShiSalesOrderFromIntercompanyPo,
  createVendorBillFromPurchaseOrder,
  createVendorBillsBulkFromPurchaseOrders,
  deletePurchaseOrdersBulk,
  listPoMessages,
  createPoMessage,
  togglePoActivityDone,
  decideQcIncoming,
  deleteSalesOrder,
  deliverSalesOrder,
  duplicateSalesOrder,
  VALID_WORKSPACE_TABLES,
  getErpWorkspace,
  lockSalesOrder,
  pickComponentRequest,
  recalculateMoMaterials,
  recheckComponentPickingAvailability,
  receiveClientMaterial,
  receiveFgTransfer,
  receiveMaterialReturn,
  receivePurchaseOrder,
  rejectPurchaseRequest,
  reportProductionOutput,
  scheduleManufacturingOrder,
  submitWarehouseSorting,
  unlockSalesOrder,
  updateDraftSalesOrder,
  updateMoConsumption,
  cancelSalesOrder,
  createManualInvoice,
  createPurchaseOrder,
  updatePurchaseOrder,
  updateStockLotAdjustment,
  updateInvoiceState,
  updatePurchaseOrderPriority,
  updatePurchaseOrderState,
  updateVendorReturnPurchasingStage,
  validateMoCompletion,
  validateQcIncomingStockMove,
  validateVendorReturnPickup,
  listFgReadyToShip,
  createDeliveryInstruction,
  sendDeliveryInstruction,
  createInternalWarehouseDo,
  pickInternalWarehouseDo,
  validateInternalWarehouseDo,
  createCustomerDeliveryOrder,
  updateCustomerDoTracking,
  createTradingSalesInvoiceDraft,
  createShiServiceInvoiceDraft,
  postStep6Invoice,
  payStep6Invoice,
  listWorkcenters,
  createWorkcenter,
  updateWorkcenter,
  listBomOperations,
  saveBomOperations,
  createManualMoWorkorder,
  startMoWorkorder,
  pauseMoWorkorder,
  doneMoWorkorder,
  updateBomConsumption,
  updateMoQtyToProduce,
  resetMoToDraft,
  splitManufacturingOrder,
  updateBomType,
  saveBomByproducts,
  updateBomLineAlternativeGroup,
  createSubcontractPoFromBom,
  resupplySubcontractPo,
  receiveSubcontractPo,
  bulkReplaceBomComponent,
  createStockScrap,
  createMoUnbuild,
  upsertReorderRule,
  deleteReorderRule,
  runReplenishmentScheduler,
} from '../db/erp.ts';
import {
  createExternalIntegration,
  createWorkspaceMember,
  deleteExternalIntegration,
  deleteWorkspaceMember,
  testExternalIntegration,
  toggleExternalIntegration,
  toggleWorkspaceMember,
  updateUserAndSettings,
} from '../db/settings.ts';
import {
  createChartAccount,
  deleteChartAccount,
  importChartAccounts,
  updateChartAccount,
} from '../db/coa.ts';
import {
  createQualityAlert,
  createQualityCheck,
  createQualityControlPoint,
  deleteQualityControlPoint,
  evaluateQualityCheck,
  syncQualityChecksFromOperations,
  updateQualityAlert,
  updateQualityConfig,
  updateQualityControlPoint,
} from '../db/quality.ts';
import {
  AccountingReportType,
  backfillMissingJournalsForCompany,
  createBankAccount,
  createManualJournalEntry,
  generateAccountingReport,
  getCompanyAccountingSnapshot,
  listJournalEntriesWithItems,
  postJournalEntry,
  reverseJournalEntry,
  updateBankAccount,
  updateCompanyAccountingConfig,
  updateFiscalPeriodStatus,
  updateTaxConfiguration,
} from '../db/step7.ts';
import {
  getDashboardSummary,
  getIntercompanyReport,
  getOperationalReport,
  OperationalReportType,
  repairDataIntegrity,
  runDataIntegrityCheck,
} from '../db/step8.ts';
import {
  getUserPreferences,
  PreferenceValidationError,
  resetUserPreferences,
  upsertUserPreferences,
} from '../db/preferences.ts';
import {
  DocumentPdfError,
  generateCombinedExpenseClaimPdf,
  generateCombinedPurchaseOrderPdf,
  generateDocumentPdf,
  generateTemplateTestPdf,
  PrintableDocumentType,
  VALID_PRINTABLE_DOCUMENT_TYPES,
} from '../lib/pdfDocuments.ts';
import {
  assertValidTemplateDocumentType,
  DocumentPrintTemplateError,
  getCompanyDocumentPrintTemplate,
  listCompanyDocumentPrintTemplates,
  resetCompanyDocumentPrintTemplate,
  upsertCompanyDocumentPrintTemplate,
} from '../db/documentPrintTemplates.ts';
import { createImportRouter } from './import/routes.ts';

if (!process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
  dotenv.config();
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);

  const defaultJsonParser = express.json({ limit: '2mb' });
  app.use((req, res, next) => {
    if (/^\/api\/import\/(partners?|products?)\/parse-file\/?$/.test(req.path)) {
      return next();
    }
    return defaultJsonParser(req, res, next);
  });

  const hasConfiguredDb = () =>
    Boolean(
      process.env.DATABASE_URL ||
        process.env.POSTGRES_URL ||
        process.env.POSTGRES_PRISMA_URL ||
        process.env.SUPABASE_DB_URL ||
        (process.env.POSTGRES_HOST && process.env.POSTGRES_DATABASE) ||
        (process.env.SQL_HOST && process.env.SQL_DB_NAME)
    );

  app.get('/api/health', async (_req, res) => {
    const hasDbConfig = hasConfiguredDb();
    if (!hasDbConfig) {
      return res.status(503).json({
        ok: false,
        dbConfigured: false,
        dbConnected: false,
        error: 'DATABASE_URL atau POSTGRES_URL belum dikonfigurasi di Vercel.',
      });
    }
    try {
      await pool.query('SELECT 1');
      await ensureDatabaseTables({ full: true });
      const requiredTables = [
        'users',
        'user_sessions',
        'partners',
        'products',
        'stock_lots',
        'boms',
        'bom_lines',
        'sales_orders',
        'manufacturing_orders',
        'mo_material_moves',
        'purchase_orders',
        'client_material_receipts',
        'invoices',
        'app_settings',
        'workspace_members',
        'external_integrations',
        'chart_of_accounts',
      ];
      const tblRes = await pool.query<{ table_name: string }>(
        `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`
      );
      const existingSet = new Set(tblRes.rows.map((r) => r.table_name));
      const missingTables = requiredTables.filter((t) => !existingSet.has(t));
      return res.status(missingTables.length === 0 ? 200 : 500).json({
        ok: missingTables.length === 0,
        dbConfigured: true,
        dbConnected: true,
        missingTables,
        multiCompanyReady: isMultiCompanySchemaReady(),
        multiCompanyNotice: getMultiCompanySchemaNotice(),
      });
    } catch (error: unknown) {
      const errObj = error as { code?: string; message?: string };
      const code = errObj?.code;
      let msg = errObj?.message || 'Koneksi database gagal.';
      if (code === 'ENETUNREACH' || code === 'ECONNREFUSED' || code === 'ETIMEDOUT') {
        msg = `${msg} — Jika memakai Supabase di Vercel, gunakan URI Transaction/Session Pooler (*.pooler.supabase.com:6543 atau :5432), bukan Direct Connection (IPv6).`;
      }
      return res.status(500).json({
        ok: false,
        dbConfigured: true,
        dbConnected: false,
        code,
        error: msg,
      });
    }
  });

  app.use('/api', async (_req, res, next) => {
    if (!hasConfiguredDb()) {
      return res.status(503).json({
        error:
          'Database PostgreSQL belum terhubung. Tambahkan Environment Variable DATABASE_URL (atau POSTGRES_URL dari Supabase) pada pengaturan Vercel.',
      });
    }
    try {
      await ensureDatabaseTables();
      next();
    } catch (error: unknown) {
      const errObj = error as { code?: string; message?: string };
      const code = errObj?.code;
      let msg = errObj?.message || 'Gagal menyiapkan skema database.';
      if (code === 'ENETUNREACH' || code === 'ECONNREFUSED' || code === 'ETIMEDOUT') {
        msg = `${msg} — Jika memakai Supabase di Vercel, gunakan URI Transaction/Session Pooler (*.pooler.supabase.com:6543 atau :5432), bukan Direct Connection (IPv6).`;
      }
      return res.status(500).json({ error: msg });
    }
  });

  const getMutationCtx = (req: AuthRequest) => {
    const homeCompany =
      req.allowedCompanies?.find((c) => c.isDefault) ?? req.allowedCompanies?.[0];
    const isCrossCompanyFinanceSession = Boolean(
      homeCompany &&
        req.activeCompany &&
        homeCompany.id !== req.activeCompany.id &&
        homeCompany.companyRole === 'manufacturer_maklon' &&
        req.activeCompany.companyRole === 'trading' &&
        req.activeCompany.canCrossCompanyFinance
    );
    return {
      companyId: req.activeCompanyId ?? null,
      companyCode: req.activeCompany?.code ?? null,
      companyRole: req.activeCompany?.companyRole ?? null,
      actorUserId: req.dbUser?.id ?? null,
      actorRole: req.dbUser?.role ?? null,
      companyUserRole: req.activeCompany?.role ?? null,
      approvalLevel: req.activeCompany?.approvalLevel ?? null,
      canCrossCompanyFinance: req.activeCompany?.canCrossCompanyFinance ?? false,
      isCrossCompanyFinanceSession,
    };
  };

  // Auth endpoints backed by PostgreSQL users & sessions
  app.get('/api/auth/me', async (req, res) => {
    try {
      const extracted = extractAuthToken(req);
      if (!extracted) {
        return res.json({ authenticated: false, user: null, activeCompany: null, companies: [] });
      }
      const user = await getUserBySessionToken(extracted.token);
      if (!user) {
        if (extracted.source === 'cookie') {
          clearSessionCookie(res);
        }
        return res.json({ authenticated: false, user: null, activeCompany: null, companies: [] });
      }
      if (user.approvalStatus === 'approved') {
        const [companyCtx, preferences] = await Promise.all([
          resolveActiveCompanyContext(user, null, user.sessionActiveCompanyId ?? null),
          getUserPreferences(user.id),
        ]);
        return res.json({
          authenticated: true,
          user: {
            ...user,
            activeCompanyId: companyCtx.activeCompany?.id ?? null,
          },
          activeCompany: companyCtx.activeCompany,
          companies: companyCtx.companies,
          preferences,
        });
      }
      const preferences = await getUserPreferences(user.id);
      return res.json({
        authenticated: true,
        user,
        activeCompany: null,
        companies: [],
        preferences,
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memeriksa sesi.';
      return res.status(500).json({ error: msg });
    }
  });

  app.post('/api/auth/register', async (req, res) => {
    try {
      const { fullName, email, password, rememberDevice = true } = req.body || {};
      const user = await registerLocalUser({
        displayName: typeof fullName === 'string' ? fullName : '',
        email: typeof email === 'string' ? email : '',
        password: typeof password === 'string' ? password : '',
      });
      const session = await createUserSession(user.id, Boolean(rememberDevice));
      if (rememberDevice) {
        setSessionCookie(res, session.token, session.maxAgeSec);
      } else {
        clearSessionCookie(res);
      }
      const [companyCtx, preferences] = await Promise.all([
        user.approvalStatus === 'approved'
          ? resolveActiveCompanyContext(user, null, null)
          : Promise.resolve({ activeCompany: null, companies: [] }),
        getUserPreferences(user.id),
      ]);
      return res.status(201).json({
        user,
        token: session.token,
        activeCompany: companyCtx.activeCompany,
        companies: companyCtx.companies,
        preferences,
      });
    } catch (error: unknown) {
      if (error instanceof AuthFlowError) {
        return res.status(error.status).json({ code: error.code, error: error.message });
      }
      const msg = error instanceof Error ? error.message : 'Gagal mendaftarkan akun baru.';
      return res.status(500).json({ error: msg });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { email, password, rememberDevice = true } = req.body || {};
      const user = await loginLocalUser({
        email: typeof email === 'string' ? email : '',
        password: typeof password === 'string' ? password : '',
      });
      const session = await createUserSession(user.id, Boolean(rememberDevice));
      if (rememberDevice) {
        setSessionCookie(res, session.token, session.maxAgeSec);
      } else {
        clearSessionCookie(res);
      }
      const [companyCtx, preferences] = await Promise.all([
        user.approvalStatus === 'approved'
          ? resolveActiveCompanyContext(user, null, null)
          : Promise.resolve({ activeCompany: null, companies: [] }),
        getUserPreferences(user.id),
      ]);
      await writeAuditLog(rawDb, {
        companyId: companyCtx.activeCompany?.id ?? null,
        userId: user.id,
        action: 'login',
        entityType: 'user',
        entityId: user.id,
        summary: `Login berhasil (email/password): ${user.email}`,
        afterJson: JSON.stringify({
          method: 'password',
          activeCompanyCode: companyCtx.activeCompany?.code ?? null,
        }),
      });
      return res.json({
        user,
        token: session.token,
        activeCompany: companyCtx.activeCompany,
        companies: companyCtx.companies,
        preferences,
      });
    } catch (error: unknown) {
      if (error instanceof AuthFlowError) {
        return res.status(error.status).json({ code: error.code, error: error.message });
      }
      const msg = error instanceof Error ? error.message : 'Gagal memproses login.';
      return res.status(500).json({ error: msg });
    }
  });

  app.post('/api/auth/google', async (req, res) => {
    try {
      const { idToken, mode, rememberDevice = true } = req.body || {};
      if (!idToken || typeof idToken !== 'string') {
        return res.status(400).json({ error: 'Token Google tidak ditemukan.' });
      }
      const decoded = await verifyFirebaseIdToken(idToken);
      if (!decoded.email) {
        return res.status(400).json({ error: 'Akun Google tidak menyertakan alamat email.' });
      }
      const authMode = mode === 'register' ? 'register' : 'login';
      const user = await authenticateGoogleUser({
        uid: decoded.uid,
        email: decoded.email,
        displayName: decoded.name,
        mode: authMode,
      });
      const session = await createUserSession(user.id, Boolean(rememberDevice));
      if (rememberDevice) {
        setSessionCookie(res, session.token, session.maxAgeSec);
      } else {
        clearSessionCookie(res);
      }
      const [companyCtx, preferences] = await Promise.all([
        user.approvalStatus === 'approved'
          ? resolveActiveCompanyContext(user, null, null)
          : Promise.resolve({ activeCompany: null, companies: [] }),
        getUserPreferences(user.id),
      ]);
      await writeAuditLog(rawDb, {
        companyId: companyCtx.activeCompany?.id ?? null,
        userId: user.id,
        action: 'login',
        entityType: 'user',
        entityId: user.id,
        summary: `Login berhasil (Google SSO): ${user.email}`,
        afterJson: JSON.stringify({
          method: 'google',
          mode: authMode,
          activeCompanyCode: companyCtx.activeCompany?.code ?? null,
        }),
      });
      return res.json({
        user,
        token: session.token,
        activeCompany: companyCtx.activeCompany,
        companies: companyCtx.companies,
        preferences,
      });
    } catch (error: unknown) {
      if (error instanceof AuthFlowError) {
        return res.status(error.status).json({ code: error.code, error: error.message });
      }
      const msg = error instanceof Error ? error.message : 'Gagal memverifikasi akun Google.';
      return res.status(401).json({ error: msg });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    try {
      const extracted = extractAuthToken(req);
      if (extracted?.source === 'cookie' && !isTrustedSameOriginRequest(req)) {
        return res.status(403).json({ error: 'Forbidden: Validasi origin gagal.' });
      }
      if (extracted) {
        const user = await getUserBySessionToken(extracted.token);
        if (user) {
          await writeAuditLog(rawDb, {
            companyId: user.sessionActiveCompanyId ?? user.activeCompanyId ?? null,
            userId: user.id,
            action: 'logout',
            entityType: 'user',
            entityId: user.id,
            summary: `Logout sesi: ${user.email}`,
          });
        }
        await deleteSessionByToken(extracted.token);
      }
      clearSessionCookie(res);
      return res.json({ ok: true });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal keluar dari sesi.';
      return res.status(500).json({ error: msg });
    }
  });

  // Multi-company context & profile management routes
  app.post(
    '/api/auth/switch-company',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const companyId = Number(req.body?.companyId);
        if (!Number.isInteger(companyId) || companyId <= 0) {
          return res.status(400).json({ error: 'ID perusahaan tidak valid.' });
        }
        const extracted = extractAuthToken(req);
        if (!extracted) {
          return res.status(401).json({ error: 'Unauthorized: Sesi tidak ditemukan.' });
        }
        const result = await switchUserActiveCompany(
          extracted.token,
          req.dbUser!,
          companyId,
          req.allowedCompanies
        );
        return res.json(result);
      } catch (error: unknown) {
        if (error instanceof AuthFlowError) {
          return res.status(error.status).json({ code: error.code, error: error.message });
        }
        const msg = error instanceof Error ? error.message : 'Gagal berpindah perusahaan aktif.';
        return res.status(400).json({ error: msg });
      }
    }
  );

  app.get(
    '/api/companies',
    requireAuth,
    requireCompanyContext(),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const isAdmin = req.dbUser!.role === 'admin';
        const allCompanies = isAdmin ? await listWorkspaceCompanies(req.workspaceUserId!) : [];
        return res.json({
          activeCompany: req.activeCompany ?? null,
          companies: req.allowedCompanies ?? [],
          allCompanies,
        });
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memuat daftar perusahaan.';
        return res.status(500).json({ error: msg });
      }
    })
  );

  app.post('/api/companies', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const created = await createWorkspaceCompany(req.dbUser!, req.body || {});
      return res.status(201).json(created);
    } catch (error: unknown) {
      if (error instanceof AuthFlowError) {
        return res.status(error.status).json({ code: error.code, error: error.message });
      }
      const msg = error instanceof Error ? error.message : 'Gagal menambah perusahaan baru.';
      return res.status(400).json({ error: msg });
    }
  });

  app.patch('/api/companies/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const companyId = Number(req.params.id);
      if (!Number.isInteger(companyId) || companyId <= 0) {
        return res.status(400).json({ error: 'ID perusahaan tidak valid.' });
      }
      const updated = await updateCompanyProfile(req.dbUser!, companyId, req.body || {});
      return res.json(updated);
    } catch (error: unknown) {
      if (error instanceof AuthFlowError) {
        return res.status(error.status).json({ code: error.code, error: error.message });
      }
      const msg = error instanceof Error ? error.message : 'Gagal memperbarui profil perusahaan.';
      return res.status(400).json({ error: msg });
    }
  });

  app.get('/api/storage/company-logos/status', requireAuth, requireAdmin, (_req, res) => {
    return res.json(getSupabaseStorageStatus());
  });

  app.post(
    '/api/companies/:id/logo',
    requireAuth,
    requireAdmin,
    (req, res, next) => {
      express.raw({ type: () => true, limit: 2 * 1024 * 1024 })(req, res, (err: unknown) => {
        if (err) {
          const e = err as { type?: string; status?: number; message?: string };
          if (e?.type === 'entity.too.large' || e?.status === 413) {
            return res.status(413).json({
              code: 'FILE_TOO_LARGE',
              error: 'Ukuran file gambar melebihi batas maksimal 2MB.',
            });
          }
          return res.status(400).json({
            error: e?.message || 'Gagal membaca file gambar yang diunggah.',
          });
        }
        next();
      });
    },
    async (req: AuthRequest, res) => {
      try {
        const companyId = Number(req.params.id);
        if (!Number.isInteger(companyId) || companyId <= 0) {
          return res.status(400).json({ error: 'ID perusahaan tidak valid.' });
        }

        await assertWorkspaceCompanyAccess(req.dbUser!, companyId);

        const rawBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        const uploaded = await uploadCompanyLogoToSupabase(
          companyId,
          rawBuffer,
          req.header('content-type')
        );
        const updated = await updateCompanyLogoUrl(req.dbUser!, companyId, uploaded.publicUrl);

        return res.json({
          company: updated,
          logoUrl: updated.logoUrl,
          objectPath: uploaded.objectPath,
          bucket: uploaded.bucket,
        });
      } catch (error: unknown) {
        if (error instanceof AuthFlowError) {
          return res.status(error.status).json({ code: error.code, error: error.message });
        }
        if (error instanceof StorageUploadError) {
          return res.status(error.status).json({ code: error.code, error: error.message });
        }
        const msg = error instanceof Error ? error.message : 'Gagal mengunggah logo perusahaan.';
        return res.status(400).json({ error: msg });
      }
    }
  );

  app.delete('/api/companies/:id/logo', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const companyId = Number(req.params.id);
      if (!Number.isInteger(companyId) || companyId <= 0) {
        return res.status(400).json({ error: 'ID perusahaan tidak valid.' });
      }
      const updated = await updateCompanyLogoUrl(req.dbUser!, companyId, null);
      return res.json(updated);
    } catch (error: unknown) {
      if (error instanceof AuthFlowError) {
        return res.status(error.status).json({ code: error.code, error: error.message });
      }
      const msg = error instanceof Error ? error.message : 'Gagal menghapus logo perusahaan.';
      return res.status(400).json({ error: msg });
    }
  });

  app.delete('/api/companies/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const companyId = Number(req.params.id);
      if (!Number.isInteger(companyId) || companyId <= 0) {
        return res.status(400).json({ error: 'ID perusahaan tidak valid.' });
      }
      const deleted = await deleteWorkspaceCompany(req.dbUser!, companyId);
      return res.json(deleted);
    } catch (error: unknown) {
      if (error instanceof AuthFlowError) {
        return res.status(error.status).json({ code: error.code, error: error.message });
      }
      const msg = error instanceof Error ? error.message : 'Gagal menghapus perusahaan.';
      return res.status(400).json({ error: msg });
    }
  });

  app.get(
    '/api/company-sequences',
    requireAuth,
    requireAdmin,
    requireCompanyContext(),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const rows = await listCompanySequences(req.activeCompanyId!);
        return res.json(rows);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal memuat daftar penomoran dokumen.';
        return res.status(400).json({ error: msg });
      }
    })
  );

  app.patch(
    '/api/company-sequences/:id',
    requireAuth,
    requireAdmin,
    requireCompanyContext(),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const sequenceId = Number(req.params.id);
        if (!Number.isInteger(sequenceId) || sequenceId <= 0) {
          return res.status(400).json({ error: 'ID penomoran dokumen tidak valid.' });
        }
        const updated = await updateCompanySequence(
          req.dbUser!,
          req.activeCompanyId!,
          sequenceId,
          req.body || {}
        );
        return res.json(updated);
      } catch (error: unknown) {
        if (error instanceof AuthFlowError) {
          return res.status(error.status).json({ code: error.code, error: error.message });
        }
        const msg =
          error instanceof Error ? error.message : 'Gagal memperbarui penomoran dokumen.';
        return res.status(400).json({ error: msg });
      }
    })
  );

  app.get(
    '/api/admin/user-companies',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res) => {
      try {
        const matrix = await listUserCompanyMatrix(req.workspaceUserId!);
        return res.json(matrix);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal memuat matriks akses perusahaan.';
        return res.status(500).json({ error: msg });
      }
    }
  );

  app.put(
    '/api/admin/users/:id/companies',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res) => {
      try {
        const targetId = Number(req.params.id);
        if (!Number.isInteger(targetId) || targetId <= 0) {
          return res.status(400).json({ error: 'ID pengguna tidak valid.' });
        }
        const assignments = req.body?.assignments;
        if (!Array.isArray(assignments)) {
          return res.status(400).json({ error: 'Daftar assignment perusahaan wajib diisi.' });
        }
        const matrix = await upsertUserCompanyAccess(req.dbUser!, targetId, assignments);
        return res.json(matrix);
      } catch (error: unknown) {
        if (error instanceof AuthFlowError) {
          return res.status(error.status).json({ code: error.code, error: error.message });
        }
        const msg =
          error instanceof Error ? error.message : 'Gagal memperbarui akses multi-company.';
        return res.status(400).json({ error: msg });
      }
    }
  );

  app.get(
    '/api/audit-logs',
    requireAuth,
    requireCompanyContext(),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const scopeIds =
          req.selectedCompanyIds && req.selectedCompanyIds.length > 0
            ? req.selectedCompanyIds
            : req.activeCompanyId
              ? [req.activeCompanyId]
              : [];
        if (!isMultiCompanySchemaReady() || scopeIds.length === 0) {
          return res.json([]);
        }
        const isAdmin = req.dbUser?.role === 'admin' || req.activeCompany?.role === 'admin';
        const whereCondition = isAdmin
          ? or(inArray(auditLogs.companyId, scopeIds), isNull(auditLogs.companyId))
          : inArray(auditLogs.companyId, scopeIds);
        const rows = await db
          .select()
          .from(auditLogs)
          .where(whereCondition)
          .orderBy(desc(auditLogs.id))
          .limit(100);
        return res.json(rows);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memuat audit log.';
        return res.status(500).json({ error: msg });
      }
    })
  );

  // Protected ERP API routes (require valid session + company context + granular permission + transaction-scoped set_config)
  app.get(
    '/api/workspace',
    requireAuth,
    requireCompanyContext(),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const isAdmin = req.dbUser!.role === 'admin';
        const rawModules = typeof req.query.modules === 'string' ? req.query.modules : '';
        const requestedModules = rawModules
          ? rawModules
              .split(',')
              .map((m) => m.trim())
              .filter(Boolean)
          : undefined;
        const hasTablesParam = typeof req.query.tables === 'string';
        let requestedTables: string[] | undefined;
        if (hasTablesParam) {
          const rawList = String(req.query.tables)
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);
          const invalidTables = rawList.filter((t) => !VALID_WORKSPACE_TABLES.has(t));
          if (rawList.length === 0 || invalidTables.length > 0) {
            return res.status(400).json({
              code: 'INVALID_WORKSPACE_TABLES',
              error:
                rawList.length === 0
                  ? 'Parameter tables wajib berisi minimal satu nama tabel valid.'
                  : `Parameter tables mengandung nama yang tidak diizinkan: ${invalidTables.join(', ')}`,
              invalidTables,
            });
          }
          requestedTables = Array.from(new Set(rawList));
        }
        const skipPrefs = req.query.skipPrefs === '1' || req.query.skipPrefs === 'true';
        const useShell = shouldUseWorkspaceShell(req.query.mode);
        if (useShell) {
          const scopeIds =
            req.selectedCompanyIds && req.selectedCompanyIds.length > 0
              ? req.selectedCompanyIds
              : req.activeCompanyId
                ? [req.activeCompanyId]
                : [];
          const [shellData, counts, userPreferences] = await runDbTasks([
            () =>
              getErpWorkspace(
                req.workspaceUserId!,
                isAdmin,
                req.activeCompany,
                req.selectedCompanyIds,
                undefined,
                [...WORKSPACE_SHELL_TABLES]
              ),
            () => getWorkspaceShellCounts(req.workspaceUserId!, scopeIds),
            () =>
              skipPrefs
                ? Promise.resolve(undefined)
                : timeAsync('user_preferences', () => getUserPreferences(req.dbUser!.id)),
          ]);
          return res.json({
            mode: 'shell',
            user: req.dbUser,
            activeCompany: req.activeCompany ?? null,
            companies: req.allowedCompanies ?? [],
            selectedCompanyIds: req.selectedCompanyIds ?? [],
            ...(skipPrefs ? {} : { userPreferences }),
            ...shellData,
            counts,
          });
        }

        const [data, userPreferences] = await runDbTasks([
          () =>
            getErpWorkspace(
              req.workspaceUserId!,
              isAdmin,
              req.activeCompany,
              req.selectedCompanyIds,
              requestedModules,
              requestedTables
            ),
          () =>
            skipPrefs
              ? Promise.resolve(undefined)
              : timeAsync('user_preferences', () => getUserPreferences(req.dbUser!.id)),
        ]);
        res.json({
          user: req.dbUser,
          activeCompany: req.activeCompany ?? null,
          companies: req.allowedCompanies ?? [],
          selectedCompanyIds: req.selectedCompanyIds ?? [],
          ...(skipPrefs ? {} : { userPreferences }),
          ...data,
        });
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memuat data ERP.';
        res.status(500).json({ error: msg });
      }
    })
  );

  app.get(
    '/api/inventory/overview-trends',
    requireAuth,
    requireCompanyContext(),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const days = parseOverviewTrendDays(req.query.days);
        if (!days) {
          return res.status(400).json({
            code: 'INVALID_TREND_DAYS',
            error: 'Parameter days hanya boleh bernilai 7 atau 30.',
          });
        }
        const scopedCompanyIds =
          req.selectedCompanyIds && req.selectedCompanyIds.length > 0
            ? req.selectedCompanyIds
            : req.activeCompanyId
              ? [req.activeCompanyId]
              : [];
        const result = await getInventoryOverviewTrends({
          workspaceUserId: req.workspaceUserId!,
          companyIds: scopedCompanyIds,
          days,
        });
        res.setHeader('Cache-Control', 'private, max-age=30');
        return res.json(result);
      } catch (error: unknown) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Gagal memuat tren gambaran umum inventaris.';
        return res.status(500).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/partners',
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: 'contacts', action: 'create' },
      { module: 'sales', action: 'create' },
      { module: 'purchase', action: 'create_po' },
      { module: 'invoicing', action: 'create_draft' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        if (!req.body?.name || !req.body?.partnerType) {
          return res.status(400).json({ error: 'Nama dan tipe mitra wajib diisi.' });
        }
        const partner = await createPartner(req.workspaceUserId!, req.body, getMutationCtx(req));
        res.status(201).json(partner);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menyimpan mitra.';
        res.status(500).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/products',
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: 'sales', action: 'create' },
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'inventory', action: 'adjust_stock' },
      { module: 'purchase', action: 'create_po' },
      { module: 'invoicing', action: 'create_draft' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        if (!req.body?.name || !String(req.body.name).trim()) {
          return res.status(400).json({ error: 'Nama produk wajib diisi.' });
        }
        const product = await createProduct(req.workspaceUserId!, req.body, getMutationCtx(req));
        res.status(201).json(product);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menyimpan produk.';
        res.status(500).json({ error: msg });
      }
    })
  );

  app.patch(
    '/api/products/:id',
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: 'sales', action: 'edit' },
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'inventory', action: 'adjust_stock' },
      { module: 'purchase', action: 'edit_po' },
      { module: 'invoicing', action: 'create_draft' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const productId = Number(req.params.id);
        if (!Number.isInteger(productId) || productId <= 0) {
          return res.status(400).json({ error: 'ID produk tidak valid.' });
        }
        const updated = await updateProduct(req.workspaceUserId!, productId, req.body || {});
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memperbarui produk.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/stock-lots',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'receive' },
      { module: 'inventory', action: 'adjust_stock' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        if (!req.body?.productId || !req.body?.lotNumber) {
          return sendErrorResponse(
            res,
            appError('err.stock.productAndLotRequired', undefined, 'Produk dan nomor lot wajib diisi.'),
            400,
            'Produk dan nomor lot wajib diisi.'
          );
        }
        const lot = await addStockLot(req.workspaceUserId!, req.body, getMutationCtx(req));
        res.status(201).json(lot);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 500, 'Gagal menambah stok lot.', 'err.stock.addLotFailed');
      }
    })
  );

  app.patch(
    '/api/stock-lots/:id',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'adjust_stock' },
      { module: 'inventory', action: 'qc_quarantine_move' },
      { module: 'quality', action: 'decide' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const lotId = Number(req.params.id);
        if (!Number.isInteger(lotId) || lotId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.stock.invalidLotId', undefined, 'ID lot tidak valid.'),
            400,
            'ID lot tidak valid.'
          );
        }
        const updated = await updateStockLotAdjustment(
          req.workspaceUserId!,
          lotId,
          req.body || {},
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal menyesuaikan stok lot.', 'err.stock.adjustFailed');
      }
    })
  );

  app.post(
    '/api/boms',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'sales', action: 'create' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        if (!req.body?.code || !req.body?.productId || !Array.isArray(req.body?.lines)) {
          return res
            .status(400)
            .json({ error: 'Kode formula, produk jadi, dan komponen wajib diisi.' });
        }
        const bom = await createBom(req.workspaceUserId!, req.body, getMutationCtx(req));
        res.status(201).json(bom);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menyimpan formula BoM.';
        res.status(500).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/boms/:id/new-version',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'create_mo'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const bomId = Number(req.params.id);
        if (!Number.isInteger(bomId) || bomId <= 0) {
          return res.status(400).json({ error: 'ID BoM tidak valid.' });
        }
        const created = await createBomVersion(
          req.workspaceUserId!,
          bomId,
          req.body || {},
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal membuat versi baru formula BoM.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/boms/:id/activate',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'create_mo'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const bomId = Number(req.params.id);
        if (!Number.isInteger(bomId) || bomId <= 0) {
          return res.status(400).json({ error: 'ID BoM tidak valid.' });
        }
        const activated = await activateBomVersion(
          req.workspaceUserId!,
          bomId,
          getMutationCtx(req)
        );
        res.json(activated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal mengaktifkan versi BoM.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.patch(
    '/api/boms/:id/consumption',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'manufacturing', action: 'validate_mo' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const bomId = Number(req.params.id);
        if (!Number.isInteger(bomId) || bomId <= 0) {
          return res.status(400).json({ error: 'ID BoM tidak valid.' });
        }
        const consumption = String(req.body?.consumption || '').trim();
        if (!['flexible', 'warning', 'strict'].includes(consumption)) {
          return res
            .status(400)
            .json({ error: 'Mode konsumsi BoM harus salah satu dari: flexible, warning, strict.' });
        }
        const updated = await updateBomConsumption(
          req.workspaceUserId!,
          bomId,
          consumption,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal memperbarui kebijakan konsumsi BoM.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.get(
    '/api/boms/:id/operations',
    requireAuth,
    requireCompanyContext(),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const bomId = Number(req.params.id);
        if (!Number.isInteger(bomId) || bomId <= 0) {
          return res.status(400).json({ error: 'ID BoM tidak valid.' });
        }
        const ops = await listBomOperations(bomId);
        res.json(ops);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memuat operasi routing BoM.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.put(
    '/api/boms/:id/operations',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'create_mo'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const bomId = Number(req.params.id);
        if (!Number.isInteger(bomId) || bomId <= 0) {
          return res.status(400).json({ error: 'ID BoM tidak valid.' });
        }
        const ops = Array.isArray(req.body?.operations) ? req.body.operations : [];
        const saved = await saveBomOperations(
          req.workspaceUserId!,
          bomId,
          ops,
          getMutationCtx(req)
        );
        res.json(saved);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menyimpan routing BoM.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/boms/bulk-replace-component',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'manufacturing', action: 'validate_mo' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const result = await bulkReplaceBomComponent(
          req.workspaceUserId!,
          {
            fromComponentId: Number(req.body?.fromComponentId),
            toComponentId: Number(req.body?.toComponentId),
            bomIds: Array.isArray(req.body?.bomIds) ? req.body.bomIds : undefined,
            ratioMultiplier:
              req.body?.ratioMultiplier !== undefined ? Number(req.body.ratioMultiplier) : 1,
            reason: req.body?.reason ? String(req.body.reason) : undefined,
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal mengganti komponen BoM secara massal.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.patch(
    '/api/boms/:id/type',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'manufacturing', action: 'validate_mo' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const bomId = Number(req.params.id);
        if (!Number.isInteger(bomId) || bomId <= 0) {
          return res.status(400).json({ error: 'ID BoM tidak valid.' });
        }
        const bomType = String(req.body?.bomType || '').trim();
        if (!['manufacture', 'kit', 'subcontract'].includes(bomType)) {
          return res
            .status(400)
            .json({ error: 'Tipe BoM harus salah satu dari: manufacture, kit, subcontract.' });
        }
        const updated = await updateBomType(
          req.workspaceUserId!,
          bomId,
          {
            bomType,
            subcontractVendorId: req.body?.subcontractVendorId
              ? Number(req.body.subcontractVendorId)
              : null,
          },
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memperbarui tipe BoM.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.put(
    '/api/boms/:id/byproducts',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'create_mo'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const bomId = Number(req.params.id);
        if (!Number.isInteger(bomId) || bomId <= 0) {
          return res.status(400).json({ error: 'ID BoM tidak valid.' });
        }
        const byproducts = Array.isArray(req.body?.byproducts) ? req.body.byproducts : [];
        const saved = await saveBomByproducts(
          req.workspaceUserId!,
          bomId,
          byproducts,
          getMutationCtx(req)
        );
        res.json(saved);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menyimpan byproduct BoM.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.patch(
    '/api/bom-lines/:id/alternative-group',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'create_mo'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const lineId = Number(req.params.id);
        if (!Number.isInteger(lineId) || lineId <= 0) {
          return res.status(400).json({ error: 'ID baris BoM tidak valid.' });
        }
        const updated = await updateBomLineAlternativeGroup(
          req.workspaceUserId!,
          lineId,
          req.body?.alternativeGroup ? String(req.body.alternativeGroup) : null,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal memperbarui grup alternatif komponen.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/boms/:id/subcontract-po',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'purchase', action: 'create_po' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const bomId = Number(req.params.id);
        if (!Number.isInteger(bomId) || bomId <= 0) {
          return res.status(400).json({ error: 'ID BoM tidak valid.' });
        }
        const po = await createSubcontractPoFromBom(
          req.workspaceUserId!,
          bomId,
          {
            qty: Number(req.body?.qty),
            vendorId: req.body?.vendorId ? Number(req.body.vendorId) : null,
            unitCost: req.body?.unitCost !== undefined ? Number(req.body.unitCost) : undefined,
            expectedDate: req.body?.expectedDate ? String(req.body.expectedDate) : undefined,
            notes: req.body?.notes ? String(req.body.notes) : undefined,
          },
          getMutationCtx(req)
        );
        res.status(201).json(po);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal membuat PO subkontrak.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/purchase-orders/:id/subcontract-resupply',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'pick_components' },
      { module: 'manufacturing', action: 'create_mo' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const poId = Number(req.params.id);
        if (!Number.isInteger(poId) || poId <= 0) {
          return res.status(400).json({ error: 'ID PO tidak valid.' });
        }
        const result = await resupplySubcontractPo(
          req.workspaceUserId!,
          poId,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal mengirim resupply komponen subkontrak.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/purchase-orders/:id/subcontract-receive',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'receive_fg' },
      { module: 'purchase', action: 'receive_goods' },
      { module: 'manufacturing', action: 'validate_mo' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const poId = Number(req.params.id);
        if (!Number.isInteger(poId) || poId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.stock.subcontractPoInvalidId', undefined, 'ID PO tidak valid.'),
            400,
            'ID PO tidak valid.'
          );
        }
        const result = await receiveSubcontractPo(
          req.workspaceUserId!,
          poId,
          {
            lotNumber: req.body?.lotNumber ? String(req.body.lotNumber) : undefined,
            expiryDate: req.body?.expiryDate ? String(req.body.expiryDate) : undefined,
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal menerima produk jadi subkontrak.', 'err.stock.subcontractReceiveFailed');
      }
    })
  );

  // ============================================================================
  // TAHAP 4: SCRAP, UNBUILD, REORDER RULES & SCHEDULER
  // ============================================================================

  app.post(
    '/api/stock-scraps',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'adjust_stock' },
      { module: 'manufacturing', action: 'produce' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const result = await createStockScrap(
          req.workspaceUserId!,
          {
            lotId: Number(req.body?.lotId),
            qty: Number(req.body?.qty),
            moId: req.body?.moId ? Number(req.body.moId) : null,
            reason: req.body?.reason ? String(req.body.reason) : null,
            scrapLocation: req.body?.scrapLocation ? String(req.body.scrapLocation) : null,
          },
          getMutationCtx(req)
        );
        res.status(201).json(result);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal mencatat scrap stok.', 'err.stock.scrapFailed');
      }
    })
  );

  app.post(
    '/api/mo-unbuilds',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'produce', 1),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const result = await createMoUnbuild(
          req.workspaceUserId!,
          {
            moId: req.body?.moId ? Number(req.body.moId) : null,
            productId: Number(req.body?.productId),
            bomId: req.body?.bomId ? Number(req.body.bomId) : null,
            lotId: req.body?.lotId ? Number(req.body.lotId) : null,
            qty: Number(req.body?.qty),
            reason: req.body?.reason ? String(req.body.reason) : null,
          },
          getMutationCtx(req)
        );
        res.status(201).json(result);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal melakukan unbuild produk.', 'err.stock.unbuildFailed');
      }
    })
  );

  app.put(
    '/api/reorder-rules',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('inventory', 'adjust_stock', 1),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const saved = await upsertReorderRule(
          req.workspaceUserId!,
          {
            productId: Number(req.body?.productId),
            minQty: Number(req.body?.minQty),
            maxQty: Number(req.body?.maxQty),
            leadTimeDays: req.body?.leadTimeDays !== undefined ? Number(req.body.leadTimeDays) : 7,
            actionType: req.body?.actionType ? String(req.body.actionType) : 'auto',
            isActive: req.body?.isActive !== undefined ? Boolean(req.body.isActive) : true,
            notes: req.body?.notes !== undefined ? req.body.notes : null,
          },
          getMutationCtx(req)
        );
        res.json(saved);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menyimpan reorder rule.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.delete(
    '/api/reorder-rules/:id',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('inventory', 'adjust_stock', 1),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const ruleId = Number(req.params.id);
        if (!Number.isInteger(ruleId) || ruleId <= 0) {
          return res.status(400).json({ error: 'ID reorder rule tidak valid.' });
        }
        const deleted = await deleteReorderRule(req.workspaceUserId!, ruleId, getMutationCtx(req));
        res.json(deleted);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menghapus reorder rule.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/replenishment/run-scheduler',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'adjust_stock' },
      { module: 'manufacturing', action: 'create_mo' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const result = await runReplenishmentScheduler(req.workspaceUserId!, getMutationCtx(req));
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menjalankan scheduler pengadaan.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/sales-orders',
    requireAuth,
    requireCompanyContext(),
    requirePermission('sales', 'create'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const hasLines = Array.isArray(req.body?.lines) && req.body.lines.length > 0;
        const hasLegacySingle =
          Boolean(req.body?.bomId || req.body?.productId) && Number(req.body?.qtyOrdered || 0) > 0;
        if (!req.body?.clientId || (!hasLines && !hasLegacySingle)) {
          return res
            .status(400)
            .json({ error: 'Pelanggan dan minimal 1 baris produk / jumlah order wajib diisi.' });
        }
        const so = await createSalesOrder(req.workspaceUserId!, req.body, getMutationCtx(req));
        res.status(201).json(so);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal membuat Sales Order.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.patch(
    '/api/sales-orders/:id',
    requireAuth,
    requireCompanyContext(),
    requirePermission('sales', 'edit'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const soId = Number(req.params.id);
        const updated = await updateDraftSalesOrder(
          req.workspaceUserId!,
          soId,
          req.body || {},
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memperbarui penawaran.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/sales-orders/:id/cancel',
    requireAuth,
    requireCompanyContext(),
    requirePermission('sales', 'cancel'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const soId = Number(req.params.id);
        const updated = await cancelSalesOrder(req.workspaceUserId!, soId, getMutationCtx(req));
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal membatalkan penawaran.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/sales-orders/:id/confirm',
    requireAuth,
    requireCompanyContext(),
    requirePermission('sales', 'confirm'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const soId = Number(req.params.id);
        if (!Number.isInteger(soId) || soId <= 0) {
          return res.status(400).json({ error: 'ID Sales Order tidak valid.' });
        }
        const result = await confirmSalesOrder(
          req.workspaceUserId!,
          soId,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal mengonfirmasi Sales Order.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/manufacturing-orders/from-sales-order',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'create_mo'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const soId = Number(req.body?.salesOrderId || req.body?.id);
        if (!Number.isInteger(soId) || soId <= 0) {
          return res.status(400).json({ error: 'ID Sales Order untuk pembuatan MO wajib diisi.' });
        }
        const { plans, bomId, qtyToProduce, scheduledDate, batchLotNumber, notes } = req.body || {};
        const hasPlanInput =
          (Array.isArray(plans) && plans.length > 0) ||
          bomId !== undefined ||
          qtyToProduce !== undefined ||
          scheduledDate !== undefined ||
          batchLotNumber !== undefined ||
          notes !== undefined;
        const result = hasPlanInput
          ? await createManufacturingOrdersFromSalesOrder(
              req.workspaceUserId!,
              soId,
              {
                plans: Array.isArray(plans) ? plans : undefined,
                bomId: bomId !== undefined && bomId !== null ? Number(bomId) : undefined,
                qtyToProduce:
                  qtyToProduce !== undefined && qtyToProduce !== null
                    ? Number(qtyToProduce)
                    : undefined,
                scheduledDate: scheduledDate ? String(scheduledDate) : undefined,
                batchLotNumber: batchLotNumber ? String(batchLotNumber) : undefined,
                notes: notes ? String(notes) : undefined,
              },
              getMutationCtx(req)
            )
          : await confirmSalesOrderAndTriggerMto(req.workspaceUserId!, soId, getMutationCtx(req));
        res.status(201).json(result);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal membuat Manufacturing Order dari SO.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/sales-orders/:id/unlock',
    requireAuth,
    requireCompanyContext(),
    requirePermission('sales', 'lock_unlock'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const soId = Number(req.params.id);
        const updated = await unlockSalesOrder(req.workspaceUserId!, soId, getMutationCtx(req));
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal membuka kunci Sales Order.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/sales-orders/:id/lock',
    requireAuth,
    requireCompanyContext(),
    requirePermission('sales', 'lock_unlock'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const soId = Number(req.params.id);
        const updated = await lockSalesOrder(req.workspaceUserId!, soId, getMutationCtx(req));
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal mengunci Sales Order.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/sales-orders/:id/deliver',
    requireAuth,
    requireCompanyContext(),
    (req: AuthRequest, res, next) => {
      const guard =
        req.activeCompany?.companyRole === 'trading'
          ? requirePermission('sales', 'validate_do')
          : requirePermission('inventory', 'validate_do');
      return guard(req, res, next);
    },
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const soId = Number(req.params.id);
        const rawQty = req.body?.qtyDelivered;
        const qtyDelivered =
          rawQty !== undefined && rawQty !== null && Number(rawQty) > 0
            ? Number(rawQty)
            : undefined;
        const result = await deliverSalesOrder(
          req.workspaceUserId!,
          soId,
          qtyDelivered,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memvalidasi pengiriman.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/sales-orders/:id/duplicate',
    requireAuth,
    requireCompanyContext(),
    requirePermission('sales', 'create'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const soId = Number(req.params.id);
        const created = await duplicateSalesOrder(
          req.workspaceUserId!,
          soId,
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menggandakan penawaran.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/sales-orders/:id/create-invoice',
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: 'sales', action: 'create_draft_invoice' },
      { module: 'invoicing', action: 'create_draft' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const soId = Number(req.params.id);
        const result = await createInvoiceForSalesOrder(
          req.workspaceUserId!,
          soId,
          getMutationCtx(req)
        );
        res.status(201).json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal membuat faktur penjualan.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.delete(
    '/api/sales-orders/:id',
    requireAuth,
    requireCompanyContext(),
    requirePermission('sales', 'cancel'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const soId = Number(req.params.id);
        const deleted = await deleteSalesOrder(req.workspaceUserId!, soId, getMutationCtx(req));
        res.json(deleted);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menghapus penawaran.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/manufacturing-orders/:id/stage',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    (req: AuthRequest, res, next) => {
      const nextStage = String(req.body?.nextStage || '');
      if (nextStage === 'done') {
        return requirePermission('manufacturing', 'validate_mo', 1)(req, res, next);
      }
      if (nextStage === 'qc_check') {
        return requireAnyPermission([
          { module: 'manufacturing', action: 'produce' },
          { module: 'shopfloor', action: 'produce' },
          { module: 'quality', action: 'inspect_ipc' },
          { module: 'quality', action: 'decide' },
        ])(req, res, next);
      }
      return requireAnyPermission([
        { module: 'manufacturing', action: 'produce' },
        { module: 'shopfloor', action: 'produce' },
        { module: 'quality', action: 'decide' },
      ])(req, res, next);
    },
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const moId = Number(req.params.id);
        const { nextStage, qcNotes } = req.body || {};
        if (!nextStage) {
          return res.status(400).json({ error: 'Tahap produksi berikutnya wajib ditentukan.' });
        }
        const result = await advanceManufacturingStage(
          req.workspaceUserId!,
          moId,
          nextStage,
          qcNotes,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memajukan tahap produksi.';
        res.status(400).json({ error: msg });
      }
    })
  );

  // Tahap 1: PPIC scheduling for Draft / Material Check MO (allowed even with material shortage)
  app.patch(
    '/api/manufacturing-orders/:id/schedule',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'manufacturing', action: 'produce' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return res.status(400).json({ error: 'ID MO tidak valid.' });
        }
        const updated = await scheduleManufacturingOrder(
          req.workspaceUserId!,
          moId,
          {
            scheduledDate:
              typeof req.body?.scheduledDate === 'string' ? req.body.scheduledDate : undefined,
            planningNotes:
              req.body?.planningNotes !== undefined
                ? req.body.planningNotes === null
                  ? null
                  : String(req.body.planningNotes)
                : undefined,
            batchLotNumber:
              req.body?.batchLotNumber !== undefined
                ? req.body.batchLotNumber === null
                  ? null
                  : String(req.body.batchLotNumber)
                : undefined,
            expiryDate:
              req.body?.expiryDate !== undefined
                ? req.body.expiryDate === null
                  ? null
                  : String(req.body.expiryDate)
                : undefined,
            confirmSchedule: Boolean(req.body?.confirmSchedule),
          },
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal menjadwalkan Manufacturing Order.';
        res.status(400).json({ error: msg });
      }
    })
  );

  // Step 4: Manufacturing & Inventory Execution Routes (PT SHI)
  app.post(
    '/api/manufacturing-orders/:id/recalculate-materials',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'inventory', action: 'pick_component' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return res.status(400).json({ error: 'ID MO tidak valid.' });
        }
        const updated = await recalculateMoMaterials(
          req.workspaceUserId!,
          moId,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal mengecek ulang ketersediaan bahan MO.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/manufacturing-orders/:id/cancel',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'cancel_mo'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return res.status(400).json({ error: 'ID MO tidak valid.' });
        }
        const updated = await cancelManufacturingOrder(
          req.workspaceUserId!,
          moId,
          typeof req.body?.reason === 'string' ? req.body.reason : undefined,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal membatalkan Manufacturing Order.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.patch(
    '/api/manufacturing-orders/:id/qty-to-produce',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'manufacturing', action: 'validate_mo' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.mo.invalidId', undefined, 'ID MO tidak valid.', { status: 400 }),
            400,
            'ID MO tidak valid.'
          );
        }
        const qtyToProduce = Number(req.body?.qtyToProduce);
        if (!Number.isFinite(qtyToProduce) || qtyToProduce <= 0) {
          return sendErrorResponse(
            res,
            appError('err.mo.qtyInvalid', undefined, 'Qty produksi baru harus lebih dari 0.', {
              status: 400,
            }),
            400,
            'Qty produksi baru harus lebih dari 0.'
          );
        }
        const updated = await updateMoQtyToProduce(
          req.workspaceUserId!,
          moId,
          qtyToProduce,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        return sendErrorResponse(
          res,
          error,
          400,
          'Gagal mengubah qty produksi MO.',
          'err.mo.qtyUpdateFailed'
        );
      }
    })
  );

  app.post(
    '/api/manufacturing-orders/:id/reset-to-draft',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'manufacturing', action: 'cancel_mo' },
      { module: 'manufacturing', action: 'validate_mo' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return res.status(400).json({ error: 'ID MO tidak valid.' });
        }
        const updated = await resetMoToDraft(
          req.workspaceUserId!,
          moId,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal mengembalikan MO ke Draft.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/manufacturing-orders/:id/split',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'manufacturing', action: 'validate_mo' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.mo.invalidId', undefined, 'ID MO tidak valid.', { status: 400 }),
            400,
            'ID MO tidak valid.'
          );
        }
        const rawLines = Array.isArray(req.body?.lines) ? req.body.lines : [];
        const result = await splitManufacturingOrder(
          req.workspaceUserId!,
          moId,
          {
            maxBatchSize:
              req.body?.maxBatchSize !== undefined ? Number(req.body.maxBatchSize) : undefined,
            lines: rawLines.map((l: Record<string, unknown>) => ({
              qty: Number(l?.qty),
              responsibleName:
                typeof l?.responsibleName === 'string' ? l.responsibleName : null,
              scheduledDate: typeof l?.scheduledDate === 'string' ? l.scheduledDate : '',
              batchLotNumber:
                typeof l?.batchLotNumber === 'string' ? l.batchLotNumber : '',
              expiryDate: typeof l?.expiryDate === 'string' ? l.expiryDate : null,
            })),
          },
          getMutationCtx(req)
        );
        res.status(201).json(result);
      } catch (error: unknown) {
        return sendErrorResponse(
          res,
          error,
          400,
          'Gagal memecah Manufacturing Order.',
          'err.mo.splitFailed'
        );
      }
    })
  );

  app.post(
    '/api/manufacturing-orders/:id/create-picking',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'manufacturing', action: 'produce' },
      { module: 'inventory', action: 'pick_component' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.mo.invalidId', undefined, 'ID MO tidak valid.'),
            400,
            'ID MO tidak valid.'
          );
        }
        const picking = await createComponentPickingForMo(
          req.workspaceUserId!,
          moId,
          getMutationCtx(req)
        );
        res.status(201).json(picking);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal membuat Component Picking Request.', 'err.picking.createFailed');
      }
    })
  );

  app.post(
    '/api/component-pickings/:id/pick',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('inventory', 'pick_component'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const pickingId = Number(req.params.id);
        if (!Number.isInteger(pickingId) || pickingId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.picking.invalidId', undefined, 'ID Component Picking tidak valid.'),
            400,
            'ID Component Picking tidak valid.'
          );
        }
        const updated = await pickComponentRequest(
          req.workspaceUserId!,
          pickingId,
          req.body || {},
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal memproses picking komponen gudang.', 'err.picking.pickFailed');
      }
    })
  );

  app.post(
    '/api/component-pickings/:id/check-availability',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'pick_component' },
      { module: 'manufacturing', action: 'create_mo' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const pickingId = Number(req.params.id);
        if (!Number.isInteger(pickingId) || pickingId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.picking.invalidId', undefined, 'ID Component Picking tidak valid.'),
            400,
            'ID Component Picking tidak valid.'
          );
        }
        const result = await recheckComponentPickingAvailability(
          req.workspaceUserId!,
          pickingId,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal mengecek ketersediaan stok picking komponen.', 'err.picking.recheckFailed');
      }
    })
  );

  app.post(
    '/api/component-pickings/:id/cancel',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'pick_component' },
      { module: 'manufacturing', action: 'cancel_mo' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const pickingId = Number(req.params.id);
        if (!Number.isInteger(pickingId) || pickingId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.picking.invalidId', undefined, 'ID Component Picking tidak valid.'),
            400,
            'ID Component Picking tidak valid.'
          );
        }
        const updated = await cancelComponentPicking(
          req.workspaceUserId!,
          pickingId,
          typeof req.body?.reason === 'string' ? req.body.reason : undefined,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal membatalkan dokumen picking komponen.', 'err.picking.cancelFailed');
      }
    })
  );

  app.post(
    '/api/component-pickings/:id/confirm-receipt',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'produce' },
      { module: 'shopfloor', action: 'produce' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const pickingId = Number(req.params.id);
        if (!Number.isInteger(pickingId) || pickingId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.picking.invalidId', undefined, 'ID Component Picking tidak valid.'),
            400,
            'ID Component Picking tidak valid.'
          );
        }
        const updated = await confirmProductionComponentReceipt(
          req.workspaceUserId!,
          pickingId,
          typeof req.body?.notes === 'string' ? req.body.notes : undefined,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal mengonfirmasi penerimaan komponen oleh Produksi.', 'err.picking.confirmReceiptFailed');
      }
    })
  );

  app.post(
    '/api/manufacturing-orders/:id/outputs',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'complete_output' },
      { module: 'shopfloor', action: 'produce' },
      { module: 'manufacturing', action: 'produce' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.mo.invalidId', undefined, 'ID MO tidak valid.', { status: 400 }),
            400,
            'ID MO tidak valid.'
          );
        }
        if (req.body?.actualQtyProduced === undefined || req.body?.actualQtyProduced === null) {
          return sendErrorResponse(
            res,
            appError(
              'err.mo.outputQtyRequired',
              undefined,
              'Kuantitas hasil produksi aktual wajib diisi.',
              { status: 400 }
            ),
            400,
            'Kuantitas hasil produksi aktual wajib diisi.'
          );
        }
        const created = await reportProductionOutput(
          req.workspaceUserId!,
          moId,
          {
            actualQtyProduced: Number(req.body.actualQtyProduced),
            rejectQty: req.body.rejectQty !== undefined ? Number(req.body.rejectQty) : 0,
            wasteQty: req.body.wasteQty !== undefined ? Number(req.body.wasteQty) : 0,
            batchLotNumber:
              typeof req.body.batchLotNumber === 'string' ? req.body.batchLotNumber : undefined,
            expiryDate: typeof req.body.expiryDate === 'string' ? req.body.expiryDate : undefined,
            notes: typeof req.body.notes === 'string' ? req.body.notes : undefined,
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        return sendErrorResponse(
          res,
          error,
          400,
          'Gagal mencatat output produksi.',
          'err.mo.outputReportFailed'
        );
      }
    })
  );

  app.post(
    '/api/manufacturing-orders/:id/validate-completion',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'validate_mo', 1),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.mo.invalidId', undefined, 'ID MO tidak valid.', { status: 400 }),
            400,
            'ID MO tidak valid.'
          );
        }
        const rawBody = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        const result = await validateMoCompletion(
          req.workspaceUserId!,
          moId,
          {
            ...rawBody,
            confirmShortage: rawBody.confirmShortage === true,
            confirmConsumptionVariance: rawBody.confirmConsumptionVariance === true,
            createBackorder: rawBody.createBackorder === true,
            backorderLotNumber:
              typeof rawBody.backorderLotNumber === 'string'
                ? rawBody.backorderLotNumber
                : undefined,
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        return sendErrorResponse(
          res,
          error,
          400,
          'Gagal memvalidasi selesai MO.',
          'err.mo.validateFailed'
        );
      }
    })
  );

  app.patch(
    '/api/manufacturing-orders/:id/consumption',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'manufacturing', action: 'produce' },
      { module: 'manufacturing', action: 'complete_output' },
      { module: 'manufacturing', action: 'validate_mo' },
      { module: 'shopfloor', action: 'produce' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.mo.invalidId', undefined, 'ID MO tidak valid.', { status: 400 }),
            400,
            'ID MO tidak valid.'
          );
        }
        const qtyProduced =
          req.body?.qtyProduced !== undefined && req.body?.qtyProduced !== null
            ? Number(req.body.qtyProduced)
            : undefined;
        const moves = Array.isArray(req.body?.moves)
          ? (req.body.moves as Array<{ moveId: number; qtyConsumed: number }>)
          : [];
        const updated = await updateMoConsumption(
          req.workspaceUserId!,
          moId,
          { qtyProduced, moves },
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        return sendErrorResponse(
          res,
          error,
          400,
          'Gagal memperbarui konsumsi bahan MO.',
          'err.mo.consumptionUpdateFailed'
        );
      }
    })
  );

  app.post(
    '/api/manufacturing-orders/:id/components',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'manufacturing', action: 'produce' },
      { module: 'manufacturing', action: 'complete_output' },
      { module: 'manufacturing', action: 'validate_mo' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return res.status(400).json({ error: 'ID MO tidak valid.' });
        }
        const created = await addManualMoComponentLine(
          req.workspaceUserId!,
          moId,
          {
            componentId: Number(req.body?.componentId),
            qtyRequired: Number(req.body?.qtyRequired),
            qtyConsumed:
              req.body?.qtyConsumed !== undefined ? Number(req.body.qtyConsumed) : 0,
            supplySource:
              typeof req.body?.supplySource === 'string'
                ? req.body.supplySource
                : undefined,
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal menambah baris komponen manual MO.';
        res.status(400).json({ error: msg });
      }
    })
  );

  // Tahap 3 / Odoo 19 MRP: Workcenters, Routing & MO Workorders
  app.get(
    '/api/workcenters',
    requireAuth,
    requireCompanyContext(),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const ids =
          req.selectedCompanyIds && req.selectedCompanyIds.length > 0
            ? req.selectedCompanyIds
            : req.activeCompany?.id
              ? [req.activeCompany.id]
              : [];
        const rows = await listWorkcenters(ids);
        res.json(rows);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memuat daftar Workcenter.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/workcenters',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'manufacturing', action: 'produce' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        if (!req.body?.code || !req.body?.name) {
          return res.status(400).json({ error: 'Kode dan Nama Workcenter wajib diisi.' });
        }
        const created = await createWorkcenter(
          req.workspaceUserId!,
          req.body,
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal membuat Workcenter.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.patch(
    '/api/workcenters/:id',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'manufacturing', action: 'produce' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const wcId = Number(req.params.id);
        if (!Number.isInteger(wcId) || wcId <= 0) {
          return res.status(400).json({ error: 'ID Workcenter tidak valid.' });
        }
        const updated = await updateWorkcenter(
          req.workspaceUserId!,
          wcId,
          req.body || {},
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memperbarui Workcenter.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/manufacturing-orders/:id/workorders',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'create_mo' },
      { module: 'manufacturing', action: 'produce' },
      { module: 'shopfloor', action: 'produce' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return res.status(400).json({ error: 'ID MO tidak valid.' });
        }
        if (!req.body?.name || !req.body?.workcenterId) {
          return res.status(400).json({ error: 'Nama operasi dan Workcenter wajib diisi.' });
        }
        const created = await createManualMoWorkorder(
          req.workspaceUserId!,
          moId,
          {
            sequence:
              req.body.sequence !== undefined ? Number(req.body.sequence) : undefined,
            name: String(req.body.name),
            workcenterId: Number(req.body.workcenterId),
            durationExpectedMin:
              req.body.durationExpectedMin !== undefined
                ? Number(req.body.durationExpectedMin)
                : undefined,
            scheduledStart:
              typeof req.body.scheduledStart === 'string' ? req.body.scheduledStart : undefined,
            notes: typeof req.body.notes === 'string' ? req.body.notes : undefined,
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menambah Work Order.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/mo-workorders/:id/start',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'produce' },
      { module: 'shopfloor', action: 'produce' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const woId = Number(req.params.id);
        if (!Number.isInteger(woId) || woId <= 0) {
          return res.status(400).json({ error: 'ID Work Order tidak valid.' });
        }
        const result = await startMoWorkorder(
          req.workspaceUserId!,
          woId,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memulai Work Order.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/mo-workorders/:id/pause',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'produce' },
      { module: 'shopfloor', action: 'produce' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const woId = Number(req.params.id);
        if (!Number.isInteger(woId) || woId <= 0) {
          return res.status(400).json({ error: 'ID Work Order tidak valid.' });
        }
        const updated = await pauseMoWorkorder(
          req.workspaceUserId!,
          woId,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menjeda Work Order.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/mo-workorders/:id/done',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'produce' },
      { module: 'shopfloor', action: 'produce' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const woId = Number(req.params.id);
        if (!Number.isInteger(woId) || woId <= 0) {
          return res.status(400).json({ error: 'ID Work Order tidak valid.' });
        }
        const result = await doneMoWorkorder(
          req.workspaceUserId!,
          woId,
          {
            durationRealMin:
              req.body?.durationRealMin !== undefined
                ? Number(req.body.durationRealMin)
                : undefined,
            notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menyelesaikan Work Order.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/fg-transfers/:id/receive',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'receive_fg' },
      { module: 'inventory', action: 'receive' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const transferId = Number(req.params.id);
        if (!Number.isInteger(transferId) || transferId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.receipt.fgTransferInvalidId', undefined, 'ID FG Receipt Transfer tidak valid.'),
            400,
            'ID FG Receipt Transfer tidak valid.'
          );
        }
        const result = await receiveFgTransfer(
          req.workspaceUserId!,
          transferId,
          req.body || {},
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal menerima Barang Jadi ke Gudang FG.', 'err.receipt.fgTransferReceiveFailed');
      }
    })
  );

  app.post(
    '/api/material-returns',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'manufacturing', action: 'produce' },
      { module: 'shopfloor', action: 'produce' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const moId = Number(req.body?.moId);
        if (!Number.isInteger(moId) || moId <= 0 || !Array.isArray(req.body?.lines)) {
          return sendErrorResponse(
            res,
            appError('err.return.materialLinesRequired', undefined, 'MO dan daftar baris sisa bahan wajib diisi.'),
            400,
            'MO dan daftar baris sisa bahan wajib diisi.'
          );
        }
        const created = await createMaterialReturn(
          req.workspaceUserId!,
          {
            moId,
            pickingRequestId: req.body.pickingRequestId ? Number(req.body.pickingRequestId) : null,
            notes: typeof req.body.notes === 'string' ? req.body.notes : undefined,
            lines: req.body.lines,
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal mengajukan Material Return.', 'err.return.materialCreateFailed');
      }
    })
  );

  app.post(
    '/api/material-returns/:id/receive',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'pick_component' },
      { module: 'inventory', action: 'receive' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const returnId = Number(req.params.id);
        if (!Number.isInteger(returnId) || returnId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.return.materialInvalidId', undefined, 'ID Material Return tidak valid.'),
            400,
            'ID Material Return tidak valid.'
          );
        }
        const updated = await receiveMaterialReturn(
          req.workspaceUserId!,
          returnId,
          typeof req.body?.notes === 'string' ? req.body.notes : undefined,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal menerima Material Return ke Gudang RM.', 'err.return.materialReceiveFailed');
      }
    })
  );

  app.get(
    '/api/purchase-requests',
    requireAuth,
    requireCompanyContext(),
    requirePermission('purchase', 'view'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const scopeIds =
          req.selectedCompanyIds && req.selectedCompanyIds.length > 0
            ? req.selectedCompanyIds
            : req.activeCompanyId
              ? [req.activeCompanyId]
              : [];
        if (!isMultiCompanySchemaReady() || scopeIds.length === 0) {
          return res.json([]);
        }
        const rows = await db
          .select()
          .from(purchaseRequests)
          .where(
            or(
              inArray(purchaseRequests.companyId, scopeIds),
              inArray(purchaseRequests.tradingOwnerId, scopeIds),
              inArray(purchaseRequests.buyerCompanyId, scopeIds),
              inArray(purchaseRequests.physicalCompanyId, scopeIds)
            )
          )
          .orderBy(desc(purchaseRequests.id));
        return res.json(rows);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memuat Purchase Request.';
        return res.status(500).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/purchase-requests/:id/approve',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('purchase', 'approve_pr', 1),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const prId = Number(req.params.id);
        if (!Number.isInteger(prId) || prId <= 0) {
          return res.status(400).json({ error: 'ID Purchase Request tidak valid.' });
        }
        const updated = await approvePurchaseRequest(
          req.workspaceUserId!,
          prId,
          typeof req.body?.notes === 'string' ? req.body.notes : undefined,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menyetujui Purchase Request.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/purchase-requests/:id/reject',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('purchase', 'approve_pr', 1),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const prId = Number(req.params.id);
        if (!Number.isInteger(prId) || prId <= 0) {
          return res.status(400).json({ error: 'ID Purchase Request tidak valid.' });
        }
        const updated = await rejectPurchaseRequest(
          req.workspaceUserId!,
          prId,
          typeof req.body?.notes === 'string' ? req.body.notes : undefined,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menolak Purchase Request.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.get(
    '/api/stock-moves',
    requireAuth,
    requireCompanyContext(),
    requirePermission('inventory', 'view'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const scopeIds =
          req.selectedCompanyIds && req.selectedCompanyIds.length > 0
            ? req.selectedCompanyIds
            : req.activeCompanyId
              ? [req.activeCompanyId]
              : [];
        if (!isMultiCompanySchemaReady() || scopeIds.length === 0) {
          return res.json([]);
        }
        const rows = await db
          .select()
          .from(stockMoves)
          .where(
            or(
              inArray(stockMoves.companyId, scopeIds),
              inArray(stockMoves.physicalCompanyId, scopeIds),
              inArray(stockMoves.ownerCompanyId, scopeIds)
            )
          )
          .orderBy(desc(stockMoves.id))
          .limit(200);
        return res.json(rows);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memuat histori pergerakan stok.';
        return res.status(500).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/purchase-requests/convert-to-po',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon', 'trading'] }),
    requireAnyPermission([
      { module: 'purchase', action: 'create_po' },
      { module: 'purchase', action: 'create_pr' },
      { module: 'purchase', action: 'consolidate_pr' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const {
          prIds,
          supplierId,
          buyerCompanyId,
          expectedDate,
          deliveryLocationCode,
          shippingAddress,
          notes,
          state,
          lineOverrides,
        } = req.body || {};
        if (!Array.isArray(prIds) || prIds.length === 0 || !supplierId) {
          return res
            .status(400)
            .json({ error: 'Pilih minimal 1 Purchase Request dan Vendor tujuan.' });
        }
        const created = await convertPurchaseRequestsToPo(
          req.workspaceUserId!,
          {
            prIds: prIds.map((id: unknown) => Number(id)),
            supplierId: Number(supplierId),
            buyerCompanyId: buyerCompanyId ? Number(buyerCompanyId) : null,
            expectedDate: expectedDate ? String(expectedDate) : undefined,
            deliveryLocationCode: deliveryLocationCode ? String(deliveryLocationCode) : undefined,
            shippingAddress: shippingAddress ? String(shippingAddress) : undefined,
            notes: notes ? String(notes) : null,
            state,
            lineOverrides: Array.isArray(lineOverrides) ? lineOverrides : undefined,
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal mengonversi PR menjadi PO atas nama Trading.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/purchase-orders',
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: 'purchase', action: 'create_po' },
      { module: 'purchase', action: 'create_pr' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const {
          supplierId,
          productId,
          qty,
          unitCost,
          expectedDate,
          sourceMoId,
          sourceSalesOrderId,
          sourcePrIds,
          poScope,
          intercompanyTargetCompanyId,
          buyerCompanyId,
          deliveryWarehouseId,
          deliveryLocationCode,
          shippingAddress,
          vendorRef,
          notes,
          state,
          lines,
        } = req.body || {};
        const hasLines = Array.isArray(lines) && lines.length > 0;
        const hasSingleItem = Boolean(productId) && Number(qty || 0) > 0;
        const hasSourcePrs = Array.isArray(sourcePrIds) && sourcePrIds.length > 0;
        const isIntercompanyMaklon = poScope === 'intercompany_maklon';
        if ((!supplierId && !isIntercompanyMaklon) || (!hasLines && !hasSingleItem && !hasSourcePrs)) {
          return res
            .status(400)
            .json({ error: 'Vendor dan minimal 1 baris produk / PR / kuantitas wajib diisi.' });
        }
        const created = await createPurchaseOrder(
          req.workspaceUserId!,
          {
            supplierId: supplierId ? Number(supplierId) : null,
            productId: productId ? Number(productId) : null,
            qty: qty !== undefined ? Number(qty) : undefined,
            unitCost: unitCost !== undefined ? Number(unitCost) : undefined,
            expectedDate: expectedDate ? String(expectedDate) : undefined,
            sourceMoId: sourceMoId ? Number(sourceMoId) : null,
            sourceSalesOrderId: sourceSalesOrderId ? Number(sourceSalesOrderId) : null,
            sourcePrIds: Array.isArray(sourcePrIds)
              ? sourcePrIds.map((id: unknown) => Number(id))
              : undefined,
            poScope,
            intercompanyTargetCompanyId: intercompanyTargetCompanyId
              ? Number(intercompanyTargetCompanyId)
              : null,
            buyerCompanyId: buyerCompanyId ? Number(buyerCompanyId) : null,
            deliveryWarehouseId: deliveryWarehouseId ? Number(deliveryWarehouseId) : null,
            deliveryLocationCode: deliveryLocationCode ? String(deliveryLocationCode) : null,
            shippingAddress: shippingAddress ? String(shippingAddress) : null,
            vendorRef: vendorRef ? String(vendorRef) : null,
            notes: notes ? String(notes) : null,
            state,
            lines,
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal membuat Permintaan Penawaran / PO.';
        res.status(400).json({ error: msg });
      }
    })
  );

  // Step 3: Trading SO -> PO Jasa Maklon ke PT SHI
  app.post(
    '/api/trading/sales-orders/:id/create-maklon-po',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['trading'] }),
    requireAnyPermission([
      { module: 'purchase', action: 'create_po' },
      { module: 'sales', action: 'confirm' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const soId = Number(req.params.id);
        if (!Number.isInteger(soId) || soId <= 0) {
          return res.status(400).json({ error: 'ID Sales Order Trading tidak valid.' });
        }
        const created = await createMaklonPoFromTradingSo(
          req.workspaceUserId!,
          soId,
          req.body || {},
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Gagal menerbitkan PO Jasa Maklon dari SO Trading.';
        res.status(400).json({ error: msg });
      }
    })
  );

  // Step 3: Incoming PO Jasa Maklon Trading -> Draft SO Jasa Maklon di PT SHI
  app.post(
    '/api/shi/intercompany-pos/:poId/create-sales-order',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('sales', 'create'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const poId = Number(req.params.poId);
        if (!Number.isInteger(poId) || poId <= 0) {
          return res.status(400).json({ error: 'ID PO Jasa Maklon tidak valid.' });
        }
        const createdSo = await createShiSalesOrderFromIntercompanyPo(
          req.workspaceUserId!,
          poId,
          getMutationCtx(req)
        );
        res.status(201).json(createdSo);
      } catch (error: unknown) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Gagal membuat Sales Order Jasa Maklon SHI dari PO Trading.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.patch(
    '/api/purchase-orders/:id',
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: 'purchase', action: 'edit_po' },
      { module: 'purchase', action: 'create_po' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const poId = Number(req.params.id);
        if (!Number.isInteger(poId) || poId <= 0) {
          return res.status(400).json({ error: 'ID Purchase Order tidak valid.' });
        }
        const updated = await updatePurchaseOrder(
          req.workspaceUserId!,
          poId,
          req.body || {},
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memperbarui Purchase Order.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/purchase-orders/bulk-bills',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['trading'] }),
    (req: AuthRequest, res, next) => {
      const targetState = String(req.body?.state || 'draft');
      const actionKey = targetState === 'posted' ? 'post_invoice' : 'create_draft';
      return requirePermission('invoicing', actionKey, 0, {
        requireCrossCompanyFinanceIfHomeShi: true,
      })(req, res, next);
    },
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const rawIds = Array.isArray(req.body?.poIds) ? req.body.poIds : [];
        const poIds = rawIds
          .map((id: unknown) => Number(id))
          .filter((id: number) => Number.isInteger(id) && id > 0);
        if (poIds.length === 0) {
          return res.status(400).json({ error: 'Pilih minimal satu Purchase Order.' });
        }
        const state = req.body?.state === 'posted' ? 'posted' : 'draft';
        const summary = await createVendorBillsBulkFromPurchaseOrders(
          req.workspaceUserId!,
          poIds,
          { state },
          getMutationCtx(req)
        );
        res.status(200).json(summary);
      } catch (error: unknown) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Gagal menerbitkan Vendor Bill massal.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/purchase-orders/bulk-delete',
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: 'purchase', action: 'cancel' },
      { module: 'purchase', action: 'edit_po' },
      { module: 'purchase', action: 'create_po' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const rawIds = Array.isArray(req.body?.poIds) ? req.body.poIds : [];
        const poIds = rawIds
          .map((id: unknown) => Number(id))
          .filter((id: number) => Number.isInteger(id) && id > 0);
        if (poIds.length === 0) {
          return res.status(400).json({ error: 'Pilih minimal satu Purchase Order.' });
        }
        const summary = await deletePurchaseOrdersBulk(
          req.workspaceUserId!,
          poIds,
          getMutationCtx(req)
        );
        res.status(200).json(summary);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal menghapus Purchase Order.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/purchase-orders/bulk-pdf',
    requireAuth,
    requireCompanyContext(),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const rawIds = Array.isArray(req.body?.poIds) ? req.body.poIds : [];
        const poIds = rawIds
          .map((id: unknown) => Number(id))
          .filter((id: number) => Number.isInteger(id) && id > 0);
        if (poIds.length === 0) {
          return res
            .status(400)
            .json({ error: 'Pilih minimal satu Purchase Order untuk dicetak.' });
        }
        const variant = req.body?.variant === 'rfq' ? 'rfq' : 'purchase_order';
        const rawDocLang = req.body?.docLang ?? req.query?.lang;
        const requestedDocLang =
          rawDocLang === 'en' || rawDocLang === 'id' ? rawDocLang : undefined;
        const prefs = await getUserPreferences(req.dbUser!.id);
        const result = await generateCombinedPurchaseOrderPdf(
          poIds,
          variant,
          {
            workspaceUserId: req.workspaceUserId!,
            actorUserId: req.dbUser!.id,
            activeCompany: req.activeCompany!,
            allowedCompanies: req.allowedCompanies ?? [req.activeCompany!],
            allowedCompanyIds: req.allowedCompanyIds ?? [req.activeCompany!.id],
            userRole: req.dbUser!.role,
            preferences: {
              language: prefs.language,
              numberFormat: prefs.numberFormat,
              dateFormat: prefs.dateFormat,
            },
          },
          requestedDocLang
        );
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${result.filename}"`
        );
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Document-Count', String(result.count));
        res.setHeader('X-Document-Owner-Company', result.ownerCompanyCode);
        res.setHeader('X-Document-Language', result.docLang);
        return res.status(200).send(result.buffer);
      } catch (error: unknown) {
        if (error instanceof DocumentPdfError) {
          return res.status(error.status).json({
            code: error.code,
            error: error.message,
          });
        }
        const msg =
          error instanceof Error ? error.message : 'Gagal membuat PDF gabungan PO.';
        return res.status(500).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/expenses/print-combined',
    requireAuth,
    requireCompanyContext(),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const rawIds = Array.isArray(req.body?.expenseIds) ? req.body.expenseIds : [];
        const expenseIds = rawIds
          .map((id: unknown) => Number(id))
          .filter((id: number) => Number.isInteger(id) && id > 0);
        if (expenseIds.length === 0) {
          return res
            .status(400)
            .json({ error: 'Pilih minimal satu klaim biaya untuk dicetak.' });
        }
        const mode = req.body?.mode === 'by_journal' ? 'by_journal' : 'per_claim';
        const rawDocLang = req.body?.docLang ?? req.query?.lang;
        const requestedDocLang =
          rawDocLang === 'en' || rawDocLang === 'id' ? rawDocLang : undefined;
        const prefs = await getUserPreferences(req.dbUser!.id);
        const result = await generateCombinedExpenseClaimPdf(
          expenseIds,
          mode,
          {
            workspaceUserId: req.workspaceUserId!,
            actorUserId: req.dbUser!.id,
            activeCompany: req.activeCompany!,
            allowedCompanies: req.allowedCompanies ?? [req.activeCompany!],
            allowedCompanyIds: req.allowedCompanyIds ?? [req.activeCompany!.id],
            userRole: req.dbUser!.role,
            preferences: {
              language: prefs.language,
              numberFormat: prefs.numberFormat,
              dateFormat: prefs.dateFormat,
            },
          },
          requestedDocLang
        );
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `inline; filename="${result.filename}"`
        );
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Document-Count', String(result.count));
        res.setHeader('X-Document-Owner-Company', result.ownerCompanyCode);
        res.setHeader('X-Document-Language', result.docLang);
        return res.status(200).send(result.buffer);
      } catch (error: unknown) {
        if (error instanceof DocumentPdfError) {
          return res.status(error.status).json({
            code: error.code,
            error: error.message,
          });
        }
        const msg =
          error instanceof Error ? error.message : 'Gagal membuat PDF Bukti Klaim Biaya.';
        return res.status(500).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/purchase-orders/:id/create-bill',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['trading'] }),
    (req: AuthRequest, res, next) => {
      const targetState = String(req.body?.state || 'draft');
      const actionKey = targetState === 'posted' ? 'post_invoice' : 'create_draft';
      return requirePermission('invoicing', actionKey, 0, {
        requireCrossCompanyFinanceIfHomeShi: true,
      })(req, res, next);
    },
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const poId = Number(req.params.id);
        if (!Number.isInteger(poId) || poId <= 0) {
          return res.status(400).json({ error: 'ID Purchase Order tidak valid.' });
        }
        const { amount, taxAmount, dueDate, description, state } = req.body || {};
        const created = await createVendorBillFromPurchaseOrder(
          req.workspaceUserId!,
          poId,
          {
            amount: amount !== undefined ? Number(amount) : undefined,
            taxAmount: taxAmount !== undefined ? Number(taxAmount) : undefined,
            dueDate: dueDate ? String(dueDate) : undefined,
            description: description ? String(description) : undefined,
            state: state === 'posted' ? 'posted' : 'draft',
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Gagal menerbitkan Vendor Bill Trading dari Purchase Order.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/purchase-orders/:id/state',
    requireAuth,
    requireCompanyContext(),
    (req: AuthRequest, res, next) => {
      const nextState = String(req.body?.state || '');
      if (nextState === 'ordered') {
        return requirePermission('purchase', 'confirm_po')(req, res, next);
      }
      if (nextState === 'cancelled') {
        return requirePermission('purchase', 'cancel')(req, res, next);
      }
      return requireAnyPermission([
        { module: 'purchase', action: 'edit_po' },
        { module: 'purchase', action: 'create_po' },
      ])(req, res, next);
    },
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const poId = Number(req.params.id);
        const { state } = req.body || {};
        if (!state) return res.status(400).json({ error: 'Status PO wajib diisi.' });
        const result = await updatePurchaseOrderState(
          req.workspaceUserId!,
          poId,
          state,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memperbarui PO.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.patch(
    '/api/purchase-orders/:id/priority',
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: 'purchase', action: 'edit_po' },
      { module: 'purchase', action: 'create_po' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const poId = Number(req.params.id);
        if (!Number.isInteger(poId) || poId <= 0) {
          return res.status(400).json({ error: 'ID Purchase Order tidak valid.' });
        }
        if (typeof req.body?.priority !== 'boolean') {
          return res.status(400).json({ error: 'Nilai prioritas wajib berupa boolean.' });
        }
        const result = await updatePurchaseOrderPriority(
          req.workspaceUserId!,
          poId,
          req.body.priority,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memperbarui prioritas PO.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.get(
    '/api/purchase-orders/:id/messages',
    requireAuth,
    requireCompanyContext(),
    requirePermission('purchase', 'view'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const poId = Number(req.params.id);
        if (!Number.isInteger(poId) || poId <= 0) {
          return res.status(400).json({ error: 'ID Purchase Order tidak valid.' });
        }
        const rows = await listPoMessages(req.workspaceUserId!, poId, getMutationCtx(req));
        res.json({ messages: rows });
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memuat riwayat chatter PO.';
        res.status(msg.includes('tidak ditemukan') ? 404 : 400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/purchase-orders/:id/messages',
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: 'purchase', action: 'edit_po' },
      { module: 'purchase', action: 'create_po' },
      { module: 'purchase', action: 'confirm_po' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const poId = Number(req.params.id);
        if (!Number.isInteger(poId) || poId <= 0) {
          return res.status(400).json({ error: 'ID Purchase Order tidak valid.' });
        }
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const created = await createPoMessage(
          req.workspaceUserId!,
          poId,
          {
            type: typeof body.type === 'string' ? body.type : undefined,
            body: typeof body.body === 'string' ? body.body : undefined,
            activityType: typeof body.activityType === 'string' ? body.activityType : undefined,
            dueDate: typeof body.dueDate === 'string' ? body.dueDate : undefined,
            summary: typeof body.summary === 'string' ? body.summary : undefined,
            fileName: typeof body.fileName === 'string' ? body.fileName : undefined,
            url: typeof body.url === 'string' ? body.url : undefined,
            mimeType: typeof body.mimeType === 'string' ? body.mimeType : undefined,
            size: typeof body.size === 'number' ? body.size : undefined,
          },
          getMutationCtx(req)
        );
        res.status(201).json({ message: created });
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menyimpan pesan chatter PO.';
        res.status(msg.includes('tidak ditemukan') ? 404 : 400).json({ error: msg });
      }
    })
  );

  app.patch(
    '/api/purchase-orders/:id/messages/:msgId',
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: 'purchase', action: 'edit_po' },
      { module: 'purchase', action: 'create_po' },
      { module: 'purchase', action: 'confirm_po' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const poId = Number(req.params.id);
        const msgId = Number(req.params.msgId);
        if (!Number.isInteger(poId) || poId <= 0 || !Number.isInteger(msgId) || msgId <= 0) {
          return res.status(400).json({ error: 'ID Purchase Order atau pesan tidak valid.' });
        }
        if (typeof req.body?.done !== 'boolean') {
          return res.status(400).json({ error: 'Nilai done wajib berupa boolean.' });
        }
        const updated = await togglePoActivityDone(
          req.workspaceUserId!,
          poId,
          msgId,
          req.body.done,
          getMutationCtx(req)
        );
        res.json({ message: updated });
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memperbarui aktivitas chatter PO.';
        res.status(msg.includes('tidak ditemukan') ? 404 : 400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/purchase-orders/:id/receive',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'receive' },
      { module: 'purchase', action: 'receive' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const poId = Number(req.params.id);
        const result = await receivePurchaseOrder(
          req.workspaceUserId!,
          poId,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal menerima barang PO.', 'err.receipt.poReceiveFailed');
      }
    })
  );

  // Step 5: Goods Receipt -> Karantina -> QC Incoming -> Sortir -> Validasi Gudang -> Reject & Retur Vendor
  app.post(
    '/api/goods-receipts',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'receive' },
      { module: 'purchase', action: 'receive' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const poId = Number(req.body?.poId);
        if (!Number.isInteger(poId) || poId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.receipt.grPoRequired', undefined, 'Purchase Order tujuan wajib dipilih.'),
            400,
            'Purchase Order tujuan wajib dipilih.'
          );
        }
        const created = await createGoodsReceipt(
          req.workspaceUserId!,
          {
            poId,
            vendorDeliveryNote:
              typeof req.body?.vendorDeliveryNote === 'string'
                ? req.body.vendorDeliveryNote
                : null,
            receivedDate:
              typeof req.body?.receivedDate === 'string' ? req.body.receivedDate : undefined,
            notes: typeof req.body?.notes === 'string' ? req.body.notes : null,
            createQcForm: Boolean(req.body?.createQcForm),
            lines: Array.isArray(req.body?.lines) ? req.body.lines : undefined,
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal mencatat Goods Receipt.', 'err.receipt.grCreateFailed');
      }
    })
  );

  app.post(
    '/api/goods-receipts/:id/create-qc',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'receive' },
      { module: 'inventory', action: 'qc_quarantine_move' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const grId = Number(req.params.id);
        if (!Number.isInteger(grId) || grId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.receipt.grInvalidId', undefined, 'ID Goods Receipt tidak valid.'),
            400,
            'ID Goods Receipt tidak valid.'
          );
        }
        const created = await createQcIncomingFromGoodsReceipt(
          req.workspaceUserId!,
          grId,
          { notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal membuat Form QC Incoming dari GR.', 'err.qc.createFromGrFailed');
      }
    })
  );

  app.post(
    '/api/qc-inspections/:id/decide',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('quality', 'decide'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const qcId = Number(req.params.id);
        if (!Number.isInteger(qcId) || qcId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.qc.invalidId', undefined, 'ID QC Inspection tidak valid.'),
            400,
            'ID QC Inspection tidak valid.'
          );
        }
        const result = await decideQcIncoming(
          req.workspaceUserId!,
          qcId,
          {
            decision: req.body?.decision,
            qtyPassed:
              req.body?.qtyPassed !== undefined ? Number(req.body.qtyPassed) : undefined,
            qtyRejected:
              req.body?.qtyRejected !== undefined ? Number(req.body.qtyRejected) : undefined,
            notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
            conditionalNotes:
              typeof req.body?.conditionalNotes === 'string'
                ? req.body.conditionalNotes
                : undefined,
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal menyimpan keputusan QC Incoming.', 'err.qc.decideFailed');
      }
    })
  );

  app.post(
    '/api/qc-sorting/:id/submit-warehouse',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'qc_quarantine_move' },
      { module: 'inventory', action: 'receive' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const sortId = Number(req.params.id);
        if (!Number.isInteger(sortId) || sortId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.qc.sortInvalidId', undefined, 'ID Sortir QC tidak valid.'),
            400,
            'ID Sortir QC tidak valid.'
          );
        }
        const updated = await submitWarehouseSorting(
          req.workspaceUserId!,
          sortId,
          {
            qtyOk: Number(req.body?.qtyOk),
            qtyNg: Number(req.body?.qtyNg),
            notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
          },
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal menginput hasil sortir Gudang.', 'err.qc.sortSubmitFailed');
      }
    })
  );

  app.post(
    '/api/qc-sorting/:id/confirm-qc',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('quality', 'decide'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const sortId = Number(req.params.id);
        if (!Number.isInteger(sortId) || sortId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.qc.sortInvalidId', undefined, 'ID Sortir QC tidak valid.'),
            400,
            'ID Sortir QC tidak valid.'
          );
        }
        const result = await confirmQcSorting(
          req.workspaceUserId!,
          sortId,
          {
            qtyOk: req.body?.qtyOk !== undefined ? Number(req.body.qtyOk) : undefined,
            qtyNg: req.body?.qtyNg !== undefined ? Number(req.body.qtyNg) : undefined,
            notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal mengonfirmasi hasil sortir QC.', 'err.qc.sortConfirmFailed');
      }
    })
  );

  app.post(
    '/api/qc-inspections/:id/validate-stock',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'qc_quarantine_move' },
      { module: 'inventory', action: 'receive' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const qcId = Number(req.params.id);
        if (!Number.isInteger(qcId) || qcId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.qc.invalidId', undefined, 'ID QC Inspection tidak valid.'),
            400,
            'ID QC Inspection tidak valid.'
          );
        }
        const result = await validateQcIncomingStockMove(
          req.workspaceUserId!,
          qcId,
          {
            reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
            notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal memvalidasi perpindahan stok hasil QC.', 'err.qc.validateStockFailed');
      }
    })
  );

  app.patch(
    '/api/vendor-returns/:id/purchasing-stage',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon', 'trading'] }),
    requireAnyPermission([
      { module: 'purchase', action: 'manage_return' },
      { module: 'purchase', action: 'create_po' },
      { module: 'purchase', action: 'approve_pr' },
      { module: 'purchase', action: 'edit_po' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const returnId = Number(req.params.id);
        if (!Number.isInteger(returnId) || returnId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.return.vendorInvalidId', undefined, 'ID Retur Vendor tidak valid.'),
            400,
            'ID Retur Vendor tidak valid.'
          );
        }
        const updated = await updateVendorReturnPurchasingStage(
          req.workspaceUserId!,
          returnId,
          {
            status: req.body?.status,
            vendorContactNotes:
              typeof req.body?.vendorContactNotes === 'string'
                ? req.body.vendorContactNotes
                : undefined,
            pickupScheduledDate:
              req.body?.pickupScheduledDate !== undefined
                ? req.body.pickupScheduledDate
                  ? String(req.body.pickupScheduledDate)
                  : null
                : undefined,
          },
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal memperbarui status Retur Vendor.', 'err.return.vendorUpdateFailed');
      }
    })
  );

  app.post(
    '/api/vendor-returns/:id/validate-pickup',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'qc_quarantine_move' },
      { module: 'inventory', action: 'receive' },
      { module: 'inventory', action: 'validate_do' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const returnId = Number(req.params.id);
        if (!Number.isInteger(returnId) || returnId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.return.vendorInvalidId', undefined, 'ID Retur Vendor tidak valid.'),
            400,
            'ID Retur Vendor tidak valid.'
          );
        }
        if (!Array.isArray(req.body?.lines) || req.body.lines.length === 0) {
          return sendErrorResponse(
            res,
            appError('err.return.vendorPickupLinesRequired', undefined, 'Minimal 1 baris pickup retur wajib diisi.'),
            400,
            'Minimal 1 baris pickup retur wajib diisi.'
          );
        }
        const updated = await validateVendorReturnPickup(
          req.workspaceUserId!,
          returnId,
          {
            lines: req.body.lines.map((l: Record<string, unknown>) => ({
              lineId: Number(l.lineId),
              qtyPickup: Number(l.qtyPickup),
              notes: typeof l.notes === 'string' ? l.notes : undefined,
            })),
            notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
          },
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal memvalidasi pickup Retur Vendor.', 'err.return.vendorPickupFailed');
      }
    })
  );

  app.post(
    '/api/reject-records',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'inventory', action: 'qc_quarantine_move' },
      { module: 'inventory', action: 'receive' },
      { module: 'manufacturing', action: 'produce' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const productId = Number(req.body?.productId);
        const qtyRejected = Number(req.body?.qtyRejected);
        if (!Number.isInteger(productId) || productId <= 0 || qtyRejected <= 0) {
          return sendErrorResponse(
            res,
            appError('err.return.rejectProductQtyRequired', undefined, 'Produk dan kuantitas reject wajib diisi.'),
            400,
            'Produk dan kuantitas reject wajib diisi.'
          );
        }
        const created = await createRejectRecordManual(
          req.workspaceUserId!,
          {
            rejectSource: req.body?.rejectSource,
            productId,
            lotId: req.body?.lotId ? Number(req.body.lotId) : null,
            moId: req.body?.moId ? Number(req.body.moId) : null,
            qtyRejected,
            reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal mencatat barang ke Gudang Reject.', 'err.return.rejectCreateFailed');
      }
    })
  );

  app.post(
    '/api/client-receipts/:id/receive',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('inventory', 'receive'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const receiptId = Number(req.params.id);
        const result = await receiveClientMaterial(
          req.workspaceUserId!,
          receiptId,
          req.body,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal menerima bahan titipan klien.', 'err.receipt.cmrReceiveFailed');
      }
    })
  );

  app.post(
    '/api/invoices',
    requireAuth,
    requireCompanyContext(),
    (req: AuthRequest, res, next) => {
      const targetState = String(req.body?.state || 'draft');
      const actionKey = targetState === 'posted' ? 'post_invoice' : 'create_draft';
      return requirePermission('invoicing', actionKey, 0, {
        requireCrossCompanyFinanceIfHomeShi: true,
      })(req, res, next);
    },
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const { moveType, partnerId, description, amount, dueDate, state } = req.body || {};
        if (!moveType || !partnerId || !description || amount === undefined) {
          return res
            .status(400)
            .json({ error: 'Tipe dokumen, mitra, deskripsi, dan nominal wajib diisi.' });
        }
        const created = await createManualInvoice(
          req.workspaceUserId!,
          {
            moveType,
            partnerId: Number(partnerId),
            description,
            amount: Number(amount),
            dueDate,
            state,
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal membuat dokumen akuntansi.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/invoices/:id/state',
    requireAuth,
    requireCompanyContext(),
    (req: AuthRequest, res, next) => {
      const nextState = String(req.body?.state || '');
      const actionKey =
        nextState === 'posted'
          ? 'post_invoice'
          : nextState === 'paid'
            ? 'register_payment'
            : 'create_draft';
      return requirePermission('invoicing', actionKey, 0, {
        requireCrossCompanyFinanceIfHomeShi: true,
      })(req, res, next);
    },
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const invoiceId = Number(req.params.id);
        const { state } = req.body || {};
        if (!state) return res.status(400).json({ error: 'Status invoice wajib diisi.' });
        const result = await updateInvoiceState(
          req.workspaceUserId!,
          invoiceId,
          state,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memperbarui invoice.';
        res.status(400).json({ error: msg });
      }
    })
  );

  // ============================================================================
  // STEP 6: FG READY, DELIVERY INSTRUCTION, INTERNAL DO, CUSTOMER DO & INVOICING
  // ============================================================================

  app.get(
    '/api/deliveries/fg-ready',
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: 'sales', action: 'view' },
      { module: 'inventory', action: 'view' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const result = await listFgReadyToShip(req.workspaceUserId!, getMutationCtx(req));
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memuat FG siap kirim.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/delivery-instructions',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('sales', 'create_di'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const salesOrderId = Number(req.body?.salesOrderId);
        if (!Number.isInteger(salesOrderId) || salesOrderId <= 0) {
          return res.status(400).json({ error: 'Sales Order SHI wajib dipilih.' });
        }
        const result = await createDeliveryInstruction(
          req.workspaceUserId!,
          {
            salesOrderId,
            tradingSalesOrderId: req.body?.tradingSalesOrderId
              ? Number(req.body.tradingSalesOrderId)
              : null,
            shippingAddress: req.body?.shippingAddress,
            recipientName: req.body?.recipientName,
            recipientPhone: req.body?.recipientPhone,
            requestedShipDate: req.body?.requestedShipDate,
            instructionNotes: req.body?.instructionNotes,
            autoSend: Boolean(req.body?.autoSend),
            autoCreateInternalDo: Boolean(req.body?.autoCreateInternalDo),
            lines: Array.isArray(req.body?.lines) ? req.body.lines : undefined,
          },
          getMutationCtx(req)
        );
        res.status(201).json(result);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal membuat Delivery Instruction.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/delivery-instructions/:id/send',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('sales', 'create_di'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const diId = Number(req.params.id);
        const result = await sendDeliveryInstruction(
          req.workspaceUserId!,
          diId,
          { autoCreateInternalDo: Boolean(req.body?.autoCreateInternalDo) },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal mengirim Delivery Instruction.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/internal-dos',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('inventory', 'validate_do'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const result = await createInternalWarehouseDo(
          req.workspaceUserId!,
          {
            deliveryInstructionId: req.body?.deliveryInstructionId
              ? Number(req.body.deliveryInstructionId)
              : null,
            salesOrderId: req.body?.salesOrderId ? Number(req.body.salesOrderId) : null,
            scheduledDate: req.body?.scheduledDate,
            notes: req.body?.notes,
          },
          getMutationCtx(req)
        );
        res.status(201).json(result);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal membuat Internal Warehouse DO.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/internal-dos/:id/pick',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('inventory', 'validate_do'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const doId = Number(req.params.id);
        const result = await pickInternalWarehouseDo(
          req.workspaceUserId!,
          doId,
          {
            autoFefo: Boolean(req.body?.autoFefo),
            lines: Array.isArray(req.body?.lines) ? req.body.lines : undefined,
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal melakukan picking FG pada Internal DO.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/internal-dos/:id/validate',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('inventory', 'validate_do'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const doId = Number(req.params.id);
        const result = await validateInternalWarehouseDo(
          req.workspaceUserId!,
          doId,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal memvalidasi Internal Warehouse DO.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/customer-dos',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['trading'] }),
    requirePermission('sales', 'create_do'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const internalWarehouseDoId = Number(req.body?.internalWarehouseDoId);
        if (!Number.isInteger(internalWarehouseDoId) || internalWarehouseDoId <= 0) {
          return res.status(400).json({ error: 'Internal Warehouse DO PT SHI wajib dipilih.' });
        }
        const result = await createCustomerDeliveryOrder(
          req.workspaceUserId!,
          {
            internalWarehouseDoId,
            tradingSalesOrderId: req.body?.tradingSalesOrderId
              ? Number(req.body.tradingSalesOrderId)
              : null,
            shippingAddress: req.body?.shippingAddress,
            carrierName: req.body?.carrierName,
            driverName: req.body?.driverName,
            vehiclePlate: req.body?.vehiclePlate,
            trackingNumber: req.body?.trackingNumber,
            notes: req.body?.notes,
          },
          getMutationCtx(req)
        );
        res.status(201).json(result);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal menerbitkan Surat Jalan Customer.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/customer-dos/:id/tracking',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['trading'] }),
    requirePermission('sales', 'validate_do'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const custDoId = Number(req.params.id);
        const result = await updateCustomerDoTracking(
          req.workspaceUserId!,
          custDoId,
          {
            carrierName: req.body?.carrierName,
            driverName: req.body?.driverName,
            vehiclePlate: req.body?.vehiclePlate,
            trackingNumber: req.body?.trackingNumber,
            trackingStatus: req.body?.trackingStatus,
            notes: req.body?.notes,
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal memperbarui tracking Customer DO.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/invoices/trading-sales',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['trading'] }),
    requireAnyPermission([
      {
        module: 'invoicing',
        action: 'create_draft',
        requireCrossCompanyFinanceIfHomeShi: true,
      },
      { module: 'sales', action: 'create_draft_invoice' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const result = await createTradingSalesInvoiceDraft(
          req.workspaceUserId!,
          {
            customerDoId: req.body?.customerDoId ? Number(req.body.customerDoId) : null,
            internalWarehouseDoId: req.body?.internalWarehouseDoId
              ? Number(req.body.internalWarehouseDoId)
              : null,
            salesOrderId: req.body?.salesOrderId ? Number(req.body.salesOrderId) : null,
            dueDate: req.body?.dueDate,
            paymentTerm: req.body?.paymentTerm,
            notes: req.body?.notes,
          },
          getMutationCtx(req)
        );
        res.status(201).json(result);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal membuat Draft Sales Invoice Trading.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/invoices/shi-service',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'invoicing', action: 'create_draft' },
      { module: 'sales', action: 'create_draft_invoice' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const result = await createShiServiceInvoiceDraft(
          req.workspaceUserId!,
          {
            internalWarehouseDoId: req.body?.internalWarehouseDoId
              ? Number(req.body.internalWarehouseDoId)
              : null,
            salesOrderId: req.body?.salesOrderId ? Number(req.body.salesOrderId) : null,
            dueDate: req.body?.dueDate,
            paymentTerm: req.body?.paymentTerm,
            notes: req.body?.notes,
          },
          getMutationCtx(req)
        );
        res.status(201).json(result);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal membuat Draft Service Invoice SHI.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/invoices/:id/post',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'post_invoice', 0, {
      requireCrossCompanyFinanceIfHomeShi: true,
    }),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const invoiceId = Number(req.params.id);
        const result = await postStep6Invoice(
          req.workspaceUserId!,
          invoiceId,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memposting invoice.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/invoices/:id/pay',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'register_payment', 0, {
      requireCrossCompanyFinanceIfHomeShi: true,
    }),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const invoiceId = Number(req.params.id);
        const result = await payStep6Invoice(
          req.workspaceUserId!,
          invoiceId,
          {
            amount: req.body?.amount !== undefined && req.body?.amount !== null && req.body?.amount !== ''
              ? Number(req.body.amount)
              : undefined,
            paymentDate: req.body?.paymentDate,
            paymentMethod: req.body?.paymentMethod,
            journalId: req.body?.journalId ? Number(req.body.journalId) : undefined,
            reference: req.body?.reference,
            notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal mencatat pembayaran invoice.';
        res.status(400).json({ error: msg });
      }
    })
  );

  // Chart of Accounts (Bagan Akun) routes
  app.post(
    '/api/accounts',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'manage_coa', 0, {
      requireCrossCompanyFinanceIfHomeShi: true,
    }),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const { code, name, accountType, allowReconcile } = req.body || {};
        if (!code || !name || !accountType) {
          return res.status(400).json({ error: 'Kode, Nama Akun, dan Jenis wajib diisi.' });
        }
        const created = await createChartAccount(
          req.workspaceUserId!,
          {
            code: String(code),
            name: String(name),
            accountType: String(accountType),
            allowReconcile: Boolean(allowReconcile),
          },
          req.activeCompanyId,
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal membuat akun baru.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/accounts/import',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'manage_coa', 0, {
      requireCrossCompanyFinanceIfHomeShi: true,
    }),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const rows = req.body?.rows;
        if (!Array.isArray(rows) || rows.length === 0) {
          return res.status(400).json({ error: 'Daftar akun impor wajib diisi.' });
        }
        const result = await importChartAccounts(
          req.workspaceUserId!,
          rows,
          req.activeCompanyId,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal mengimpor bagan akun.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.patch(
    '/api/accounts/:id',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'manage_coa', 0, {
      requireCrossCompanyFinanceIfHomeShi: true,
    }),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const accountId = Number(req.params.id);
        if (!Number.isInteger(accountId) || accountId <= 0) {
          return res.status(400).json({ error: 'ID akun tidak valid.' });
        }
        const updated = await updateChartAccount(
          req.workspaceUserId!,
          accountId,
          req.body || {},
          req.activeCompanyId,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memperbarui akun.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.delete(
    '/api/accounts/:id',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'manage_coa', 0, {
      requireCrossCompanyFinanceIfHomeShi: true,
    }),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const accountId = Number(req.params.id);
        if (!Number.isInteger(accountId) || accountId <= 0) {
          return res.status(400).json({ error: 'ID akun tidak valid.' });
        }
        const deleted = await deleteChartAccount(
          req.workspaceUserId!,
          accountId,
          req.activeCompanyId,
          getMutationCtx(req)
        );
        res.json(deleted);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menghapus akun.';
        res.status(400).json({ error: msg });
      }
    })
  );

  // ============================================================================
  // STEP 7: MULTI-COMPANY ACCOUNTING CONFIG, JOURNALS, BACKFILL & REPORTS
  // ============================================================================

  app.get(
    '/api/accounting/config',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'view'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const snapshot = await getCompanyAccountingSnapshot(
          req.workspaceUserId!,
          getMutationCtx(req)
        );
        res.json(snapshot);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memuat konfigurasi akuntansi.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.put(
    '/api/accounting/config',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'manage_coa', 0, {
      requireCrossCompanyFinanceIfHomeShi: true,
    }),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const updated = await updateCompanyAccountingConfig(
          req.workspaceUserId!,
          req.body || {},
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memperbarui konfigurasi akuntansi.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/accounting/bank-accounts',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'manage_coa', 0, {
      requireCrossCompanyFinanceIfHomeShi: true,
    }),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const created = await createBankAccount(
          req.workspaceUserId!,
          req.body || {},
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menambahkan rekening bank.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.patch(
    '/api/accounting/bank-accounts/:id',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'manage_coa', 0, {
      requireCrossCompanyFinanceIfHomeShi: true,
    }),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const bankId = Number(req.params.id);
        if (!Number.isInteger(bankId) || bankId <= 0) {
          return res.status(400).json({ error: 'ID rekening bank tidak valid.' });
        }
        const updated = await updateBankAccount(
          req.workspaceUserId!,
          bankId,
          req.body || {},
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memperbarui rekening bank.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.patch(
    '/api/accounting/taxes/:id',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'manage_coa', 0, {
      requireCrossCompanyFinanceIfHomeShi: true,
    }),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const taxId = Number(req.params.id);
        if (!Number.isInteger(taxId) || taxId <= 0) {
          return res.status(400).json({ error: 'ID konfigurasi pajak tidak valid.' });
        }
        const updated = await updateTaxConfiguration(
          req.workspaceUserId!,
          taxId,
          req.body || {},
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memperbarui konfigurasi pajak.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.patch(
    '/api/accounting/fiscal-periods/:id',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'close_period', 0, {
      requireCrossCompanyFinanceIfHomeShi: true,
    }),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const periodId = Number(req.params.id);
        if (!Number.isInteger(periodId) || periodId <= 0) {
          return res.status(400).json({ error: 'ID periode fiskal tidak valid.' });
        }
        const status = req.body?.status as 'open' | 'locked' | 'closed';
        const updated = await updateFiscalPeriodStatus(
          req.workspaceUserId!,
          periodId,
          status,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memperbarui periode fiskal.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.get(
    '/api/accounting/journal-entries',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'view'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const state = typeof req.query.state === 'string' ? req.query.state : undefined;
        const journalId = req.query.journalId ? Number(req.query.journalId) : undefined;
        const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined;
        const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined;
        const limit = req.query.limit ? Number(req.query.limit) : undefined;
        const result = await listJournalEntriesWithItems(getMutationCtx(req), {
          state,
          journalId: journalId && Number.isInteger(journalId) ? journalId : undefined,
          dateFrom,
          dateTo,
          limit: limit && Number.isInteger(limit) ? limit : undefined,
        });
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memuat entri jurnal.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/accounting/journal-entries',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'create_draft', 0, {
      requireCrossCompanyFinanceIfHomeShi: true,
    }),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const lines = Array.isArray(req.body?.lines) ? req.body.lines : [];
        if (lines.length < 2) {
          return res.status(400).json({ error: 'Jurnal manual minimal memiliki 2 baris (Debit & Credit).' });
        }
        const created = await createManualJournalEntry(
          req.workspaceUserId!,
          {
            journalId: req.body?.journalId ? Number(req.body.journalId) : undefined,
            entryDate: typeof req.body?.entryDate === 'string' ? req.body.entryDate : undefined,
            ref: typeof req.body?.ref === 'string' ? req.body.ref : undefined,
            notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
            autoPost: req.body?.autoPost !== false,
            lines: lines.map((l: Record<string, unknown>) => ({
              accountId: Number(l.accountId),
              partnerId: l.partnerId ? Number(l.partnerId) : null,
              label: typeof l.label === 'string' ? l.label : 'Baris Jurnal',
              debit: Number(l.debit || 0),
              credit: Number(l.credit || 0),
            })),
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal membuat jurnal manual.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/accounting/journal-entries/:id/post',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'post_invoice', 0, {
      requireCrossCompanyFinanceIfHomeShi: true,
    }),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const entryId = Number(req.params.id);
        if (!Number.isInteger(entryId) || entryId <= 0) {
          return res.status(400).json({ error: 'ID jurnal tidak valid.' });
        }
        const result = await postJournalEntry(
          req.workspaceUserId!,
          entryId,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memposting jurnal.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/accounting/journal-entries/:id/reverse',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'post_invoice', 0, {
      requireCrossCompanyFinanceIfHomeShi: true,
    }),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const entryId = Number(req.params.id);
        if (!Number.isInteger(entryId) || entryId <= 0) {
          return res.status(400).json({ error: 'ID jurnal tidak valid.' });
        }
        const result = await reverseJournalEntry(
          req.workspaceUserId!,
          entryId,
          {
            entryDate: typeof req.body?.entryDate === 'string' ? req.body.entryDate : undefined,
            reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal membalik jurnal.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/accounting/backfill-journals',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'post_invoice', 0, {
      requireCrossCompanyFinanceIfHomeShi: true,
    }),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const result = await backfillMissingJournalsForCompany(
          req.workspaceUserId!,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal melengkapi jurnal historis.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.get(
    '/api/accounting/reports',
    requireAuth,
    requireCompanyContext(),
    requirePermission('invoicing', 'view'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const reportType = String(req.query.type || 'trial_balance') as AccountingReportType;
        const allowed: AccountingReportType[] = [
          'trial_balance',
          'profit_loss',
          'balance_sheet',
          'ar_aging',
          'ap_aging',
          'general_ledger',
          'cash_flow',
        ];
        if (!allowed.includes(reportType)) {
          return res.status(400).json({ error: `Tipe laporan "${reportType}" tidak dikenal.` });
        }
        const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined;
        const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined;
        const accountId = req.query.accountId ? Number(req.query.accountId) : null;
        const report = await generateAccountingReport(
          req.workspaceUserId!,
          reportType,
          {
            dateFrom,
            dateTo,
            accountId: accountId && Number.isInteger(accountId) ? accountId : null,
          },
          getMutationCtx(req)
        );
        res.json(report);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menghitung laporan akuntansi.';
        res.status(400).json({ error: msg });
      }
    })
  );

  // =========================================================================
  // STEP 8: EXECUTIVE DASHBOARD, OPERATIONAL/INTERCOMPANY REPORTS & INTEGRITY
  // =========================================================================

  const getStep8Ctx = (req: AuthRequest) => {
    const base = getMutationCtx(req);
    return {
      ...base,
      companyId: req.activeCompanyId!,
      isAdmin: req.dbUser?.role === 'admin' || req.activeCompany?.role === 'admin',
      allowedModules: req.activeCompany?.allowedModules || req.dbUser?.allowedModules || [],
      allowedCompanyIds: req.allowedCompanyIds || [],
    };
  };

  app.get(
    '/api/dashboard/summary',
    requireAuth,
    requireCompanyContext(),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined;
        const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined;
        const summary = await getDashboardSummary(
          req.workspaceUserId!,
          { dateFrom, dateTo },
          getStep8Ctx(req)
        );
        res.json(summary);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memuat ringkasan dashboard.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.get(
    '/api/reports/operational',
    requireAuth,
    requireCompanyContext(),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const reportType = String(req.query.type || 'sales_summary') as OperationalReportType;
        const requiredModulesByType: Record<OperationalReportType, string[]> = {
          sales_summary: ['sales', 'invoicing'],
          purchase_summary: ['purchase', 'invoicing'],
          manufacturing_summary: ['manufacturing', 'shopfloor'],
          inventory_valuation: ['inventory', 'invoicing'],
          qc_summary: ['quality', 'inventory'],
          delivery_summary: ['inventory', 'sales'],
        };
        const reqMods = requiredModulesByType[reportType];
        if (!reqMods) {
          return res.status(400).json({ error: `Tipe laporan operasional "${reportType}" tidak dikenal.` });
        }
        const ctx = getStep8Ctx(req);
        if (!ctx.isAdmin && !reqMods.some((m) => ctx.allowedModules.includes(m))) {
          return res.status(403).json({
            code: 'COMPANY_MODULE_FORBIDDEN',
            error: `Anda tidak memiliki hak akses untuk laporan ${reportType} di ${req.activeCompany?.shortName}.`,
          });
        }
        const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined;
        const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined;
        const report = await getOperationalReport(
          req.workspaceUserId!,
          reportType,
          { dateFrom, dateTo },
          ctx
        );
        res.json(report);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memuat laporan operasional.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.get(
    '/api/reports/intercompany',
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: 'invoicing', action: 'view' },
      { module: 'sales', action: 'view' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined;
        const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined;
        const report = await getIntercompanyReport(
          req.workspaceUserId!,
          { dateFrom, dateTo },
          getStep8Ctx(req)
        );
        res.json(report);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memuat laporan intercompany.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.get(
    '/api/admin/integrity-check',
    requireAuth,
    requireCompanyContext(),
    requireAdmin,
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const result = await runDataIntegrityCheck(req.workspaceUserId!, getStep8Ctx(req));
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal memeriksa integritas data.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/admin/integrity-check/repair',
    requireAuth,
    requireCompanyContext(),
    requireAdmin,
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const result = await repairDataIntegrity(req.workspaceUserId!, getStep8Ctx(req));
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menjalankan sinkronisasi integritas data.';
        res.status(400).json({ error: msg });
      }
    })
  );

  // Admin: Registered Company Users Approval & Job-Desk Module Access Management
  app.get('/api/admin/users', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const list = await listCompanyUsers(req.workspaceUserId!);
      res.json(list);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memuat daftar akun pengguna.';
      res.status(500).json({ error: msg });
    }
  });

  app.patch(
    '/api/admin/users/:id/access',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res) => {
      try {
        const targetId = Number(req.params.id);
        if (!Number.isInteger(targetId) || targetId <= 0) {
          return res.status(400).json({ error: 'ID pengguna tidak valid.' });
        }
        const { approvalStatus, role, department, allowedModules } = req.body || {};
        const updated = await updateUserAccess(req.dbUser!, targetId, {
          approvalStatus: String(approvalStatus || 'pending'),
          role: String(role || 'staff'),
          department: String(department || ''),
          allowedModules: Array.isArray(allowedModules) ? allowedModules : [],
        });
        res.json(updated);
      } catch (error: unknown) {
        if (error instanceof AuthFlowError) {
          return res.status(error.status).json({ code: error.code, error: error.message });
        }
        const msg = error instanceof Error ? error.message : 'Gagal memperbarui hak akses.';
        res.status(400).json({ error: msg });
      }
    }
  );

  app.delete('/api/admin/users/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const targetId = Number(req.params.id);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: 'ID pengguna tidak valid.' });
      }
      const deleted = await deleteCompanyUser(req.dbUser!, targetId);
      res.json(deleted);
    } catch (error: unknown) {
      if (error instanceof AuthFlowError) {
        return res.status(error.status).json({ code: error.code, error: error.message });
      }
      const msg = error instanceof Error ? error.message : 'Gagal menghapus akun pengguna.';
      res.status(400).json({ error: msg });
    }
  });

  // Settings, User Account & External Integrations routes
  app.put(
    '/api/settings',
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: 'settings', action: 'edit' },
      { module: 'sales', action: 'edit' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const user = req.dbUser!;
        const activeMods = req.activeCompany?.allowedModules || user.allowedModules || [];
        const hasFullSettingsAccess =
          user.role === 'admin' ||
          req.activeCompany?.role === 'admin' ||
          activeMods.includes('settings');
        const body = req.body || {};
        const safePayload = hasFullSettingsAccess
          ? body
          : {
              defaultDpPercent: body.defaultDpPercent,
              defaultLeadDays: body.defaultLeadDays,
              autoTriggerMto: body.autoTriggerMto,
            };
        const updated = await updateUserAndSettings(
          req.workspaceUserId!,
          safePayload,
          req.activeCompanyId
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menyimpan pengaturan.';
        res.status(400).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/settings/members',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res) => {
      try {
        if (!req.body?.fullName || !req.body?.email || !req.body?.role) {
          return res.status(400).json({ error: 'Nama, email, dan role wajib diisi.' });
        }
        const member = await createWorkspaceMember(
          req.workspaceUserId!,
          req.body,
          req.activeCompanyId
        );
        res.status(201).json(member);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menambah pengguna.';
        res.status(400).json({ error: msg });
      }
    }
  );

  app.post(
    '/api/settings/members/:id/toggle',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res) => {
      try {
        const updated = await toggleWorkspaceMember(
          req.workspaceUserId!,
          Number(req.params.id),
          req.activeCompanyId
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal mengubah status pengguna.';
        res.status(400).json({ error: msg });
      }
    }
  );

  app.delete(
    '/api/settings/members/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res) => {
      try {
        const deleted = await deleteWorkspaceMember(
          req.workspaceUserId!,
          Number(req.params.id),
          req.activeCompanyId
        );
        res.json(deleted);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menghapus pengguna.';
        res.status(400).json({ error: msg });
      }
    }
  );

  app.post(
    '/api/settings/integrations',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res) => {
      try {
        if (!req.body?.name || !req.body?.baseUrl) {
          return res.status(400).json({ error: 'Nama integrasi dan Endpoint URL wajib diisi.' });
        }
        const created = await createExternalIntegration(
          req.workspaceUserId!,
          req.body,
          req.activeCompanyId
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menambah API eksternal.';
        res.status(400).json({ error: msg });
      }
    }
  );

  app.post(
    '/api/settings/integrations/:id/toggle',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res) => {
      try {
        const updated = await toggleExternalIntegration(
          req.workspaceUserId!,
          Number(req.params.id),
          req.activeCompanyId
        );
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal mengubah status API.';
        res.status(400).json({ error: msg });
      }
    }
  );

  app.post(
    '/api/settings/integrations/:id/test',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res) => {
      try {
        const result = await testExternalIntegration(
          req.workspaceUserId!,
          Number(req.params.id),
          req.activeCompanyId
        );
        res.json(result);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menguji koneksi API.';
        res.status(400).json({ error: msg });
      }
    }
  );

  app.delete(
    '/api/settings/integrations/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res) => {
      try {
        const deleted = await deleteExternalIntegration(
          req.workspaceUserId!,
          Number(req.params.id),
          req.activeCompanyId
        );
        res.json(deleted);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menghapus API eksternal.';
        res.status(400).json({ error: msg });
      }
    }
  );

  // Odoo Quality Control (QC / QA CPOBAB) endpoints (SHI manufacturer_maklon ONLY)
  app.post(
    '/api/quality/control-points',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'quality', action: 'manage_config' },
      { module: 'quality', action: 'decide' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        if (!req.body?.title || !String(req.body.title).trim()) {
          return sendErrorResponse(
            res,
            appError('err.qc.qcpTitleRequired', undefined, 'Judul Titik Kontrol Kualitas wajib diisi.'),
            400,
            'Judul Titik Kontrol Kualitas wajib diisi.'
          );
        }
        const created = await createQualityControlPoint(
          req.workspaceUserId!,
          req.body,
          req.activeCompanyId
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal menyimpan Titik Kontrol Kualitas.', 'err.qc.qcpCreateFailed');
      }
    })
  );

  app.patch(
    '/api/quality/control-points/:id',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'quality', action: 'manage_config' },
      { module: 'quality', action: 'decide' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const qcpId = Number(req.params.id);
        if (!Number.isInteger(qcpId) || qcpId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.qc.qcpInvalidId', undefined, 'ID Titik Kontrol tidak valid.'),
            400,
            'ID Titik Kontrol tidak valid.'
          );
        }
        const updated = await updateQualityControlPoint(
          req.workspaceUserId!,
          qcpId,
          req.body || {},
          req.activeCompanyId
        );
        res.json(updated);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal memperbarui Titik Kontrol Kualitas.', 'err.qc.qcpUpdateFailed');
      }
    })
  );

  app.delete(
    '/api/quality/control-points/:id',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'quality', action: 'manage_config' },
      { module: 'quality', action: 'decide' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const qcpId = Number(req.params.id);
        if (!Number.isInteger(qcpId) || qcpId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.qc.qcpInvalidId', undefined, 'ID Titik Kontrol tidak valid.'),
            400,
            'ID Titik Kontrol tidak valid.'
          );
        }
        const result = await deleteQualityControlPoint(
          req.workspaceUserId!,
          qcpId,
          req.activeCompanyId
        );
        res.json(result);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal menghapus Titik Kontrol Kualitas.', 'err.qc.qcpDeleteFailed');
      }
    })
  );

  app.post(
    '/api/quality/checks',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'quality', action: 'inspect_incoming' },
      { module: 'quality', action: 'inspect_ipc' },
      { module: 'quality', action: 'decide' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        if (!req.body?.title || !req.body?.productId) {
          return sendErrorResponse(
            res,
            appError('err.qc.checkTitleProductRequired', undefined, 'Judul pemeriksaan dan produk wajib diisi.'),
            400,
            'Judul pemeriksaan dan produk wajib diisi.'
          );
        }
        const created = await createQualityCheck(
          req.workspaceUserId!,
          {
            ...req.body,
            responsible: req.body.responsible || req.dbUser?.displayName || req.dbUser?.email,
          },
          req.activeCompanyId
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal membuat Pemeriksaan Kualitas.', 'err.qc.checkCreateFailed');
      }
    })
  );

  app.post(
    '/api/quality/checks/sync',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requireAnyPermission([
      { module: 'quality', action: 'inspect_incoming' },
      { module: 'quality', action: 'inspect_ipc' },
      { module: 'quality', action: 'decide' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const ws = await getErpWorkspace(req.workspaceUserId!, false, req.activeCompany);
        const result = await syncQualityChecksFromOperations(
          req.workspaceUserId!,
          {
            products: ws.products,
            stockLots: ws.stockLots,
            manufacturingOrders: ws.manufacturingOrders,
            purchaseOrders: ws.purchaseOrders,
            salesOrders: ws.salesOrders,
            clientMaterialReceipts: ws.clientMaterialReceipts,
          },
          req.dbUser?.displayName || req.dbUser?.email,
          req.activeCompanyId
        );
        res.json(result);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal menyinkronkan Pemeriksaan Kualitas.', 'err.qc.checkSyncFailed');
      }
    })
  );

  app.post(
    '/api/quality/checks/:id/evaluate',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('quality', 'decide'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const checkId = Number(req.params.id);
        const { outcome, measureValue, notes } = req.body || {};
        if (!['passed', 'failed', 'todo'].includes(outcome)) {
          return sendErrorResponse(
            res,
            appError('err.qc.checkInvalidOutcome', undefined, 'Hasil evaluasi QC tidak valid.'),
            400,
            'Hasil evaluasi QC tidak valid.'
          );
        }
        const updated = await evaluateQualityCheck(
          req.workspaceUserId!,
          checkId,
          {
            outcome,
            measureValue:
              measureValue !== undefined && measureValue !== null && measureValue !== ''
                ? Number(measureValue)
                : undefined,
            notes,
            actorName: req.dbUser?.displayName || req.dbUser?.email,
            actorUserId: req.dbUser?.id ?? null,
          },
          req.activeCompanyId
        );
        res.json(updated);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal mengevaluasi Pemeriksaan Kualitas.', 'err.qc.checkEvaluateFailed');
      }
    })
  );

  app.post(
    '/api/quality/alerts',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('quality', 'manage_alerts'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        if (!req.body?.title || !req.body?.productId) {
          return sendErrorResponse(
            res,
            appError('err.qc.alertTitleProductRequired', undefined, 'Judul peringatan dan produk wajib diisi.'),
            400,
            'Judul peringatan dan produk wajib diisi.'
          );
        }
        const created = await createQualityAlert(
          req.workspaceUserId!,
          {
            ...req.body,
            responsible: req.body.responsible || req.dbUser?.displayName || req.dbUser?.email,
          },
          req.activeCompanyId
        );
        res.status(201).json(created);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal membuat Peringatan Kualitas.', 'err.qc.alertCreateFailed');
      }
    })
  );

  app.patch(
    '/api/quality/alerts/:id',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('quality', 'manage_alerts'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const alertId = Number(req.params.id);
        if (!Number.isInteger(alertId) || alertId <= 0) {
          return sendErrorResponse(
            res,
            appError('err.qc.alertInvalidId', undefined, 'ID Peringatan Kualitas tidak valid.'),
            400,
            'ID Peringatan Kualitas tidak valid.'
          );
        }
        const updated = await updateQualityAlert(
          req.workspaceUserId!,
          alertId,
          req.body || {},
          req.activeCompanyId
        );
        res.json(updated);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal memperbarui Peringatan Kualitas.', 'err.qc.alertUpdateFailed');
      }
    })
  );

  app.put(
    '/api/quality/config',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('quality', 'manage_config'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const updated = await updateQualityConfig(
          req.workspaceUserId!,
          req.body || {},
          req.activeCompanyId
        );
        res.json(updated);
      } catch (error: unknown) {
        sendErrorResponse(res, error, 400, 'Gagal menyimpan konfigurasi Kualitas.', 'err.qc.configSaveFailed');
      }
    })
  );

  // Phase 2: Per-User Personal Preferences Routes (strictly user-scoped)
  app.get('/api/preferences', requireAuth, requireApproved, async (req: AuthRequest, res) => {
    try {
      const prefs = await getUserPreferences(req.dbUser!.id);
      return res.json(prefs);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memuat preferensi personal.';
      return res.status(500).json({ error: msg });
    }
  });

  app.put('/api/preferences', requireAuth, requireApproved, async (req: AuthRequest, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const updated = await upsertUserPreferences(req.dbUser!.id, body, {
        user: req.dbUser!,
        companies: req.allowedCompanies ?? [],
        activeCompany: req.activeCompany ?? null,
      });
      return res.json(updated);
    } catch (error: unknown) {
      if (error instanceof PreferenceValidationError) {
        return res.status(error.status).json({ code: error.code, error: error.message });
      }
      const msg = error instanceof Error ? error.message : 'Gagal menyimpan preferensi personal.';
      return res.status(400).json({ error: msg });
    }
  });

  // Backward-compatible no-op endpoint for legacy clients sending sidebar toggle payloads
  app.patch(
    '/api/preferences/sidebar',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const prefs = await getUserPreferences(req.dbUser!.id);
        return res.json(prefs);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'Gagal memuat preferensi personal.';
        return res.status(500).json({ error: msg });
      }
    }
  );

  app.post(
    '/api/preferences/reset',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const reset = await resetUserPreferences(req.dbUser!.id);
        return res.json(reset);
      } catch (error: unknown) {
        if (error instanceof PreferenceValidationError) {
          return res.status(error.status).json({ code: error.code, error: error.message });
        }
        const msg = error instanceof Error ? error.message : 'Gagal mereset preferensi personal.';
        return res.status(500).json({ error: msg });
      }
    }
  );

  app.get(
    '/api/documents/:type/:id/pdf',
    requireAuth,
    requireCompanyContext(),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const rawType = String(req.params.type || '').trim();
        if (
          !VALID_PRINTABLE_DOCUMENT_TYPES.includes(rawType as PrintableDocumentType)
        ) {
          return res.status(400).json({
            code: 'UNSUPPORTED_DOCUMENT_TYPE',
            error: `Jenis dokumen "${rawType}" tidak didukung untuk cetak PDF.`,
          });
        }
        const docId = Number(req.params.id);
        if (!Number.isInteger(docId) || docId <= 0) {
          return res.status(400).json({
            code: 'INVALID_DOCUMENT_ID',
            error: 'ID dokumen tidak valid.',
          });
        }

        const rawLang = typeof req.query.lang === 'string' ? req.query.lang.trim().toLowerCase() : '';
        const requestedDocLang = rawLang === 'en' || rawLang === 'id' ? rawLang : undefined;
        const prefs = await getUserPreferences(req.dbUser!.id);
        const result = await generateDocumentPdf(
          rawType as PrintableDocumentType,
          docId,
          {
            workspaceUserId: req.workspaceUserId!,
            actorUserId: req.dbUser!.id,
            activeCompany: req.activeCompany!,
            allowedCompanies: req.allowedCompanies ?? [req.activeCompany!],
            allowedCompanyIds: req.allowedCompanyIds ?? [req.activeCompany!.id],
            userRole: req.dbUser!.role,
            preferences: {
              language: prefs.language,
              numberFormat: prefs.numberFormat,
              dateFormat: prefs.dateFormat,
            },
          },
          requestedDocLang
        );

        const isDownload = req.query.download === '1' || req.query.download === 'true';
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `${isDownload ? 'attachment' : 'inline'}; filename="${result.filename}"`
        );
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Document-Owner-Company', result.ownerCompanyCode);
        res.setHeader('X-Document-Language', result.docLang);
        return res.status(200).send(result.buffer);
      } catch (error: unknown) {
        if (error instanceof DocumentPdfError) {
          return res.status(error.status).json({
            code: error.code,
            error: error.message,
          });
        }
        const msg = error instanceof Error ? error.message : 'Gagal membuat PDF dokumen.';
        return res.status(500).json({ error: msg });
      }
    })
  );

  // Document Print Template Settings (Per Company, Per Document Type)
  app.get(
    '/api/document-print-templates',
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: 'settings', action: 'view' },
      { module: 'settings', action: 'edit' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const companyId = req.activeCompanyId!;
        const rawDocType =
          typeof req.query.documentType === 'string'
            ? req.query.documentType.trim()
            : '';

        if (rawDocType) {
          const docType = assertValidTemplateDocumentType(rawDocType);
          const templates = await listCompanyDocumentPrintTemplates(companyId);
          const template =
            templates.find((item) => item.documentType === docType) ??
            (await getCompanyDocumentPrintTemplate(companyId, docType));
          return res.json({
            companyId,
            documentType: docType,
            template,
            templates,
          });
        }

        const templates = await listCompanyDocumentPrintTemplates(companyId);
        return res.json({
          companyId,
          templates,
        });
      } catch (error: unknown) {
        if (error instanceof DocumentPrintTemplateError) {
          return res.status(error.status).json({
            code: error.code,
            error: error.message,
          });
        }
        const msg =
          error instanceof Error
            ? error.message
            : 'Gagal memuat template cetak dokumen.';
        return res.status(500).json({ error: msg });
      }
    })
  );

  app.put(
    '/api/document-print-templates/:documentType',
    requireAuth,
    requireCompanyContext(),
    requirePermission('settings', 'edit'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const docType = assertValidTemplateDocumentType(
          String(req.params.documentType || '').trim()
        );
        const template = await upsertCompanyDocumentPrintTemplate(
          req.activeCompanyId!,
          req.dbUser!.id,
          docType,
          (req.body || {}) as Record<string, unknown>
        );
        return res.json({ ok: true, template });
      } catch (error: unknown) {
        if (error instanceof DocumentPrintTemplateError) {
          return res.status(error.status).json({
            code: error.code,
            error: error.message,
          });
        }
        const msg =
          error instanceof Error
            ? error.message
            : 'Gagal menyimpan template cetak dokumen.';
        return res.status(500).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/document-print-templates/:documentType/reset',
    requireAuth,
    requireCompanyContext(),
    requirePermission('settings', 'edit'),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const docType = assertValidTemplateDocumentType(
          String(req.params.documentType || '').trim()
        );
        const template = await resetCompanyDocumentPrintTemplate(
          req.activeCompanyId!,
          req.dbUser!.id,
          docType
        );
        return res.json({ ok: true, template });
      } catch (error: unknown) {
        if (error instanceof DocumentPrintTemplateError) {
          return res.status(error.status).json({
            code: error.code,
            error: error.message,
          });
        }
        const msg =
          error instanceof Error
            ? error.message
            : 'Gagal mereset template cetak dokumen.';
        return res.status(500).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/document-print-templates/:documentType/test-pdf',
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: 'settings', action: 'view' },
      { module: 'settings', action: 'edit' },
    ]),
    withCompanyContext(async (req: AuthRequest, res) => {
      try {
        const docType = assertValidTemplateDocumentType(
          String(req.params.documentType || '').trim()
        );
        const prefs = await getUserPreferences(req.dbUser!.id);
        const draftInput =
          req.body && typeof req.body === 'object' && !Array.isArray(req.body)
            ? (req.body as Record<string, unknown>)
            : undefined;
        const rawDocLang = req.query.lang ?? draftInput?.docLang;
        const requestedDocLang =
          rawDocLang === 'en' || rawDocLang === 'id' ? rawDocLang : undefined;

        const result = await generateTemplateTestPdf(
          docType,
          {
            workspaceUserId: req.workspaceUserId!,
            actorUserId: req.dbUser!.id,
            activeCompany: req.activeCompany!,
            allowedCompanies: req.allowedCompanies ?? [req.activeCompany!],
            allowedCompanyIds: req.allowedCompanyIds ?? [req.activeCompany!.id],
            userRole: req.dbUser!.role,
            preferences: {
              language: prefs.language,
              numberFormat: prefs.numberFormat,
              dateFormat: prefs.dateFormat,
            },
          },
          draftInput,
          requestedDocLang
        );

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${result.filename}"`);
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Document-Owner-Company', result.ownerCompanyCode);
        res.setHeader('X-Document-Language', result.docLang);
        return res.status(200).send(result.buffer);
      } catch (error: unknown) {
        if (error instanceof DocumentPrintTemplateError || error instanceof DocumentPdfError) {
          return res.status(error.status).json({
            code: error.code,
            error: error.message,
          });
        }
        const msg =
          error instanceof Error ? error.message : 'Gagal membuat test PDF template.';
        return res.status(500).json({ error: msg });
      }
    })
  );

  app.use('/api/expenses', createExpensesRouter());
  app.use('/api/expense-reports', createExpenseReportsRouter());
  app.use('/api/repair', createRepairRouter());
  app.use('/api/lookup', createLookupRouter());
  app.use('/api/import', createImportRouter());
  registerPaginatedListRoutes(app);

  app.use(apiErrorMiddleware);

  return app;
}
