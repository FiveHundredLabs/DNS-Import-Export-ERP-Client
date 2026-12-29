export type GlobalSearchEntityType = 'CUSTOMER' | 'SUPPLIER' | 'PRODUCT';

export interface CustomerSearchHit {
  id: string;
  code: string | null;
  name: string;
  secondary: string;
  status: string;
}

export interface SupplierSearchHit {
  id: string;
  code: string | null;
  name: string;
  secondary: string;
  status: string;
}

export interface ProductSearchHit {
  id: string;
  sku: string;
  name: string;
  barcode: string;
  uom: string;
  availableStock: number;
  status: string;
}

export interface GlobalSearchResponse {
  query: string;
  allowedScopes: GlobalSearchEntityType[];
  results: {
    customers: CustomerSearchHit[];
    suppliers: SupplierSearchHit[];
    products: ProductSearchHit[];
  };
  hasMore: {
    customers: boolean;
    suppliers: boolean;
    products: boolean;
  };
}
