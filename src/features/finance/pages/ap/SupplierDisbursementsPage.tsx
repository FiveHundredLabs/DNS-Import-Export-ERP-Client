import { isCashOrBankAccount } from '../../cashBankAccounts';
import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { Select } from '../../../../components/ui/select';
import { useEffect, useRef, useState, type FormEvent } from "react";
import Decimal from "decimal.js";
import { useLocation, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { extractErrorMessage } from "../../../../api/client";
import { useAccounts } from "../../../../api/finance";
import { purchaseOrdersApi } from "../../../../api/purchase-orders/purchase-orders.api";
import {
  supplierPaymentKeys,
  supplierPaymentsApi,
  useAvailableAdvances,
  useCreateSupplierPayment,
  useSupplierPayments,
} from "../../../../api/supplier-payments";
import type { SupplierPaymentMethod } from "../../../../api/supplier-payments/supplier-payments.types";
import { useDebounce } from "../../../../hooks/useDebounce";
import { PartyPicker, SupplierPartyPicker } from "../../components/PartyPicker";
import { PageHeader } from "../../../../components/common/PageHeader";
import { PaginationControls } from "../../../../components/common/PaginationControls";
import { Button } from "../../../../components/ui/button";
import { Badge } from "../../../../components/ui/badge";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { Input } from "../../../../components/ui/input";
import { useAuth } from "../../../../hooks/useAuth";
import { formatCurrency, formatDate } from "../../../../utils/formatters";
import { FinanceLink } from "../../components/FinanceLink";

const billPageSize = 10;
const selectClass = "min-w-0 rounded-md border bg-background p-2";
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Colombo" }).format(
    new Date(),
  );
const money = (amount: string | number) => formatCurrency(Number(amount));

export function SupplierBillSettlementPage({
  embedded = false,
}: { embedded?: boolean } = {}) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const supplierId = params.get("supplierId") ?? "";
  function setSupplierId(id: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (id) next.set("supplierId", id);
      else next.delete("supplierId");
      next.delete("advanceId");
      return next;
    }, { replace: true, state: location.state });
  }
  return (
    <div className="space-y-4">
      {!embedded && (
        <PageHeader
          title="Supplier Bill Settlement"
          breadcrumbs={[
            { label: "Finance", href: "/finance" },
            { label: "Expense & Payables", href: "/finance/expense" },
          ]}
          actions={
            <FinanceLink variant="outline" to="/finance/expense?tab=advances">
              Supplier advances
            </FinanceLink>
          }
        />
      )}
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-full max-w-sm min-w-0 sm:w-80">
          <SupplierPartyPicker label="Filter by supplier" id={supplierId} onChange={setSupplierId} />
        </div>
        {supplierId && (
          <Button type="button" variant="outline" onClick={() => setSupplierId("")}>
            Clear filter
          </Button>
        )}
      </div>
      <BillWorkspace
        key={`${supplierId}:${params.get("advanceId") ?? ""}`}
        supplierId={supplierId}
        initialAdvance={params.get("advanceId") ?? ""}
      />
    </div>
  );
}

function BillWorkspace({
  supplierId,
  initialAdvance,
}: {
  supplierId: string;
  initialAdvance: string;
}) {
  const { hasPermission } = useAuth();
  const canAllocate = hasPermission("finance:voucher_approve");
  const [mode, setMode] = useState<"PAY" | "ADVANCE" | "EXISTING">(
    initialAdvance && canAllocate ? "ADVANCE" : "PAY",
  );
  const [paymentId, setPaymentId] = useState(initialAdvance);
  const [page, setPage] = useState(1);
  const [allocations, setAllocations] = useState<
    Record<string, { amount: string; label: string; supplierId: string; supplierName: string; balance: string }>
  >({});
  const [message, setMessage] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const reviewForm = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (reviewOpen) reviewForm.current?.focus();
  }, [reviewOpen]);
  const request = useRef<{ key: string; id: string } | null>(null);
  const queryClient = useQueryClient();
  const bills = useQuery({
    queryKey: [...supplierPaymentKeys.all, "bills", supplierId, page],
    queryFn: ({ signal }) =>
      supplierPaymentsApi.listBills(supplierId || undefined, page, signal),
  });
  const selected = Object.entries(allocations).filter(([, line]) => Number(line.amount) > 0);
  const paymentSupplier = selected[0]?.[1];
  const paymentSupplierId = paymentSupplier?.supplierId;
  const advances = useAvailableAdvances(
    reviewOpen && mode === "ADVANCE" ? paymentSupplierId : undefined,
  );
  const existing = useSupplierPayments({
    supplierId: paymentSupplierId,
    unallocatedOnly: true,
    limit: 100,
  }, reviewOpen && Boolean(paymentSupplierId));
  const invalidAllocation = selected.some(([, line]) => new Decimal(line.amount).gt(line.balance));
  const total = selected.reduce(
    (sum, [, line]) => sum.add(line.amount),
    new Decimal(0),
  );
  const selectedExisting = existing.data?.data.find(
    (payment) => payment.id === paymentId,
  );
  const selectedAdvance = advances.data?.find(
    (payment) => payment.id === paymentId,
  );
  const blocked =
    mode !== "EXISTING" && (existing.data?.meta.total ?? 0) > 0;
  const amountMismatch =
    (mode === "EXISTING" &&
      (!selectedExisting || !total.eq(selectedExisting.amount))) ||
    (mode === "ADVANCE" &&
      (!selectedAdvance || total.gt(selectedAdvance.remainingAmount)));

  const mutation = useMutation({
    mutationFn: async (fields: {
      date: string;
      accountId: string;
      method: SupplierPaymentMethod;
      reference: string;
    }) => {
      const payload = {
        supplierId: paymentSupplierId!,
        allocations: selected.map(([grnId, line]) => ({
          grnId,
          amount: Number(line.amount),
        })),
      };
      const key = JSON.stringify({ ...payload, mode, paymentId, ...fields });
      if (request.current?.key !== key)
        request.current = { key, id: crypto.randomUUID() };
      if (mode === "EXISTING") {
        const payment = await supplierPaymentsApi.allocateExistingPayment(
          paymentId,
          payload,
        );
        return `Allocated existing payment ${payment.paymentNumber}.`;
      }
      if (mode === "ADVANCE") {
        const journal = await supplierPaymentsApi.applyAdvance(paymentId, {
          ...payload,
          operationId: request.current.id,
          postingDate: fields.date,
        });
        return `Advance applied in journal ${journal.entryNumber}.`;
      }
      const payment = await supplierPaymentsApi.settleBills({
        ...payload,
        operationId: request.current.id,
        disbursementAccountId: fields.accountId,
        paymentDate: fields.date,
        paymentMethod: fields.method,
        reference: fields.reference || undefined,
      });
      return `Supplier payment ${payment.paymentNumber} posted.`;
    },
    onSuccess: async (result) => {
      setMessage(result);
      setAllocations({});
      setReviewOpen(false);
      setPage(1);
      setMode("PAY");
      setPaymentId("");
      request.current = null;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: supplierPaymentKeys.all }),
        queryClient.invalidateQueries({ queryKey: ["finance"] }),
        queryClient.invalidateQueries({ queryKey: ["grns"] }),
      ]);
    },
  });

  function closeReview() {
    if (mutation.isPending) return;
    setReviewOpen(false);
    reviewButton.current?.focus();
  }

  function removeAllocation(id: string) {
    setAllocations((previous) => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
    if (selected.length === 1) closeReview();
    else reviewForm.current?.focus();
  }

  const cannotPost = !selected.length || invalidAllocation || amountMismatch ||
    blocked || mutation.isPending || existing.isPending || existing.isError;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (cannotPost) return;
    const fields = new FormData(event.currentTarget);
    mutation.mutate({
      date: String(fields.get("date") ?? ""),
      accountId: String(fields.get("account") ?? ""),
      method: String(
        fields.get("method") ?? "BANK_TRANSFER",
      ) as SupplierPaymentMethod,
      reference: String(fields.get("reference") ?? "").trim(),
    });
  }

  return (
    <div className="space-y-5">
      <section aria-labelledby="unpaid-bills-heading" className="space-y-3">
        <div>
          <h2 id="unpaid-bills-heading" className="font-semibold">Unpaid supplier bills</h2>
          <p className="text-sm text-muted-foreground">
            Enter an amount in the Allocate column, then review the payment. You can pay several bills from the same supplier together.
          </p>
          {initialAdvance && <p className="mt-1 text-sm font-medium text-primary">Choose how much of the selected advance to apply to each bill.</p>}
        </div>
        <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 shadow-sm">
          <div className="min-w-0 text-sm" aria-live="polite">
            {paymentSupplier ? (
              <>
                <strong>{paymentSupplier.supplierName}</strong>
                <span className="block text-muted-foreground">{selected.length} {selected.length === 1 ? "bill" : "bills"} selected · {money(total.toString())}</span>
              </>
            ) : <span className="text-muted-foreground">No bills selected</span>}
            {paymentSupplier && !supplierId && <span className="block text-xs text-muted-foreground">Clear amounts to pay a different supplier.</span>}
            {invalidAllocation && <p className="text-destructive">An allocation exceeds the outstanding balance.</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {!!selected.length && (
              <Button type="button" variant="ghost" onClick={() => setAllocations({})}>Clear amounts</Button>
            )}
            <Button
              ref={reviewButton}
              type="button"
              disabled={!selected.length || invalidAllocation}
              onClick={() => { mutation.reset(); setReviewOpen(true); }}
            >
              {initialAdvance ? "Review advance allocation" : "Review payment"}
            </Button>
          </div>
        </div>
        {bills.isPending && (
          <p role="status" className="text-sm text-muted-foreground">
            Loading supplier bills…
          </p>
        )}
        {bills.isError && (
          <p role="alert" className="text-sm text-destructive">
            {extractErrorMessage(bills.error)}{" "}
            <Button
              type="button"
              variant="outline"
              onClick={() => void bills.refetch()}
            >
              Retry
            </Button>
          </p>
        )}
        {bills.data?.items.length === 0 && (
          <FinanceEmptyState title="No unpaid bills">{supplierId ? "This supplier has no outstanding posted bills. Clear the filter to see other suppliers." : "Posted supplier bills with an outstanding balance will appear here."}</FinanceEmptyState>
        )}
        {!!bills.data?.items.length && (
          <div className="overflow-x-auto rounded-lg border">
            <table className="finance-records w-full text-left text-sm">
              <thead className="bg-muted/50">
                <tr>
                  {[
                    "Bill / GRN",
                    "Date",
                    "Bill total",
                    "Advance applied",
                    "Paid",
                    "Supplier credits",
                    "Outstanding",
                    "Allocate (LKR)",
                  ].map((label) => (
                    <th scope="col" key={label} className="whitespace-nowrap px-3 py-2.5">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bills.data.items.map((bill) => {
                  const hasBalance = Number(bill.balance) > 0;
                  const hasPayment = Number(bill.paid) > 0;
                  const hasOffset = Number(bill.advances) > 0 || Number(bill.credits) > 0;
                  const partiallySettled = hasPayment || hasOffset;
                  const status = hasBalance
                    ? hasPayment ? "Partially paid" : hasOffset ? "Partially settled" : "Unpaid"
                    : Number(bill.paid) >= Number(bill.amount) ? "Paid" : "Settled";

                  return (
                    <tr key={bill.id} className={`border-t ${hasBalance ? "bg-white" : "bg-slate-50"}`}>
                      <td data-label="Bill / GRN" className="px-3 py-2.5">
                        <div className="font-semibold">{bill.grnNumber}</div>
                        <div className="text-xs text-muted-foreground">{bill.supplierName}</div>
                        {bill.supplierInvoiceNumber && <div className="text-xs text-muted-foreground">{bill.supplierInvoiceNumber}</div>}
                        <Badge variant={hasBalance ? (partiallySettled ? "warning" : "outline") : "success"} className="mt-1">
                          {status}
                        </Badge>
                      </td>
                      <td data-label="Date" className="whitespace-nowrap px-3 py-2.5">{formatDate(bill.receivedDate)}</td>
                      <td data-label="Bill total" className="whitespace-nowrap px-3 py-2.5 font-medium tabular-nums">{money(bill.amount)}</td>
                      <td data-label="Advance applied" className="whitespace-nowrap px-3 py-2.5 tabular-nums text-muted-foreground">{money(bill.advances)}</td>
                      <td data-label="Paid" className={`whitespace-nowrap px-3 py-2.5 tabular-nums ${hasPayment ? "font-semibold text-emerald-700" : "text-muted-foreground"}`}>{money(bill.paid)}</td>
                      <td data-label="Supplier credits" className="whitespace-nowrap px-3 py-2.5 tabular-nums text-muted-foreground">{money(bill.credits)}</td>
                      <td data-label="Outstanding" className={`whitespace-nowrap px-3 py-2.5 tabular-nums ${hasBalance ? "font-semibold text-amber-800" : "text-muted-foreground"}`}>{money(bill.balance)}</td>
                      <td data-label="Allocate (LKR)" className="px-3 py-2.5">
                        {hasBalance ? (
                          <Input
                            type="number"
                            min="0"
                            step="0.0001"
                            max={bill.balance}
                            aria-label={`Allocation for ${bill.grnNumber}`}
                            disabled={Boolean(paymentSupplierId && paymentSupplierId !== bill.supplierId)}
                            aria-invalid={Number(allocations[bill.id]?.amount) > Number(bill.balance) || undefined}
                            value={allocations[bill.id]?.amount ?? ""}
                            onChange={(event) => {
                              const amount = event.target.value;
                              setAllocations((values) => ({
                                ...values,
                                [bill.id]: { amount, label: bill.grnNumber, supplierId: bill.supplierId, supplierName: bill.supplierName, balance: bill.balance },
                              }));
                            }}
                          />
                        ) : <span className="text-xs text-muted-foreground">No balance</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {bills.data && (
          <PaginationControls
            currentPage={page}
            totalItems={bills.data.meta.total}
            pageSize={billPageSize}
            onPageChange={setPage}
            label="bills"
          />
        )}
        {message && <p role="status" className="rounded-lg border px-3 py-2 text-sm font-medium text-emerald-700">{message}</p>}
      </section>
      <PaymentHistory supplierId={supplierId || undefined} advancesOnly={false} />
      <Dialog
        open={reviewOpen}
        onOpenChange={(open) => { if (!open) closeReview(); }}
        size="2xl"
        ariaLabelledBy="payment-review-title"
      >
        <form ref={reviewForm} tabIndex={-1} onSubmit={submit} aria-labelledby="payment-review-title" className="space-y-3"
          onKeyDown={(event) => {
            if (event.key !== "Tab" || event.defaultPrevented) return;
            const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
              'button:not(:disabled), input:not(:disabled), [role="combobox"][tabindex="0"]',
            )).filter((control) => control.getClientRects().length);
            const first = controls[0];
            const last = controls[controls.length - 1];
            const target = event.shiftKey
              ? (document.activeElement === first || document.activeElement === reviewForm.current ? last : undefined)
              : (document.activeElement === last ? first : undefined);
            if (target) {
              event.preventDefault();
              target.focus();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle id="payment-review-title">Review supplier payment</DialogTitle>
            <DialogDescription>{paymentSupplier?.supplierName} · {money(total.toString())} to allocate</DialogDescription>
          </DialogHeader>
          <ul className="max-h-36 divide-y overflow-y-auto rounded-md border text-sm">
            {selected.map(([id, line]) => (
              <li key={id} className="flex flex-wrap items-center gap-2 px-3 py-1">
                <span className="mr-auto">{line.label}</span>
                <strong>{money(line.amount)}</strong>
                <Button type="button" variant="ghost" size="sm" disabled={mutation.isPending} onClick={() => removeAllocation(id)} aria-label={`Remove ${line.label}`}>Remove</Button>
              </li>
            ))}
          </ul>
          <fieldset disabled={mutation.isPending} className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <label className="grid gap-1 text-sm">
                Allocation type
                <Select
                  className={selectClass}
                  value={mode}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (
                      next === "PAY" ||
                      next === "ADVANCE" ||
                      next === "EXISTING"
                    ) {
                      setMode(next);
                      setPaymentId("");
                      setMessage("");
                      mutation.reset();
                    }
                  }}
                >
                  <option value="PAY">New supplier payment</option>
                  {canAllocate && <option value="ADVANCE">Apply an advance</option>}
                  {canAllocate && (
                    <option value="EXISTING">Apply a previously recorded payment</option>
                  )}
                </Select>
              </label>
              {mode === "ADVANCE" && (
                <label className="grid gap-1 text-sm">
                  Supplier advance
                  <Select
                    className={selectClass}
                    value={paymentId}
                    onChange={(event) => setPaymentId(event.target.value)}
                    required
                  >
                    <option value="">Select an advance</option>
                    {advances.data?.map((advance) => (
                      <option key={advance.id} value={advance.id}>
                        {advance.paymentNumber} · {money(advance.remainingAmount)}{" "}
                        available
                      </option>
                    ))}
                  </Select>
                </label>
              )}
              {mode === "EXISTING" && (
                <label className="grid gap-1 text-sm">
                  Previously recorded payment
                  <Select
                    className={selectClass}
                    value={paymentId}
                    onChange={(event) => setPaymentId(event.target.value)}
                    required
                  >
                    <option value="">Select a payment</option>
                    {existing.data?.data.map((payment) => (
                      <option key={payment.id} value={payment.id}>
                        {payment.paymentNumber} · {money(payment.amount)}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
              {mode !== "EXISTING" && (
                <label className="grid gap-1 text-sm">
                  Posting date
                  <Input name="date" type="date" defaultValue={today()} required />
                </label>
              )}
            </div>
            {mode === "PAY" && <PaymentFields />}
            {existing.isPending && <p role="status" className="text-sm text-muted-foreground">Checking for previously recorded payments…</p>}
            {blocked && (
              <p role="alert" className="text-sm text-amber-800">
                {canAllocate
                  ? "This supplier has a payment waiting to be linked. Choose Apply a previously recorded payment to use it."
                  : "This supplier has a payment waiting to be linked. Ask a Finance approver to link it before posting a new settlement."}
              </p>
            )}
            {mode === "ADVANCE" && advances.isError && (
              <p role="alert" className="text-sm text-destructive">
                {extractErrorMessage(advances.error)}{" "}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void advances.refetch()}
                >
                  Retry
                </Button>
              </p>
            )}
            {existing.isError && (
              <p role="alert" className="text-sm text-destructive">
                {extractErrorMessage(existing.error)}{" "}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void existing.refetch()}
                >
                  Retry
                </Button>
              </p>
            )}
            {mode === "EXISTING" && selectedExisting && (
              <p className="text-sm">Allocate the full amount of {money(selectedExisting.amount)}. The original payment already posted to the ledger.</p>
            )}
            {mode === "ADVANCE" && selectedAdvance && total.gt(selectedAdvance.remainingAmount) && (
              <p role="alert" className="text-sm text-destructive">The amount exceeds the available advance.</p>
            )}
          </fieldset>
          {mutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              {extractErrorMessage(mutation.error) || "Could not allocate the supplier payment."}
            </p>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={mutation.isPending} onClick={closeReview}>Back to bills</Button>
            <Button type="submit" variant={mode === "PAY" ? "success" : "default"} shortcut={['Ctrl', 'Enter']} shortcutLabel={mode === "PAY" ? "Post payment" : mode === "ADVANCE" ? "Apply advance" : "Save allocations"} disabled={cannotPost}>
              {mutation.isPending ? "Saving…" : mode === "PAY" ? "Post payment" : mode === "ADVANCE" ? "Apply advance" : "Save allocations"}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}

export function SupplierAdvancesPage({ embedded = false }: { embedded?: boolean } = {}) {
  const [supplierId, setSupplierId] = useState("");
  return (
    <div className="space-y-4">
      {!embedded && <PageHeader
        title="Supplier Advances"
        breadcrumbs={[
          { label: "Finance", href: "/finance" },
          { label: "Expense & Payables", href: "/finance/expense" },
        ]}
        actions={
          <FinanceLink variant="outline" to="/finance/expense?tab=bills">
            Supplier bill settlement
          </FinanceLink>
        }
      />}
      <section className="finance-entry-panel space-y-4" aria-labelledby="new-supplier-advance">
        <div>
          <h2 id="new-supplier-advance" className="font-semibold">Record a supplier advance</h2>
          {!supplierId && <p className="text-sm text-muted-foreground">Select the supplier you are paying to open the advance form.</p>}
        </div>
        <SupplierPicker supplierId={supplierId} onChange={setSupplierId} />
        {supplierId && <NewAdvance key={supplierId} supplierId={supplierId} />}
      </section>
      <PaymentHistory key={supplierId || "all-suppliers"} supplierId={supplierId || undefined} advancesOnly />

    </div>
  );
}

function NewAdvance({ supplierId }: { supplierId: string }) {
  const [purchaseOrderId, setPurchaseOrderId] = useState("");
  const [posted, setPosted] = useState("");
  const request = useRef<{ key: string; id: string } | null>(null);
  const createAdvance = useCreateSupplierPayment();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (createAdvance.isPending || posted) return;
    const values = new FormData(event.currentTarget);
    const get = (name: string) => String(values.get(name) ?? "").trim();
    try {
      const payload = {
        supplierId,
        paymentType: "ADVANCE" as const,
        amount: Number(get("amount")),
        disbursementAccountId: get("account"),
        paymentDate: get("date"),
        purchaseOrderId: purchaseOrderId || undefined,
        paymentMethod: get("method") as SupplierPaymentMethod,
        reference: get("reference") || undefined,
      };
      const key = JSON.stringify(payload);
      if (request.current?.key !== key)
        request.current = { key, id: crypto.randomUUID() };
      const result = await createAdvance.mutateAsync({
        ...payload,
        operationId: request.current.id,
      });
      request.current = null;
      setPosted(result.paymentNumber);
    } catch {
      // The mutation retains its server error and the form preserves entered values.
    }
  }
  if (posted) {
    return (
      <div
        role="status"
        className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-4"
      >
        <p>
          Advance <strong>{posted}</strong> posted.
        </p>
        <Button onClick={() => { setPurchaseOrderId(""); setPosted(""); }}>New advance</Button>
      </div>
    );
  }
  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="space-y-3 border-t pt-4"
    >
      <h2 className="font-semibold">Record an advance</h2>
      <fieldset disabled={createAdvance.isPending} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">
            Amount (LKR)
            <Input
              name="amount"
              type="number"
              min="0.0001"
              step="0.0001"
              required
            />
          </label>
          <label className="grid gap-1 text-sm">
            Payment date
            <Input name="date" type="date" defaultValue={today()} required />
          </label>
          <div className="col-span-full max-w-lg">
            <AdvancePurchaseOrderPicker supplierId={supplierId} onChange={setPurchaseOrderId} />
          </div>
        </div>
        <PaymentFields />
        {createAdvance.isError && (
          <p role="alert" className="text-sm text-destructive">
            {extractErrorMessage(createAdvance.error) ||
              "Could not record the advance."}
          </p>
        )}
        <Button type="submit" variant="success" shortcut={['Ctrl', 'Enter']} shortcutLabel="Post supplier advance" disabled={createAdvance.isPending}>
          {createAdvance.isPending ? "Posting…" : "Post supplier advance"}
        </Button>
      </fieldset>
    </form>
  );
}

function AdvancePurchaseOrderPicker({ supplierId, onChange }: {
  supplierId: string;
  onChange: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<{ id: string; name: string }>();
  const term = useDebounce(search.trim(), 250);
  const purchaseOrders = useQuery({
    queryKey: ["purchase-orders", "finance-advance", supplierId, term],
    queryFn: ({ signal }) => purchaseOrdersApi.list({ supplierId, limit: 20, search: term || undefined }, signal),
  });
  return (
    <div className="space-y-1">
      <PartyPicker label="Related purchase order (optional)" placeholder="Search by PO number"
        search={search} selected={selected}
        loading={purchaseOrders.isPending || term !== search.trim()}
        failed={purchaseOrders.isError}
        errorMessage="Could not load purchase orders."
        emptyMessage={term ? "No purchase orders match this search." : "This supplier has no purchase orders."}
        options={(purchaseOrders.data?.data ?? []).map((order) => ({
          id: order.id, name: order.poNumber,
        }))}
        onSearch={(value) => { setSearch(value); setSelected(undefined); onChange(""); }}
        onSelect={(order) => { setSelected(order); setSearch(""); onChange(order.id); }}
      />
      <p className="text-xs text-muted-foreground">
        {selected ? "This advance will be linked to the selected purchase order." : "Leave blank to record a general advance for this supplier."}
      </p>
      {purchaseOrders.isError && <Button type="button" size="sm" variant="outline" onClick={() => void purchaseOrders.refetch()}>Retry purchase orders</Button>}
    </div>
  );
}

function SupplierPicker({
  supplierId,
  onChange,
}: {
  supplierId: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="max-w-lg">
      <SupplierPartyPicker label="Supplier" id={supplierId} onChange={onChange} />
    </div>
  );
}

function PaymentFields() {
  const accounts = useAccounts({
    isActive: true,
    rootClass: "ASSET",
    limit: 100,
  });
  const banks = accounts.data?.filter(isCashOrBankAccount);
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="grid gap-1 text-sm">
        Cash or bank account
        <Select className={selectClass} name="account" placeholder="Select account" required>
          {banks?.map((account) => (
            <option key={account.id} value={account.id}>
              {account.code} · {account.name}
            </option>
          ))}
        </Select>
      </label>
      <label className="grid gap-1 text-sm">
        Payment method
        <Select
          className={selectClass}
          name="method"
          defaultValue="BANK_TRANSFER"
        >
          <option value="BANK_TRANSFER">Bank transfer</option>
          <option value="CASH">Cash</option>
          <option value="CHEQUE">Cheque</option>
        </Select>
      </label>
      <label className="grid gap-1 text-sm">
        Reference
        <Input name="reference" maxLength={100} />
      </label>
      {accounts.isError && (
        <p role="alert" className="text-sm text-destructive">
          {extractErrorMessage(accounts.error)}{" "}
          <Button
            type="button"
            variant="outline"
            onClick={() => void accounts.refetch()}
          >
            Retry
          </Button>
        </p>
      )}
    </div>
  );
}

function PaymentHistory({
  supplierId,
  advancesOnly,
}: {
  supplierId?: string;
  advancesOnly: boolean;
}) {
  const { hasPermission } = useAuth();
  const [page, setPage] = useState(1);
  const payments = useSupplierPayments({
    supplierId,
    isAdvance: advancesOnly,
    page,
    limit: 20,
  });
  return (
    <section className="space-y-3">
      <h2 className="font-semibold">
        {advancesOnly ? "Advance registry" : "Supplier payment history"}
      </h2>
      {payments.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading payments…
        </p>
      )}
      {payments.isError && (
        <p role="alert" className="text-sm text-destructive">
          {extractErrorMessage(payments.error)}{" "}
          <Button
            type="button"
            variant="outline"
            onClick={() => void payments.refetch()}
          >
            Retry
          </Button>
        </p>
      )}
      {payments.data?.data.length === 0 && (
        <FinanceEmptyState title={advancesOnly ? "No supplier advances recorded" : "No supplier payments found"}>
          {advancesOnly ? "Posted advances appear here with the balance available to apply to bills." : "Settlements recorded in this view will appear here."}
        </FinanceEmptyState>
      )}
      {payments.data?.data.map((payment) => (
        <div
          key={payment.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded border bg-card p-3 text-sm"
        >
          <div>
            <strong>{payment.paymentNumber}</strong> · {payment.supplier?.name}{" "}
            · {formatDate(payment.paymentDate)}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span>{money(payment.amount)}</span>
            {advancesOnly && (
              payment.status === "REVERSED" ? <Badge variant="destructive">Reversed</Badge>
                : Number(payment.remainingAmount) > 0
                  ? <Badge variant="success">{money(payment.remainingAmount)} available</Badge>
                  : <Badge variant="outline">Fully applied</Badge>
            )}
            {advancesOnly &&
              hasPermission("finance:voucher_approve") &&
              Number(payment.remainingAmount) > 0 &&
              payment.status !== "REVERSED" && (
                <FinanceLink
                  variant="outline"
                  to={`/finance/expense?${new URLSearchParams({ tab: "bills", supplierId: payment.supplierId, advanceId: payment.id })}`}
                >
                  Apply to bill
                </FinanceLink>
              )}
          </div>
        </div>
      ))}
      {payments.data && payments.data.meta.total > 0 && (
        <PaginationControls
          currentPage={page}
          totalItems={payments.data.meta.total}
          pageSize={20}
          onPageChange={setPage}
          label="payments"
        />
      )}
    </section>
  );
}
