import { PaymentMethodChoices } from '../../components/PaymentMethodChoices';
import { Select } from '../../../../components/ui/select';
import { useAuth } from '../../../../hooks/useAuth';
import { useState, type FormEvent } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useCustomer, useCustomers } from '../../../../api/customers/customers.hooks';
import { invoicesApi } from '../../../../api/invoices/invoices.api';
import { useRecordBulkInvoicePayment } from '../../../../api/invoice-payments';
import type { ApiPaymentMethod, BulkPaymentResponse } from '../../../../api/invoice-payments/invoice-payments.types';
import { extractErrorMessage } from '../../../../api/client';
import { PageHeader } from '../../../../components/common/PageHeader';
import { PaginationControls } from '../../../../components/common/PaginationControls';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { formatCurrency } from '../../../../utils/formatters';
import { FinanceLink } from '../../components/FinanceLink';

export function FinanceInvoiceReceiptPage() {
  const [params] = useSearchParams();
  const { role } = useAuth();
  const canCreateVoucher = role !== 'FINANCE_OFFICER';
  if (canCreateVoucher && params.get('type') === 'other') return <Navigate to="/finance/cash-book?type=receipt&view=new" replace />;
  return <InvoiceReceiptForm initialCustomerId={params.get('customerId') ?? ''} initialMethod={params.get('method') === 'cheque' ? 'CHEQUE' : 'CASH'} canCreateVoucher={canCreateVoucher} />;
}

function InvoiceReceiptForm({ initialCustomerId, initialMethod, canCreateVoucher }: { initialCustomerId: string; initialMethod: ApiPaymentMethod; canCreateVoucher: boolean }) {
  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [customerSearch, setCustomerSearch] = useState('');
  const [invoiceStatus, setInvoiceStatus] = useState<'ISSUED' | 'PARTIALLY_PAID'>('ISSUED');
  const [page, setPage] = useState(1);
  const [method, setMethod] = useState<ApiPaymentMethod>(initialMethod);
  const [allocations, setAllocations] = useState<Record<string, { number: string; value: string; available: number }>>({});
  const [receipt, setReceipt] = useState<BulkPaymentResponse>();
  const customers = useCustomers({ pageSize: 20, search: customerSearch.trim() || undefined });
  const customer = useCustomer(customerId);
  const invoices = useQuery({
    queryKey: ['invoices', 'finance-receipt', customerId, invoiceStatus, page],
    queryFn: ({ signal }) => invoicesApi.list({ customerId, status: invoiceStatus, page, limit: 20 }, signal),
    enabled: Boolean(customerId),
  });
  const record = useRecordBulkInvoicePayment();
  const selected = Object.entries(allocations).filter(([, line]) => Number(line.value) > 0);
  const invalidAllocation = selected.some(([, line]) => Number(line.value) > line.available);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date());

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (record.isPending || !customerId || !selected.length || invalidAllocation || receipt) return;
    const data = new FormData(event.currentTarget);
    const value = (field: string) => String(data.get(field) ?? '').trim();
    try {
      const result = await record.mutateAsync({
        customerId,
        collectionDate: value('collectionDate'),
        items: selected.map(([invoiceId, line]) => ({
          invoiceId,
          amount: Number(line.value),
          paymentMethod: method,
          notes: value('notes') || undefined,
          ...(method === 'BANK_TRANSFER' && {
            referenceNumber: value('reference'),
            transferDate: value('transferDate'),
          }),
          ...(method === 'CHEQUE' && {
            chequeNumber: value('chequeNumber'),
            chequeDate: value('chequeDate'),
            bankName: value('bankName'),
          }),
        })),
      });
      setReceipt(result);
    } catch {
      // The mutation preserves entered values and exposes the server error.
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Record Invoice Collection"
        backUrl="/finance/income"
        backLabel="Income & Collections"
        breadcrumbs={[{ label: 'Finance', href: '/finance' }, { label: 'Income & Collections', href: '/finance/income' }, { label: 'Record invoice collection' }]}
        actions={canCreateVoucher && <FinanceLink variant="outline" fromLabel="invoice collection" to="/finance/cash-book?type=receipt&view=new">New receipt voucher</FinanceLink>}
      />
      {receipt ? (
        <section className="space-y-3 rounded-lg border bg-card p-4" role="status">
          <p>Receipt <strong>{receipt.batchReceiptNumber}</strong> recorded for {formatCurrency(receipt.totalCollected)}.</p>
          <p className="text-sm text-muted-foreground">Review the receipt status in Invoice receipts.</p>
          <FinanceLink to="/finance/income?tab=receipts">View invoice receipts</FinanceLink>
        </section>
      ) : (
        <form className="space-y-4" onSubmit={(event) => void submit(event)}>
          <section className="finance-entry-panel finance-entry-fields">
            <label className="grid gap-1 text-sm">Search for a customer<Input value={customerSearch} onChange={(event) => setCustomerSearch(event.target.value)} placeholder="Company or customer code" /></label>
            <label className="grid gap-1 text-sm">Customer
              <Select value={customerId} required className="min-w-0 rounded-md border bg-background p-2" onChange={(event) => {
                setCustomerId(event.target.value);
                setAllocations({});
                setPage(1);
                record.reset();
              }}>
                <option value="">Select customer</option>
                {customer.data && !customers.data?.data.some((item) => item.id === customerId) && (
                  <option value={customer.data.id}>{customer.data.displayName || customer.data.companyName}</option>
                )}
                {customers.data?.data.map((item) => <option key={item.id} value={item.id}>{item.displayName || item.companyName} {item.customerCode && `· ${item.customerCode}`}</option>)}
              </Select>
            </label>
            {customers.isPending && <p role="status" className="text-sm text-muted-foreground">Loading customers…</p>}
            {customers.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(customers.error)} <Button type="button" variant="outline" onClick={() => void customers.refetch()}>Retry</Button></p>}
            <label className="grid gap-1 text-sm">Collection date<Input name="collectionDate" type="date" defaultValue={today} required /></label>
            <div className="col-span-full">
              <PaymentMethodChoices value={method} onChange={setMethod} />
            </div>
            {method === 'BANK_TRANSFER' && (
              <><label className="grid gap-1 text-sm">Bank reference<Input name="reference" required /></label><label className="grid gap-1 text-sm">Transfer date<Input name="transferDate" type="date" required /></label></>
            )}
            {method === 'CHEQUE' && (
              <><label className="grid gap-1 text-sm">Cheque number<Input name="chequeNumber" required /></label><label className="grid gap-1 text-sm">Cheque date<Input name="chequeDate" type="date" required /></label><label className="grid gap-1 text-sm">Drawer bank<Input name="bankName" required /></label></>
            )}
            <label className="grid gap-1 text-sm">Notes<Input name="notes" /></label>
          </section>
          {customerId && (
            <section className="space-y-3 rounded-lg border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">Allocate to invoices</h2>
                <label className="flex items-center gap-2 text-sm">Invoice status
                  <Select className="rounded-md border bg-background p-2" value={invoiceStatus} onChange={(event) => {
                    setInvoiceStatus(event.target.value === 'PARTIALLY_PAID' ? 'PARTIALLY_PAID' : 'ISSUED');
                    setPage(1);
                  }}>
                    <option value="ISSUED">Issued</option><option value="PARTIALLY_PAID">Partially paid</option>
                  </Select>
                </label>
              </div>
              {invoices.isPending && <p role="status" className="text-sm text-muted-foreground">Loading invoices…</p>}
              {invoices.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(invoices.error)} <Button type="button" variant="outline" onClick={() => void invoices.refetch()}>Retry</Button></p>}
              {invoices.data?.data.length === 0 && <p className="text-sm text-muted-foreground">No invoices in this status.</p>}
              {invoices.data?.data.map((invoice) => {
                const available = Number(invoice.uncollectedAmount ?? invoice.balanceAmount ?? 0);
                return (
                  <label key={invoice.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2 text-sm">
                    <span>{invoice.invoiceNumber} · {formatCurrency(available)} available</span>
                    <Input aria-label={`Allocation for ${invoice.invoiceNumber}`} type="number" min={0} max={available} step="0.01" disabled={available <= 0} className="w-36" value={allocations[invoice.id]?.value ?? ''} onChange={(event) => {
                      const value = event.target.value;
                      setAllocations((previous) => ({ ...previous, [invoice.id]: { number: invoice.invoiceNumber, value, available } }));
                    }} />
                  </label>
                );
              })}
              {invoices.data && <PaginationControls currentPage={page} totalItems={invoices.data.meta.total} pageSize={20} onPageChange={setPage} label="invoices" />}
            </section>
          )}
          {selected.length > 0 && (
            <ul className="space-y-1 text-sm">
              {selected.map(([id, line]) => <li key={id} className="flex items-center gap-2">{line.number} · {formatCurrency(Number(line.value))}<Button type="button" variant="ghost" size="sm" onClick={() => {
                setAllocations((previous) => { const updated = { ...previous }; delete updated[id]; return updated; });
              }}>Remove</Button></li>)}
            </ul>
          )}
          {invalidAllocation && <p role="alert" className="text-sm text-destructive">An allocation exceeds the available invoice balance.</p>}
          {record.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(record.error) || 'Could not record the collection.'}</p>}
          <Button type="submit" disabled={!selected.length || invalidAllocation || record.isPending}>{record.isPending ? 'Recording…' : 'Record collection'}</Button>
        </form>
      )}
    </div>
  );
}
