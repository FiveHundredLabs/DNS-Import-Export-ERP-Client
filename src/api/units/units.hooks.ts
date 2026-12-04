import { useMutation } from '@tanstack/react-query';
import { unitsApi } from './units.api';

export function useFindUnitByBarcode() {
  return useMutation({ mutationFn: (barcode: string) => unitsApi.findByBarcode(barcode) });
}
