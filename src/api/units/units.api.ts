import { apiGet } from '../client';
import type { InventoryUnitApi } from './units.types';

export const unitsApi = {
  findByBarcode: (barcode: string, signal?: AbortSignal) =>
    apiGet<InventoryUnitApi>(`/units/barcode/${encodeURIComponent(barcode)}`, {
      signal,
      suppressErrorToast: true,
      suppressErrorRedirect: true,
    }),
};
