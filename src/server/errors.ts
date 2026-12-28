import type { NextFunction, Request, Response } from 'express';

export type ErrorParams = Record<string, string | number>;

/**
 * Canonical list of migrated server error codes (must match `err.*` keys in `src/lib/i18n.tsx`).
 * Checked automatically by `scripts/check-i18n-keys.ts`.
 */
export const ERROR_CODES = [
  // Common (used by Group A)
  'err.common.multiCompanyRequired',

  // Group (a): Lot & expiry validations
  'err.lot.required',
  'err.lot.tooLong',
  'err.lot.invalidFormat',
  'err.lot.expiryRequired',
  'err.lot.expiryInvalidFormat',
  'err.lot.expiryBeforeProduction',
  'err.lot.duplicateDifferentProduct',
  'err.lot.expiryConflict',

  // Group (a): MO consume/produce, completion, qty, split, byproduct cost share
  'err.mo.invalidId',
  'err.mo.notFound',
  'err.mo.alreadyClosed',
  'err.mo.outputBlockedByStage',
  'err.mo.receiptRequiredBeforeOutput',
  'err.mo.outputQtyRequired',
  'err.mo.outputReportFailed',
  'err.mo.shortageConfirmationRequired',
  'err.mo.consumptionStrictBlocked',
  'err.mo.consumptionVarianceConfirmRequired',
  'err.mo.backorderQtyInvalid',
  'err.mo.validateFailed',
  'err.mo.consumptionBlockedByStage',
  'err.mo.consumptionUpdateFailed',
  'err.mo.byproductShareNegative',
  'err.mo.byproductShareOver100',
  'err.mo.qtyChangeOnlyShi',
  'err.mo.qtyInvalid',
  'err.mo.qtyInvalidNumber',
  'err.mo.qtyChangeBlockedByState',
  'err.mo.qtyChangeBlockedByPicking',
  'err.mo.qtyChangeBlockedByConsumption',
  'err.mo.qtyUpdateFailed',
  'err.mo.splitOnlyShi',
  'err.mo.splitBlockedByState',
  'err.mo.splitBlockedByActivity',
  'err.mo.splitMinLines',
  'err.mo.splitOriginalQtyInvalid',
  'err.mo.splitLineQtyInvalid',
  'err.mo.splitLineDateInvalid',
  'err.mo.splitExpiryMismatch',
  'err.mo.splitTotalMismatch',
  'err.mo.splitFailed',

  // Common (added in Group B)
  'err.common.activeCompanyRequired',
  'err.common.shiContextRequired',
  'err.common.shiMultiCompanyRequired',

  // Group (b): Stock lots, adjustments, scrap, unbuild, subcontract receive
  'err.stock.productNotFound',
  'err.stock.productAndLotRequired',
  'err.stock.invalidLotId',
  'err.stock.lotNotFound',
  'err.stock.invalidQcStatus',
  'err.stock.addLotFailed',
  'err.stock.adjustFailed',
  'err.stock.scrapOnlyShi',
  'err.stock.scrapLotRequired',
  'err.stock.scrapQtyInvalid',
  'err.stock.scrapInsufficientStock',
  'err.stock.scrapFailed',
  'err.stock.unbuildOnlyShi',
  'err.stock.unbuildQtyInvalid',
  'err.stock.unbuildMoNotFound',
  'err.stock.unbuildProductRequired',
  'err.stock.unbuildBomNotFound',
  'err.stock.unbuildFgLotNotFound',
  'err.stock.unbuildFgLotMismatch',
  'err.stock.unbuildNoAvailableFgLot',
  'err.stock.unbuildInsufficientStock',
  'err.stock.unbuildFailed',
  'err.stock.subcontractOnlyShi',
  'err.stock.subcontractPoInvalidId',
  'err.stock.subcontractPoNotFound',
  'err.stock.subcontractPoNotSubcontract',
  'err.stock.subcontractPoAlreadyReceived',
  'err.stock.subcontractProductInvalid',
  'err.stock.subcontractReceiveFailed',

  // Group (b): Two-step component picking
  'err.picking.invalidId',
  'err.picking.notFound',
  'err.picking.moBlockedState',
  'err.picking.allAlreadyCreated',
  'err.picking.createFailed',
  'err.picking.cannotPickState',
  'err.picking.relatedMoNotFound',
  'err.picking.noLines',
  'err.picking.invalidSubstituteGroup',
  'err.picking.sourceLotRequired',
  'err.picking.sourceLotNotFound',
  'err.picking.sourceLotComponentMismatch',
  'err.picking.sourceLotNotAvailable',
  'err.picking.sourceLotOwnerMismatch',
  'err.picking.insufficientLotStock',
  'err.picking.pickFailed',
  'err.picking.cannotRecheckState',
  'err.picking.recheckFailed',
  'err.picking.cannotCancelState',
  'err.picking.cancelFailed',
  'err.picking.mustPickFirst',
  'err.picking.confirmReceiptFailed',

  // Group (b): Goods receipt (PO receipt), CMR, FG transfer
  'err.receipt.cmrNotFound',
  'err.receipt.cmrReceiveFailed',
  'err.receipt.poReceiveFailed',
  'err.receipt.grOnlyShi',
  'err.receipt.grPoRequired',
  'err.receipt.grInvalidId',
  'err.receipt.grPoNotFound',
  'err.receipt.grIntercompanyBlocked',
  'err.receipt.grPoStateBlocked',
  'err.receipt.grPoNoLines',
  'err.receipt.grProductNotInPo',
  'err.receipt.grQtyExceedsRemaining',
  'err.receipt.grAllAlreadyReceived',
  'err.receipt.grCreateFailed',
  'err.receipt.fgTransferInvalidId',
  'err.receipt.fgTransferNotFound',
  'err.receipt.fgTransferAlreadyReceived',
  'err.receipt.fgTransferReceiveFailed',

  // Group (b): Material return, vendor return, manual reject
  'err.return.materialInvalidId',
  'err.return.materialLinesRequired',
  'err.return.materialMinOneLine',
  'err.return.materialQtyExceedsPicked',
  'err.return.materialNotFound',
  'err.return.materialInvalidState',
  'err.return.materialCreateFailed',
  'err.return.materialReceiveFailed',
  'err.return.vendorInvalidId',
  'err.return.vendorNotFound',
  'err.return.vendorNotFoundShi',
  'err.return.vendorClosedState',
  'err.return.vendorAlreadyDone',
  'err.return.vendorInvalidNextStatus',
  'err.return.vendorCancelPartialBlocked',
  'err.return.vendorUpdateFailed',
  'err.return.vendorPickupOnlyShi',
  'err.return.vendorPickupWrongState',
  'err.return.vendorPickupLinesRequired',
  'err.return.vendorPickupLineNotFound',
  'err.return.vendorPickupQtyExceedsLine',
  'err.return.vendorPickupRejectNotFound',
  'err.return.vendorPickupQtyExceedsReject',
  'err.return.vendorPickupMinOneQty',
  'err.return.vendorPickupFailed',
  'err.return.rejectOnlyShi',
  'err.return.rejectProductQtyRequired',
  'err.return.rejectInvalidSource',
  'err.return.rejectQtyInvalid',
  'err.return.rejectSourceLotNotFound',
  'err.return.rejectInsufficientLotStock',
  'err.return.rejectCreateFailed',

  // Group (b): QC Incoming, sorting, quarantine move, Quality module
  'err.qc.createFromGrOnlyShi',
  'err.qc.grNotFound',
  'err.qc.grNoLines',
  'err.qc.alreadyCreatedForGr',
  'err.qc.createFromGrFailed',
  'err.qc.decideOnlyShi',
  'err.qc.invalidId',
  'err.qc.notFound',
  'err.qc.stageMustBeIncoming',
  'err.qc.decisionLocked',
  'err.qc.inSortingFlow',
  'err.qc.qtyInspectedInvalid',
  'err.qc.invalidDecision',
  'err.qc.partialQtyPositive',
  'err.qc.partialQtyMismatch',
  'err.qc.decideFailed',
  'err.qc.sortOnlyShi',
  'err.qc.sortConfirmOnlyShi',
  'err.qc.sortInvalidId',
  'err.qc.sortNotFound',
  'err.qc.sortAlreadySubmitted',
  'err.qc.sortQtyNegative',
  'err.qc.sortQtyMismatch',
  'err.qc.sortNotSubmittedByWarehouse',
  'err.qc.sortSubmitFailed',
  'err.qc.sortConfirmFailed',
  'err.qc.validateStockOnlyShi',
  'err.qc.stockAlreadyValidated',
  'err.qc.decisionNotFinal',
  'err.qc.resultQtyMismatch',
  'err.qc.quarantineLotUnlinked',
  'err.qc.quarantineLotNotFound',
  'err.qc.lotAlreadyMovedFromQuarantine',
  'err.qc.validateStockFailed',
  'err.qc.qcpTitleRequired',
  'err.qc.qcpInvalidId',
  'err.qc.qcpNotFound',
  'err.qc.qcpCreateFailed',
  'err.qc.qcpUpdateFailed',
  'err.qc.qcpDeleteFailed',
  'err.qc.checkTitleProductRequired',
  'err.qc.checkNotFound',
  'err.qc.checkCreateFailed',
  'err.qc.checkSyncFailed',
  'err.qc.checkInvalidOutcome',
  'err.qc.checkEvaluateFailed',
  'err.qc.alertTitleProductRequired',
  'err.qc.alertInvalidId',
  'err.qc.alertNotFound',
  'err.qc.alertCreateFailed',
  'err.qc.alertUpdateFailed',
  'err.qc.configSaveFailed',

  // Expenses module (Odoo 19 hr_expense)
  'err.expenses.invalidId',
  'err.expenses.notFound',
  'err.expenses.categoryNotFound',
  'err.expenses.categoryNameRequired',
  'err.expenses.categoryAccountInvalid',
  'err.expenses.categoryTaxInvalid',
  'err.expenses.categoryDuplicate',
  'err.expenses.categoryInUse',
  'err.expenses.descriptionRequired',
  'err.expenses.invalidDate',
  'err.expenses.invalidQty',
  'err.expenses.invalidAmount',
  'err.expenses.invalidPaymentMode',
  'err.expenses.employeeNotInCompany',
  'err.expenses.approverNotInCompany',
  'err.expenses.onlyDraftEditable',
  'err.expenses.onlyDraftOrRefusedDeletable',
  'err.expenses.cannotSubmitState',
  'err.expenses.cannotApproveState',
  'err.expenses.cannotSelfApprove',
  'err.expenses.notTeamApprover',
  'err.expenses.duplicateWarning',
  'err.expenses.refuseReasonRequired',
  'err.expenses.cannotRefuseState',
  'err.expenses.cannotResetState',
  'err.expenses.noExpensesSelected',
  'err.expenses.cannotPostState',
  'err.expenses.missingCoaAccount',
  'err.expenses.fiscalPeriodClosed',
  'err.expenses.cannotPayState',
  'err.expenses.companyAccountPaidDirect',
  'err.expenses.paymentAmountInvalid',
  'err.expenses.splitMinLines',
  'err.expenses.splitOnlyEditableState',
  'err.expenses.splitTotalMismatch',
  'err.expenses.splitLineInvalid',
  'err.expenses.messageBodyRequired',
  'err.expenses.invalidMessageType',
  'err.expenses.attachmentNotFound',
  'err.expenses.storageNotConfigured',
  'err.expenses.bucketNotFound',
  'err.expenses.bucketNotPrivate',
  'err.expenses.signedUrlFailed',
  'err.expenses.unsupportedAttachmentType',
  'err.expenses.attachmentTooLarge',
  'err.expenses.attachmentEmpty',
  'err.expenses.attachmentUploadFailed',
  'err.expenses.forbiddenRecord',
  'err.expenses.fetchFailed',
  'err.expenses.saveFailed',
  'err.expenses.postFailed',
  'err.expenses.payFailed',
  'err.expenses.reportNotFound',
  'err.expenses.reportNameRequired',
  'err.expenses.mixedPaymentMode',
  'err.expenses.mixedEmployee',
  'err.expenses.expenseAlreadyInReport',
  'err.expenses.expenseNotDraftForReport',
  'err.expenses.reportEmpty',
  'err.expenses.reportOnlyDraftEditable',
  'err.expenses.reportOnlyDraftOrRefusedDeletable',
  'err.expenses.cannotOverpayReport',
  'err.expenses.reportNumberDuplicate',
  'err.expenses.importMissingCoaAccount',
  'err.expenses.importEmployeeUnmapped',
  'err.expenses.importCategoryUnmapped',
  'err.expenses.importInvalidState',

  // Repair module (Odoo 19 repair)
  'err.repair.invalidId',
  'err.repair.notFound',
  'err.repair.productNotFound',
  'err.repair.partnerNotFound',
  'err.repair.lotNotFound',
  'err.repair.invalidState',
  'err.repair.onlyDraftEditable',
  'err.repair.onlyDraftOrCancelDeletable',
  'err.repair.physicalActionOnlyShi',
  'err.repair.cannotConfirmState',
  'err.repair.cannotStartState',
  'err.repair.cannotEndState',
  'err.repair.cannotCancelState',
  'err.repair.invalidLineType',
  'err.repair.invalidQty',
  'err.repair.insufficientStock',
  'err.repair.lotRequired',
  'err.repair.lotInvalid',
  'err.repair.lotExpiryConflict',
  'err.repair.quotationAlreadyExists',
  'err.repair.quotationCreateFailed',
  'err.repair.rejectNotFound',
  'err.repair.soLineInvalid',
  'err.repair.messageBodyRequired',
  'err.repair.invalidMessageType',
  'err.repair.settingsSaveFailed',
  'err.repair.forbidden',
  'err.repair.fetchFailed',
  'err.repair.saveFailed',
  'err.repair.onlyQuotationDeletable',
  'err.repair.cannotDeleteWithDocs',
  'err.repair.beforeRepairRequiresInvoice',
  'err.repair.pricelistNotFound',
  'err.repair.pricelistNameRequired',
  'err.repair.pricelistDuplicate',
  'err.repair.operationNotFound',
  'err.repair.taxNotFound',
  'err.repair.invoiceAlreadyExists',
  'err.repair.importInvalidState',
  'err.repair.importNumberDuplicate',
] as const;

export type AppErrorCode = (typeof ERROR_CODES)[number];

export interface AppErrorOptions {
  status?: number;
  meta?: Record<string, unknown>;
  cause?: unknown;
}

export class AppError extends Error {
  readonly code: AppErrorCode | string;
  readonly params?: ErrorParams;
  readonly status?: number;
  readonly meta?: Record<string, unknown>;

  constructor(
    code: AppErrorCode | string,
    params: ErrorParams | undefined,
    fallbackMessageId: string,
    options?: AppErrorOptions
  ) {
    super(fallbackMessageId, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'AppError';
    this.code = code;
    this.params = params;
    this.status = options?.status;
    this.meta = options?.meta;
  }
}

export function appError(
  code: AppErrorCode | string,
  params: ErrorParams | undefined,
  fallbackMessageId: string,
  options?: AppErrorOptions
): AppError {
  return new AppError(code, params, fallbackMessageId, options);
}

export function formatErrorBody(
  error: unknown,
  fallbackMessage: string,
  fallbackCode?: AppErrorCode
): {
  status?: number;
  body: Record<string, unknown>;
} {
  if (error instanceof AppError) {
    return {
      status: error.status,
      body: {
        error: error.message || fallbackMessage,
        code: error.code,
        ...(error.params ? { params: error.params } : {}),
        ...(error.meta ?? {}),
      },
    };
  }
  const msg = error instanceof Error && error.message ? error.message : fallbackMessage;
  if (fallbackCode) {
    return {
      body: {
        error: msg,
        code: fallbackCode,
      },
    };
  }
  return {
    body: {
      error: msg,
    },
  };
}

export function sendErrorResponse(
  res: Response,
  error: unknown,
  defaultStatus: number,
  fallbackMessage: string,
  fallbackCode?: AppErrorCode
): Response {
  const formatted = formatErrorBody(error, fallbackMessage, fallbackCode);
  return res.status(formatted.status ?? defaultStatus).json(formatted.body);
}

export function apiErrorMiddleware(
  error: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  if (res.headersSent) {
    next(error);
    return;
  }
  sendErrorResponse(res, error, 500, 'Terjadi kesalahan pada server.');
}
