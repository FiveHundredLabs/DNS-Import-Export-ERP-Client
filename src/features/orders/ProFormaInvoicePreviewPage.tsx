import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Printer } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { ordersApi } from '../../api/orders/orders.api';
import { orderQueryKeys } from '../../api/orders/orders.hooks';
import { Button } from '../../components/ui/button';
import { SendWhatsAppButton } from '../../components/common/SendWhatsAppButton';
import { toast } from 'sonner';
import axios from 'axios';
import { InvoicePrintDocument, printInvoiceDocument } from '../invoices/InvoicePrintDocument';

export function ProFormaInvoicePreviewPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const query = useQuery({
    queryKey: [...orderQueryKeys.detail(id ?? ''), 'proforma'],
    queryFn: ({ signal }) => ordersApi.getProFormaData(id!, signal),
    enabled: Boolean(id),
    refetchOnMount: 'always',
  });
  const back = () => navigate(id ? `/orders/${encodeURIComponent(id)}` : '/orders');

  if (query.isLoading || (query.isFetching && !query.isFetchedAfterMount)) {
    return <div className="p-6 text-sm text-slate-600" role="status">Loading Pro Forma Invoice…</div>;
  }

  if (query.isError || !query.data) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <div className="rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <AlertCircle className="mx-auto h-9 w-9 text-rose-500" />
          <h1 className="mt-3 text-lg font-semibold text-slate-900">Unable to load invoice preview</h1>
          <p className="mt-2 text-sm text-slate-600" role="alert">
            {axios.isAxiosError(query.error) && typeof query.error.response?.data?.message === 'string' && query.error.response.data.message.startsWith('Cannot GET ')
              ? 'The Pro Forma Invoice service is unavailable. Please contact your administrator to deploy the latest API.'
              : query.error instanceof Error ? query.error.message : 'The Sales Order could not be found.'}
          </p>
          <Button className="mt-5" variant="outline" onClick={back}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Sales Order
          </Button>
        </div>
      </div>
    );
  }

  return (
    <main className="w-full overflow-auto bg-slate-100 px-3 py-5 sm:px-6">
      <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={back}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Sales Order
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          {id && (
            <SendWhatsAppButton
              documentType="PROFORMA_INVOICE"
              documentId={id}
              fallbackPhone={query.data.invoice.customerPhone}
              fallbackRecipientName={query.data.invoice.customerName}
            />
          )}
          <Button onClick={() => void printInvoiceDocument().catch(() => toast.error('The company logo could not be loaded. Please reload the preview before printing.'))}>
            <Printer className="mr-2 h-4 w-4" /> Print / Save PDF
          </Button>
        </div>
      </div>
      <InvoicePrintDocument data={query.data} variant="proforma" preview />
    </main>
  );
}

export default ProFormaInvoicePreviewPage;
