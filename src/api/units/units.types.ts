export interface InventoryUnitApi {
  id: string;
  barcode: string;
  productId: string;
  stockBatchId?: string | null;
  status: string;
  allocatedOrderId?: string | null;
  serialNumber?: string | null;
  product: {
    id: string;
    name: string;
    sku: string;
    unitOfMeasure?: string | null;
  };
}
