import { createContext, useContext } from 'react';

export interface BomCreatePayload {
  code: string;
  productId: number;
  clientId: number | null;
  batchSize: number;
  dosageForm: string;
  bpomStatus: string;
  bomType?: 'manufacture' | 'kit' | 'subcontract';
  subcontractVendorId?: number | null;
  maklonFeePerUnit: number;
  notes: string;
  lines: Array<{
    componentId: number;
    qtyPerBatch: number;
    supplySource: 'factory_stock' | 'client_provided';
  }>;
}

export interface StockLotCreatePayload {
  productId: number;
  lotNumber: string;
  qtyOnHand: number;
  expiryDate?: string;
}

export interface ReplenishPoPayload {
  supplierId: number;
  productId: number;
  qty: number;
  unitCost: number;
  expectedDate?: string;
  state?: 'rfq' | 'ordered';
}

export interface MtoOrderPayload {
  clientId: number;
  productId: number;
  bomId: number;
  qtyOrdered: number;
  unitPrice: number;
  dpPercent: number;
  commitmentDate: string;
  notes?: string;
}

interface ErpActionsContextValue {
  createBom: (payload: BomCreatePayload) => Promise<void>;
  createStockLot: (payload: StockLotCreatePayload) => Promise<void>;
  adjustStockLot: (lotId: number, payload: { qtyOnHand: number }) => Promise<void>;
  createReplenishmentPo: (payload: ReplenishPoPayload) => Promise<void>;
  createManufacturingOrder?: (payload: MtoOrderPayload) => Promise<void>;
}

const ErpActionsContext = createContext<ErpActionsContextValue | null>(null);

export const ErpActionsProvider = ErpActionsContext.Provider;

export function useErpActions() {
  return useContext(ErpActionsContext);
}
