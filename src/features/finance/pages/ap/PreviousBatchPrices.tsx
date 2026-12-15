import { useProductBatchPricing } from '../../../../api/products/products.hooks';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Skeleton } from '../../../../components/ui/skeleton';
import { formatCurrency, formatDate } from '../../../../utils/formatters';

interface PreviousBatchPricesProps {
  id: string;
  productId: string;
  productName: string;
  grnId: string;
  receivedDate?: string;
}

const batchStatuses = {
  ACTIVE: { label: 'Active', variant: 'success' },
  HOLD: { label: 'On hold', variant: 'outline' },
  DEPLETED: { label: 'Depleted', variant: 'secondary' },
} as const;

export function PreviousBatchPrices({ id, productId, productName, grnId, receivedDate }: PreviousBatchPricesProps) {
  const { data, isPending, isError, isFetching, refetch } = useProductBatchPricing(productId);
  const receiptDay = receivedDate?.slice(0, 10);
  const batches = (data?.batches ?? [])
    .filter((batch) => batch.grnId !== grnId && (!receiptDay || batch.grnDate.slice(0, 10) <= receiptDay))
    .sort((a, b) => b.grnDate.localeCompare(a.grnDate));

  return (
    <section id={id} aria-label={`Previous batches for ${productName}`} className="rounded-lg border border-border bg-card whitespace-normal">
      <div className="border-b border-border px-4 py-3">
        <h3 className="text-sm font-semibold text-foreground">Previous batches</h3>
        <p className="text-xs text-muted-foreground">{productName} · Recorded prices and units currently available</p>
      </div>
      {isPending ? (
        <div role="status" className="space-y-2 px-4 py-3">
          <span className="sr-only">Loading previous batches</span>
          <Skeleton className="h-7 w-full" />
          <Skeleton className="h-7 w-full" />
        </div>
      ) : isError ? (
        <div role="status" className="flex items-center gap-3 px-4 py-3 text-muted-foreground">
          <span>Couldn’t load previous batch prices.</span>
          <Button type="button" variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
            Retry
          </Button>
        </div>
      ) : batches.length === 0 ? (
        <p className="px-4 py-3 text-muted-foreground">No previous batches found for this product.</p>
      ) : (
        <div className="max-h-64 overflow-auto">
          <table aria-label="Previous batch prices" className="w-full text-left text-xs tabular-nums whitespace-nowrap">
            <thead className="sticky top-0 bg-muted text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-2 font-semibold">Batch</th>
                <th scope="col" className="px-3 py-2 font-semibold">GRN</th>
                <th scope="col" className="px-3 py-2 font-semibold">Received</th>
                <th scope="col" className="px-3 py-2 font-semibold">Status</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Available</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Unit Cost</th>
                <th scope="col" className="px-4 py-2 text-right font-semibold">Selling Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {batches.map((batch) => (
                <tr key={batch.id}>
                  <th scope="row" className="px-4 py-2 font-mono font-semibold">{batch.batchNumber}</th>
                  <td className="px-3 py-2 font-mono text-muted-foreground">{batch.grnNumber}</td>
                  <td className="px-3 py-2 text-muted-foreground">{formatDate(batch.grnDate)}</td>
                  <td className="px-3 py-2">
                    <Badge variant={batchStatuses[batch.status].variant}>{batchStatuses[batch.status].label}</Badge>
                  </td>
                  <td className="px-3 py-2 text-right font-mono">{batch.availableQuantity}</td>
                  <td className="px-3 py-2 text-right font-mono text-muted-foreground">{formatCurrency(batch.unitCost)}</td>
                  <td className="px-4 py-2 text-right font-mono font-semibold">{formatCurrency(batch.sellingPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
