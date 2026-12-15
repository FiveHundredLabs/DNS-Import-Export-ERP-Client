import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { SupplierAdvancesPage, SupplierBillSettlementPage } from "../features/finance/pages/ap/SupplierDisbursementsPage";

const api = vi.hoisted(() => ({
  listBills: vi.fn(),
  settleBills: vi.fn(),
  createAdvance: vi.fn(),
  listPurchaseOrders: vi.fn(async (_params: { supplierId: string; search?: string }) => ({ data: [] as { id: string; poNumber: string }[] })),
  useSupplierPayments: vi.fn(),
}));

vi.mock("../api/supplier-payments", () => ({
  supplierPaymentKeys: { all: ["supplier-payments"] },
  supplierPaymentsApi: {
    listBills: api.listBills,
    settleBills: api.settleBills,
  },
  useAvailableAdvances: () => ({ data: [] }),
  useCreateSupplierPayment: () => ({ isPending: false, mutateAsync: api.createAdvance }),
  useSupplierPayments: api.useSupplierPayments,
}));

vi.mock("../api/suppliers/suppliers.hooks", () => ({
  useSuppliers: () => ({
    data: { data: [{ id: "supplier-1", name: "Test supplier" }, { id: "supplier-2", name: "Another supplier" }] },
  }),
  useSupplier: (id?: string) => ({
    data: id ? { id, name: id === "supplier-2" ? "Another supplier" : "Test supplier" } : undefined,
  }),
}));

vi.mock("../api/finance", () => ({
  useAccounts: () => ({
    data: [{ id: "bank-id", code: "1010", name: "Operating bank" }],
  }),
}));

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ hasPermission: () => true }),
}));

vi.mock("../api/purchase-orders/purchase-orders.api", () => ({
  purchaseOrdersApi: { list: api.listPurchaseOrders },
}));

describe("supplier advance workspace", () => {
  it("searches purchase orders for the chosen supplier and submits the selected link", async () => {
    api.useSupplierPayments.mockReturnValue({ data: { data: [], meta: { total: 0 } } });
    api.listPurchaseOrders.mockImplementation(async ({ search }) => ({
      data: search === "PO-012" ? [{ id: "po-12", poNumber: "PO-012" }] : [],
    }));
    api.createAdvance.mockResolvedValue({ paymentNumber: "ADV-001" });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><MemoryRouter><SupplierAdvancesPage embedded /></MemoryRouter></QueryClientProvider>);
    fireEvent.focus(screen.getByRole("combobox", { name: "Supplier" }));
    fireEvent.click(await screen.findByRole("option", { name: "Test supplier" }));
    const order = screen.getByRole("combobox", { name: "Related purchase order (optional)" });
    fireEvent.change(order, { target: { value: "PO-012" } });
    await screen.findByRole("option", { name: "PO-012" });
    fireEvent.keyDown(order, { key: "ArrowDown" });
    fireEvent.keyDown(order, { key: "Enter" });
    expect(api.listPurchaseOrders).toHaveBeenLastCalledWith(
      { supplierId: "supplier-1", limit: 20, search: "PO-012" }, expect.any(AbortSignal),
    );
    fireEvent.change(screen.getByRole("spinbutton", { name: "Amount (LKR)" }), { target: { value: "25" } });
    fireEvent.keyDown(screen.getByRole("combobox", { name: /cash or bank account/i }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: /operating bank/i }));
    fireEvent.click(screen.getByRole("button", { name: "Post supplier advance" }));
    await waitFor(() => expect(api.createAdvance).toHaveBeenCalledWith(expect.objectContaining({
      supplierId: "supplier-1", purchaseOrderId: "po-12", amount: 25, disbursementAccountId: "bank-id",
    })));
  });

  it("remounts the advance draft exactly once when the supplier changes", async () => {
    api.useSupplierPayments.mockReturnValue({ data: { data: [], meta: { total: 0 } } });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SupplierAdvancesPage embedded />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const picker = screen.getByRole("combobox", { name: "Supplier" });
    fireEvent.focus(picker);
    fireEvent.click(await screen.findByRole("option", { name: "Test supplier" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Amount (LKR)" }), { target: { value: "25" } });
    fireEvent.focus(picker);
    fireEvent.click(await screen.findByRole("option", { name: "Another supplier" }));
    expect(screen.getAllByRole("heading", { name: "Record an advance" })).toHaveLength(1);
    expect(screen.getAllByRole("heading", { name: "Advance registry" })).toHaveLength(1);
    expect(screen.getByRole("spinbutton", { name: "Amount (LKR)" })).toHaveValue(null);
  });
});

describe("live supplier bill settlement", () => {
  it("submits one server request with the exact supplier, bank, and GRN allocations", async () => {
    api.useSupplierPayments.mockReturnValue({
      data: { data: [], meta: { total: 0 } },
    });
    const sampleBill = {
      id: "grn-1",
      grnNumber: "SAMPLE-GRN",
      supplierId: "supplier-1",
      supplierName: "Test supplier",
      receivedDate: "2026-12-09",
      amount: "125.0000",
      advances: "0",
      paid: "10",
      credits: "0",
      balance: "115.0000",
    };
    const otherBill = {
      ...sampleBill, id: "grn-2", grnNumber: "OTHER-GRN",
      supplierId: "supplier-2", supplierName: "Another supplier",
    };
    api.listBills.mockImplementation(async (supplierId, page) => ({
      items: supplierId ? [sampleBill] : page === 1 ? [sampleBill, otherBill] : [],
      meta: { total: supplierId ? 1 : 11, page, limit: 10 },
      unallocatedCount: 0,
    }));
    api.settleBills.mockResolvedValue({ paymentNumber: "PAY-SUP-202612-0001" });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter
          initialEntries={["/finance/expense"]}
        >
          <SupplierBillSettlementPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const amount = await screen.findByLabelText("Allocation for SAMPLE-GRN");
    expect(api.listBills).toHaveBeenCalledWith(undefined, 1, expect.any(AbortSignal));
    expect(screen.getAllByText("Partially paid")).toHaveLength(2);
    fireEvent.change(amount, { target: { value: "120" } });
    expect(screen.getByRole("button", { name: "Review payment" })).toBeDisabled();
    fireEvent.change(amount, { target: { value: "70.25" } });
    expect(screen.getByLabelText("Allocation for OTHER-GRN")).toBeDisabled();
    fireEvent.click(screen.getAllByRole("button", { name: "Next page" })[0]);
    await waitFor(() => expect(api.listBills).toHaveBeenCalledWith(undefined, 2, expect.any(AbortSignal)));
    fireEvent.click(screen.getByRole("button", { name: "Review payment" }));
    expect(screen.getByRole("dialog", { name: "Review supplier payment" })).toHaveTextContent("SAMPLE-GRN");
    fireEvent.keyDown(screen.getByRole("combobox", { name: /cash or bank account/i }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: /operating bank/i }));
    fireEvent.click(screen.getByRole("button", { name: /post payment/i }));

    await waitFor(() => expect(api.settleBills).toHaveBeenCalledTimes(1));
    expect(api.settleBills).toHaveBeenCalledWith(
      expect.objectContaining({
        supplierId: "supplier-1",
        operationId: expect.any(String),
        disbursementAccountId: "bank-id",
        allocations: [{ grnId: "grn-1", amount: 70.25 }],
      }),
    );
    expect(await screen.findByText(/Supplier payment PAY-SUP-202612-0001 posted/i)).toBeDefined();
    const filter = screen.getByRole("combobox", { name: "Filter by supplier" });
    fireEvent.focus(filter);
    fireEvent.click(await screen.findByRole("option", { name: "Test supplier" }));
    await waitFor(() => expect(api.listBills).toHaveBeenCalledWith("supplier-1", 1, expect.any(AbortSignal)));
    fireEvent.click(screen.getByRole("button", { name: "Clear filter" }));
    expect(await screen.findByLabelText("Allocation for OTHER-GRN")).toBeInTheDocument();
  });
});
