import { Select } from '../../../../components/ui/select';
import { useRef, useState, type FormEvent } from "react";
import Decimal from "decimal.js";
import { useSearchParams } from "react-router-dom";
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
import {
  useSupplier,
  useSuppliers,
} from "../../../../api/suppliers/suppliers.hooks";
import { PageHeader } from "../../../../components/common/PageHeader";
import { PaginationControls } from "../../../../components/common/PaginationControls";
import { Button } from "../../../../components/ui/button";
import { Input } from "../../../../components/ui/input";
import { useAuth } from "../../../../hooks/useAuth";
import { formatCurrency, formatDate } from "../../../../utils/formatters";
import { FinanceLink } from "../../components/FinanceLink";

const selectClass = "min-w-0 rounded-md border bg-background p-2";
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Colombo" }).format(
    new Date(),
  );
const money = (amount: string | number) => formatCurrency(Number(amount));

export function SupplierBillSettlementPage({
  embedded = false,
}: { embedded?: boolean } = {}) {
  const [params] = useSearchParams();
  const [supplierId, setSupplierId] = useState(params.get("supplierId") ?? "");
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
            <FinanceLink variant="outline" to="/finance/ap/advances">
              Supplier advances
            </FinanceLink>
          }
        />
      )}
      <SupplierPicker supplierId={supplierId} onChange={setSupplierId} />
      {supplierId && (
        <BillWorkspace
          key={supplierId}
          supplierId={supplierId}
          initialAdvance={
            supplierId === params.get("supplierId")
              ? (params.get("advanceId") ?? "")
              : ""
          }
        />
      )}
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
    Record<string, { amount: string; label: string }>
  >({});
  const [message, setMessage] = useState("");
  const request = useRef<{ key: string; id: string } | null>(null);
  const queryClient = useQueryClient();
  const bills = useQuery({
    queryKey: [...supplierPaymentKeys.all, "bills", supplierId, page],
    queryFn: ({ signal }) =>
      supplierPaymentsApi.listBills(supplierId, page, signal),
  });
  const advances = useAvailableAdvances(
    mode === "ADVANCE" ? supplierId : undefined,
  );
  const existing = useSupplierPayments({
    supplierId,
    unallocatedOnly: true,
    limit: 100,
  });
  const selected = Object.entries(allocations).filter(
    ([, line]) => Number(line.amount) > 0,
  );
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
    mode !== "EXISTING" && (bills.data?.unallocatedCount ?? 0) > 0;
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
        supplierId,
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
      setPaymentId("");
      request.current = null;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: supplierPaymentKeys.all }),
        queryClient.invalidateQueries({ queryKey: ["finance"] }),
        queryClient.invalidateQueries({ queryKey: ["grns"] }),
      ]);
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected.length || amountMismatch || blocked || mutation.isPending)
      return;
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
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={mutation.isPending} className="space-y-4">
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
                <option value="EXISTING">Allocate an existing payment</option>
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
        {blocked && (
          <p role="alert" className="text-sm text-amber-800">
            This supplier has previously recorded payments without bill links.
            Allocate those payments before making a new settlement.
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
        {mode === "EXISTING" && existing.isError && (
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
          <p className="text-sm text-muted-foreground">
            No capitalized bills found for this supplier.
          </p>
        )}
        {!!bills.data?.items.length && (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50">
                <tr>
                  {[
                    "Bill / GRN",
                    "Date",
                    "Payable amount",
                    "Advances",
                    "Paid",
                    "Supplier credits",
                    "Outstanding",
                    "Allocate (LKR)",
                  ].map((label) => (
                    <th key={label} className="whitespace-nowrap p-3">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bills.data.items.map((bill) => (
                  <tr key={bill.id} className="border-t">
                    <td className="p-3">
                      <div className="font-medium">{bill.grnNumber}</div>
                      <div className="text-xs text-muted-foreground">
                        {bill.supplierInvoiceNumber}
                      </div>
                    </td>
                    <td className="whitespace-nowrap p-3">
                      {formatDate(bill.receivedDate)}
                    </td>
                    {[
                      bill.amount,
                      bill.advances,
                      bill.paid,
                      bill.credits,
                      bill.balance,
                    ].map((amount, index) => (
                      <td key={index} className="whitespace-nowrap p-3">
                        {money(amount)}
                      </td>
                    ))}
                    <td className="p-3">
                      <Input
                        type="number"
                        min="0"
                        step="0.0001"
                        max={bill.balance}
                        aria-label={`Allocation for ${bill.grnNumber}`}
                        disabled={Number(bill.balance) <= 0 || blocked}
                        value={allocations[bill.id]?.amount ?? ""}
                        onChange={(event) => {
                          const amount = event.target.value;
                          setAllocations((values) => ({
                            ...values,
                            [bill.id]: { amount, label: bill.grnNumber },
                          }));
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {bills.data && (
          <PaginationControls
            currentPage={page}
            totalItems={bills.data.meta.total}
            pageSize={20}
            onPageChange={setPage}
            label="bills"
          />
        )}
        {!!selected.length && (
          <ul className="space-y-1 text-sm">
            {selected.map(([id, line]) => (
              <li key={id} className="flex items-center gap-2">
                {line.label} · {money(line.amount)}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setAllocations((previous) => {
                      const next = { ...previous };
                      delete next[id];
                      return next;
                    })
                  }
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
        {mode === "EXISTING" && selectedExisting && (
          <p className="text-sm">
            Allocate the full existing payment of{" "}
            {money(selectedExisting.amount)}. This updates bill balances without
            another cash posting.
          </p>
        )}
        <Button
          type="submit"
          disabled={
            !selected.length ||
            amountMismatch ||
            blocked ||
            mutation.isPending ||
            bills.isError
          }
        >
          {mutation.isPending
            ? "Saving…"
            : `${mode === "PAY" ? "Post payment" : mode === "ADVANCE" ? "Apply advance" : "Save allocations"} · ${money(total.toFixed(4))}`}
        </Button>
        {mutation.isError && (
          <p role="alert" className="text-sm text-destructive">
            {extractErrorMessage(mutation.error) ||
              "Could not allocate the supplier payment."}
          </p>
        )}
        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}
      </fieldset>
      <PaymentHistory supplierId={supplierId} advancesOnly={false} />
    </form>
  );
}

export function SupplierAdvancesPage() {
  const [supplierId, setSupplierId] = useState("");
  return (
    <div className="space-y-4">
      <PageHeader
        title="Supplier Advances"
        breadcrumbs={[
          { label: "Finance", href: "/finance" },
          { label: "Expense & Payables", href: "/finance/expense" },
        ]}
        actions={
          <FinanceLink variant="outline" to="/finance/ap/payments/new">
            Supplier bill settlement
          </FinanceLink>
        }
      />
      <SupplierPicker supplierId={supplierId} onChange={setSupplierId} />
      {supplierId && <NewAdvance key={supplierId} supplierId={supplierId} />}
      <PaymentHistory
        key={supplierId}
        supplierId={supplierId || undefined}
        advancesOnly
      />
    </div>
  );
}

function NewAdvance({ supplierId }: { supplierId: string }) {
  const [poSearch, setPoSearch] = useState("");
  const [posted, setPosted] = useState("");
  const purchaseOrders = useQuery({
    queryKey: ["purchase-orders", "finance-advance", supplierId, poSearch],
    queryFn: ({ signal }) =>
      purchaseOrdersApi.list(
        { supplierId, limit: 30, search: poSearch.trim() || undefined },
        signal,
      ),
  });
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
        purchaseOrderId: get("purchaseOrder") === "GENERAL" ? undefined : get("purchaseOrder") || undefined,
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
        <Button onClick={() => setPosted("")}>New advance</Button>
      </div>
    );
  }
  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="space-y-3 rounded-lg border bg-card p-4"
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
          <label className="grid gap-1 text-sm">
            Search purchase orders
            <Input
              value={poSearch}
              onChange={(event) => setPoSearch(event.target.value)}
            />
          </label>
          <label className="grid gap-1 text-sm">
            Related purchase order
            <Select name="purchaseOrder" className={selectClass} defaultValue="GENERAL">
              <option value="GENERAL">General supplier advance</option>
              {purchaseOrders.data?.data.map((order) => (
                <option key={order.id} value={order.id}>
                  {order.poNumber}
                </option>
              ))}
            </Select>
          </label>
        </div>
        {purchaseOrders.isError && (
          <p role="alert" className="text-sm text-destructive">
            {extractErrorMessage(purchaseOrders.error)}{" "}
            <Button
              type="button"
              variant="outline"
              onClick={() => void purchaseOrders.refetch()}
            >
              Retry orders
            </Button>
          </p>
        )}
        <PaymentFields />
        {createAdvance.isError && (
          <p role="alert" className="text-sm text-destructive">
            {extractErrorMessage(createAdvance.error) ||
              "Could not record the advance."}
          </p>
        )}
        <Button type="submit" disabled={createAdvance.isPending}>
          {createAdvance.isPending ? "Posting…" : "Post supplier advance"}
        </Button>
      </fieldset>
    </form>
  );
}

function SupplierPicker({
  supplierId,
  onChange,
}: {
  supplierId: string;
  onChange: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const suppliers = useSuppliers({
    search: search.trim() || undefined,
    status: "ACTIVE",
    limit: 30,
  });
  const selected = useSupplier(supplierId || undefined);
  return (
    <section
      aria-label="Choose supplier"
      className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2"
    >
      <label className="grid gap-1 text-sm">
        Search suppliers
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Supplier name or code"
        />
      </label>
      <label className="grid gap-1 text-sm">
        Supplier
        <Select
          value={supplierId}
          onChange={(event) => onChange(event.target.value)}
          className={selectClass}
        >
          <option value="">Select supplier</option>
          {selected.data &&
            !suppliers.data?.data.some(
              (item) => item.id === selected.data?.id,
            ) && <option value={selected.data.id}>{selected.data.name}</option>}
          {suppliers.data?.data.map((supplier) => (
            <option key={supplier.id} value={supplier.id}>
              {supplier.name}
            </option>
          ))}
        </Select>
      </label>
      {suppliers.isError && (
        <p role="alert" className="text-sm text-destructive">
          {extractErrorMessage(suppliers.error)}{" "}
          <Button variant="outline" onClick={() => void suppliers.refetch()}>
            Retry
          </Button>
        </p>
      )}
    </section>
  );
}

function PaymentFields() {
  const accounts = useAccounts({
    isActive: true,
    rootClass: "ASSET",
    limit: 100,
  });
  const banks = accounts.data?.filter(
    (account) =>
      account.code === "1010" ||
      account.code === "1040" ||
      (account.code !== "1018" &&
        /bank|cash/i.test(account.category?.name ?? "")),
  );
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
        <p className="text-sm text-muted-foreground">No payments found.</p>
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
              <span className="text-muted-foreground">
                {money(payment.remainingAmount)} available
              </span>
            )}
            {advancesOnly &&
              hasPermission("finance:voucher_approve") &&
              Number(payment.remainingAmount) > 0 &&
              payment.status !== "REVERSED" && (
                <FinanceLink
                  variant="outline"
                  to={`/finance/ap/payments/new?supplierId=${payment.supplierId}&advanceId=${payment.id}`}
                >
                  Apply to bill
                </FinanceLink>
              )}
          </div>
        </div>
      ))}
      {payments.data && (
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
