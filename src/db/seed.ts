import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  bomLines,
  boms,
  clientMaterialReceipts,
  invoices,
  manufacturingOrders,
  moMaterialMoves,
  partners,
  products,
  purchaseOrders,
  salesOrders,
  stockLots,
} from './schema.ts';

export async function ensureStarterData(userId: number) {
  try {
    const existing = await db
      .select({ id: partners.id })
      .from(partners)
      .where(eq(partners.userId, userId))
      .limit(1);

    if (existing.length > 0) {
      return;
    }

    await db.transaction(async (tx) => {
      const doubleCheck = await tx
        .select({ id: partners.id })
        .from(partners)
        .where(eq(partners.userId, userId))
        .limit(1);
      if (doubleCheck.length > 0) return;

      // 1. Partners (Klien Maklon & Supplier Bahan Herbal)
      const [clientHerba, clientBotanika, suppEkstrak, suppKemas] = await tx
        .insert(partners)
        .values([
          {
            userId,
            name: 'CV Herba Sehat Sentosa',
            partnerType: 'client',
            phone: '0812-8840-2211',
            email: 'order@herbasehat.co.id',
            city: 'Bandung',
            bpomRegPrefix: 'TR243',
            notes: 'Klien maklon kapsul herbal & titip minyak habbatussauda.',
          },
          {
            userId,
            name: 'PT Alam Botanika Mandiri',
            partnerType: 'client',
            phone: '0811-9022-4455',
            email: 'procurement@alambotanika.id',
            city: 'Jakarta Selatan',
            bpomRegPrefix: 'TR251',
            notes: 'Klien maklon sirup herbal & titip madu hutan Sumbawa.',
          },
          {
            userId,
            name: 'UD Ekstrak Nusantara',
            partnerType: 'supplier',
            phone: '0813-2277-8899',
            email: 'sales@ekstraknusantara.com',
            city: 'Solo',
            bpomRegPrefix: null,
            notes: 'Supplier ekstrak terstandar CoA & simplisia herbal.',
          },
          {
            userId,
            name: 'PT Kemas Farma Prima',
            partnerType: 'supplier',
            phone: '0815-7700-1122',
            email: 'cs@kemasfarma.co.id',
            city: 'Bekasi',
            bpomRegPrefix: null,
            notes: 'Supplier botol HDPE food-grade & cangkang kapsul halal.',
          },
        ])
        .returning({ id: partners.id });

      // 2. Products (Finished Goods, Factory Raw Materials, Client-Consigned Materials, Packaging)
      const [
        fgKunyit,
        fgJahe,
        fgKelor,
        rmKunyit,
        rmJahe,
        rmKelor,
        rmCangkang,
        rmHabbatus,
        rmMadu,
        pkgBotol,
        pkgLabelClient,
      ] = await tx
        .insert(products)
        .values([
          {
            userId,
            sku: 'FG-KNY-60',
            name: 'Kapsul Ekstrak Kunyit Putih 60s',
            category: 'finished_good',
            ownership: 'factory',
            ownerPartnerId: clientHerba.id,
            uom: 'botol',
            unitCost: 24500,
            salePrice: 42000,
            minStock: '0',
            requiresLot: true,
          },
          {
            userId,
            sku: 'FG-JHM-100',
            name: 'Sirup Jahe Merah & Madu 100ml',
            category: 'finished_good',
            ownership: 'factory',
            ownerPartnerId: clientBotanika.id,
            uom: 'botol',
            unitCost: 21000,
            salePrice: 36500,
            minStock: '0',
            requiresLot: true,
          },
          {
            userId,
            sku: 'FG-KLR-20',
            name: 'Teh Celup Daun Kelor Organik 20s',
            category: 'finished_good',
            ownership: 'factory',
            ownerPartnerId: clientHerba.id,
            uom: 'box',
            unitCost: 15500,
            salePrice: 28000,
            minStock: '0',
            requiresLot: true,
          },
          {
            userId,
            sku: 'RM-FAC-KNY',
            name: 'Ekstrak Kunyit Putih Terstandar',
            category: 'raw_material',
            ownership: 'factory',
            ownerPartnerId: null,
            uom: 'kg',
            unitCost: 420000,
            salePrice: 0,
            minStock: '10',
            requiresLot: true,
          },
          {
            userId,
            sku: 'RM-FAC-JHM',
            name: 'Ekstrak Jahe Merah Pekat',
            category: 'raw_material',
            ownership: 'factory',
            ownerPartnerId: null,
            uom: 'kg',
            unitCost: 380000,
            salePrice: 0,
            minStock: '8',
            requiresLot: true,
          },
          {
            userId,
            sku: 'RM-FAC-KLR',
            name: 'Serbuk Daun Kelor Organik',
            category: 'raw_material',
            ownership: 'factory',
            ownerPartnerId: null,
            uom: 'kg',
            unitCost: 175000,
            salePrice: 0,
            minStock: '15',
            requiresLot: true,
          },
          {
            userId,
            sku: 'RM-FAC-CPS',
            name: 'Cangkang Kapsul Halal No. 0',
            category: 'raw_material',
            ownership: 'factory',
            ownerPartnerId: null,
            uom: 'pcs',
            unitCost: 110,
            salePrice: 0,
            minStock: '25000',
            requiresLot: true,
          },
          {
            userId,
            sku: 'RM-CLI-HBT',
            name: 'Minyak Habbatussauda Cold-Press (Titipan)',
            category: 'raw_material',
            ownership: 'client_consigned',
            ownerPartnerId: clientHerba.id,
            uom: 'liter',
            unitCost: 0,
            salePrice: 0,
            minStock: '0',
            requiresLot: true,
          },
          {
            userId,
            sku: 'RM-CLI-MDU',
            name: 'Madu Hutan Sumbawa Asli (Titipan)',
            category: 'raw_material',
            ownership: 'client_consigned',
            ownerPartnerId: clientBotanika.id,
            uom: 'kg',
            unitCost: 0,
            salePrice: 0,
            minStock: '0',
            requiresLot: true,
          },
          {
            userId,
            sku: 'PKG-FAC-BTL',
            name: 'Botol HDPE Putih 60ml + Tutup Segel',
            category: 'packaging',
            ownership: 'factory',
            ownerPartnerId: null,
            uom: 'pcs',
            unitCost: 3200,
            salePrice: 0,
            minStock: '500',
            requiresLot: true,
          },
          {
            userId,
            sku: 'PKG-CLI-LBL',
            name: 'Label Stiker Brand HerbaSehat (Titipan)',
            category: 'packaging',
            ownership: 'client_consigned',
            ownerPartnerId: clientHerba.id,
            uom: 'pcs',
            unitCost: 0,
            salePrice: 0,
            minStock: '0',
            requiresLot: true,
          },
        ])
        .returning({ id: products.id });

      // 3. Stock Lots (Separate Factory vs Client-Consigned locations)
      const [lotKny, lotCps, lotHbt, lotBtl, lotLbl, lotJhm, lotMdu] = await tx
        .insert(stockLots)
        .values([
          {
            userId,
            productId: rmKunyit.id,
            lotNumber: 'LOT-KNY-2610-A',
            warehouseLocation: 'WH/Stock/Factory',
            ownerPartnerId: null,
            qtyOnHand: '25.00',
            qtyReserved: '6.00',
            expiryDate: '2028-06-30',
            qcStatus: 'passed',
          },
          {
            userId,
            productId: rmCangkang.id,
            lotNumber: 'LOT-CPS-2611-B',
            warehouseLocation: 'WH/Stock/Factory',
            ownerPartnerId: null,
            qtyOnHand: '60000.00',
            qtyReserved: '12000.00',
            expiryDate: '2029-01-15',
            qcStatus: 'passed',
          },
          {
            userId,
            productId: rmHabbatus.id,
            lotNumber: 'CLI-HBT-2611-01',
            warehouseLocation: 'WH/Stock/Client-Consigned',
            ownerPartnerId: clientHerba.id,
            qtyOnHand: '18.00',
            qtyReserved: '4.00',
            expiryDate: '2027-11-20',
            qcStatus: 'passed',
          },
          {
            userId,
            productId: pkgBotol.id,
            lotNumber: 'LOT-BTL-2610-C',
            warehouseLocation: 'WH/Stock/Factory',
            ownerPartnerId: null,
            qtyOnHand: '1500.00',
            qtyReserved: '200.00',
            expiryDate: '2030-12-31',
            qcStatus: 'passed',
          },
          {
            userId,
            productId: pkgLabelClient.id,
            lotNumber: 'CLI-LBL-2611-02',
            warehouseLocation: 'WH/Stock/Client-Consigned',
            ownerPartnerId: clientHerba.id,
            qtyOnHand: '1200.00',
            qtyReserved: '200.00',
            expiryDate: '2029-12-31',
            qcStatus: 'passed',
          },
          {
            userId,
            productId: rmJahe.id,
            lotNumber: 'LOT-JHM-2609-A',
            warehouseLocation: 'WH/Stock/Factory',
            ownerPartnerId: null,
            qtyOnHand: '4.00', // sengaja sedikit agar memicu Auto-PO saat order 500 botol!
            qtyReserved: '0.00',
            expiryDate: '2028-03-10',
            qcStatus: 'passed',
          },
          {
            userId,
            productId: rmMadu.id,
            lotNumber: 'CLI-MDU-2610-01',
            warehouseLocation: 'WH/Stock/Client-Consigned',
            ownerPartnerId: clientBotanika.id,
            qtyOnHand: '5.00', // sengaja kurang untuk order besar agar memicu Client Material Receipt!
            qtyReserved: '0.00',
            expiryDate: '2028-08-15',
            qcStatus: 'passed',
          },
        ])
        .returning({ id: stockLots.id });

      // 4. Bills of Materials (Formulasi Herbal per 100 unit)
      const [bomKunyit, bomJahe, bomKelor] = await tx
        .insert(boms)
        .values([
          {
            userId,
            code: 'BOM-KNY-60',
            productId: fgKunyit.id,
            clientId: clientHerba.id,
            batchSize: '100.00',
            dosageForm: 'Kapsul',
            bpomStatus: 'Terdaftar',
            maklonFeePerUnit: 12000,
            notes: 'Formula kombinasi ekstrak kunyit pabrik + minyak habbatussauda & label titipan klien.',
          },
          {
            userId,
            code: 'BOM-JHM-100',
            productId: fgJahe.id,
            clientId: clientBotanika.id,
            batchSize: '100.00',
            dosageForm: 'Sirup',
            bpomStatus: 'Terdaftar',
            maklonFeePerUnit: 11500,
            notes: 'Sirup jahe merah dengan madu hutan Sumbawa titipan PT Alam Botanika.',
          },
          {
            userId,
            code: 'BOM-KLR-20',
            productId: fgKelor.id,
            clientId: clientHerba.id,
            batchSize: '100.00',
            dosageForm: 'Teh Celup',
            bpomStatus: 'Uji Stabilitas',
            maklonFeePerUnit: 9500,
            notes: '100% bahan serbuk daun kelor disediakan pabrik.',
          },
        ])
        .returning({ id: boms.id });

      await tx.insert(bomLines).values([
        // BoM Kunyit (mix pabrik + klien)
        {
          userId,
          bomId: bomKunyit.id,
          componentId: rmKunyit.id,
          qtyPerBatch: '3.000',
          supplySource: 'factory_stock',
        },
        {
          userId,
          bomId: bomKunyit.id,
          componentId: rmCangkang.id,
          qtyPerBatch: '6000.000',
          supplySource: 'factory_stock',
        },
        {
          userId,
          bomId: bomKunyit.id,
          componentId: pkgBotol.id,
          qtyPerBatch: '100.000',
          supplySource: 'factory_stock',
        },
        {
          userId,
          bomId: bomKunyit.id,
          componentId: rmHabbatus.id,
          qtyPerBatch: '2.000',
          supplySource: 'client_provided',
        },
        {
          userId,
          bomId: bomKunyit.id,
          componentId: pkgLabelClient.id,
          qtyPerBatch: '100.000',
          supplySource: 'client_provided',
        },
        // BoM Sirup Jahe (mix pabrik + madu klien)
        {
          userId,
          bomId: bomJahe.id,
          componentId: rmJahe.id,
          qtyPerBatch: '2.500',
          supplySource: 'factory_stock',
        },
        {
          userId,
          bomId: bomJahe.id,
          componentId: pkgBotol.id,
          qtyPerBatch: '100.000',
          supplySource: 'factory_stock',
        },
        {
          userId,
          bomId: bomJahe.id,
          componentId: rmMadu.id,
          qtyPerBatch: '4.000',
          supplySource: 'client_provided',
        },
        // BoM Teh Kelor (full pabrik)
        {
          userId,
          bomId: bomKelor.id,
          componentId: rmKelor.id,
          qtyPerBatch: '4.000',
          supplySource: 'factory_stock',
        },
      ]);

      // 5. Active Sales Orders (1 running in production, 1 draft ready to confirm!)
      const [soActive, soDraft] = await tx
        .insert(salesOrders)
        .values([
          {
            userId,
            orderNumber: 'SO-2026-001',
            clientId: clientHerba.id,
            productId: fgKunyit.id,
            bomId: bomKunyit.id,
            qtyOrdered: '200.00',
            unitPrice: 42000,
            dpPercent: 50,
            dpPaid: true,
            totalAmount: 8400000,
            state: 'in_production',
            orderDate: '2026-12-01',
            commitmentDate: '2026-12-12',
            notes: 'Batch perdana akhir tahun, stiker label sudah diterima QC.',
          },
          {
            userId,
            orderNumber: 'SO-2026-002',
            clientId: clientBotanika.id,
            productId: fgJahe.id,
            bomId: bomJahe.id,
            qtyOrdered: '500.00',
            unitPrice: 36500,
            dpPercent: 50,
            dpPaid: false,
            totalAmount: 18250000,
            state: 'draft',
            orderDate: '2026-12-03',
            commitmentDate: '2026-12-18',
            notes: 'Klik Konfirmasi Order untuk melihat sistem otomatis membuat MO, PO Ekstrak Jahe, dan permintaan Madu Titipan Klien.',
          },
        ])
        .returning({ id: salesOrders.id });

      // 6. Active Manufacturing Order for SO-2026-001
      const [moActive] = await tx
        .insert(manufacturingOrders)
        .values([
          {
            userId,
            moNumber: 'MO-2026-001',
            salesOrderId: soActive.id,
            productId: fgKunyit.id,
            bomId: bomKunyit.id,
            clientId: clientHerba.id,
            qtyToProduce: '200.00',
            qtyProduced: '0.00',
            batchLotNumber: 'BATCH-KNY-2612-01',
            stage: 'weighing_mixing',
            materialStatus: 'ready',
            qcNotes: 'Semua bahan baku pabrik & titipan klien lolos uji organoleptik.',
            scheduledDate: '2026-12-04',
          },
        ])
        .returning({ id: manufacturingOrders.id });

      await tx.insert(moMaterialMoves).values([
        {
          userId,
          moId: moActive.id,
          componentId: rmKunyit.id,
          supplySource: 'factory_stock',
          qtyRequired: '6.000',
          qtyAvailable: '25.000',
          qtyConsumed: '6.000',
          lotId: lotKny.id,
          status: 'consumed',
        },
        {
          userId,
          moId: moActive.id,
          componentId: rmCangkang.id,
          supplySource: 'factory_stock',
          qtyRequired: '12000.000',
          qtyAvailable: '60000.000',
          qtyConsumed: '12000.000',
          lotId: lotCps.id,
          status: 'consumed',
        },
        {
          userId,
          moId: moActive.id,
          componentId: pkgBotol.id,
          supplySource: 'factory_stock',
          qtyRequired: '200.000',
          qtyAvailable: '1500.000',
          qtyConsumed: '0.000',
          lotId: lotBtl.id,
          status: 'ready',
        },
        {
          userId,
          moId: moActive.id,
          componentId: rmHabbatus.id,
          supplySource: 'client_provided',
          qtyRequired: '4.000',
          qtyAvailable: '18.000',
          qtyConsumed: '4.000',
          lotId: lotHbt.id,
          status: 'consumed',
        },
        {
          userId,
          moId: moActive.id,
          componentId: pkgLabelClient.id,
          supplySource: 'client_provided',
          qtyRequired: '200.000',
          qtyAvailable: '1200.000',
          qtyConsumed: '0.000',
          lotId: lotLbl.id,
          status: 'ready',
        },
      ]);

      // 7. DP Invoice already paid for SO-2026-001
      await tx.insert(invoices).values([
        {
          userId,
          invoiceNumber: 'INV-2026-001',
          moveType: 'out_invoice',
          partnerId: clientHerba.id,
          salesOrderId: soActive.id,
          purchaseOrderId: null,
          description: 'DP 50% Maklon Kapsul Ekstrak Kunyit Putih (SO-2026-001)',
          amount: 4200000,
          state: 'paid',
          dueDate: '2026-12-03',
        },
      ]);

      // 8. Sample historical PO & Client Receipt
      await tx.insert(purchaseOrders).values([
        {
          userId,
          poNumber: 'PO-2026-001',
          supplierId: suppEkstrak.id,
          sourceMoId: null,
          productId: rmKelor.id,
          qty: '20.00',
          unitCost: 175000,
          totalCost: 3500000,
          state: 'ordered',
          expectedDate: '2026-12-06',
        },
      ]);

      await tx.insert(clientMaterialReceipts).values([
        {
          userId,
          receiptNumber: 'CMR-2026-001',
          clientId: clientHerba.id,
          sourceMoId: moActive.id,
          productId: rmHabbatus.id,
          qtyExpected: '18.00',
          qtyReceived: '18.00',
          lotNumber: 'CLI-HBT-2611-01',
          expiryDate: '2027-11-20',
          state: 'received',
        },
      ]);
    });
  } catch (error) {
    console.error('Error seeding starter data:', error);
    throw new Error('Gagal menyiapkan data awal ERP.', { cause: error });
  }
}
