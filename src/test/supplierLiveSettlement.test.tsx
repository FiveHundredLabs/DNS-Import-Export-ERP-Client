import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { SupplierBillSettlementPage } from "../features/finance/pages/ap/SupplierDisbursementsPage";

const api = vi.hoisted(() => ({
  listBills: vi.fn(),
  settleBills: vi.fn(),
  useSupplierPayments: vi.fn(),
}));

vi.mock("../api/supplier-payments", () => ({
  supplierPaymentKeys: { all: ["supplier-payments"] },
  supplierPaymentsApi: {
    listBills: api.listBills,
    settleBills: api.settleBills,
  },
  useAvailableAdvances: () => ({ data: [] }),
  useSupplierPayments: api.useSupplierPayments,
}));

vi.mock("../api/suppliers/suppliers.hooks", () => ({
  useSuppliers: () => ({
    data: { data: [{ id: "supplier-1", name: "Test supplier" }] },
  }),
  useSupplier: () => ({ data: { id: "supplier-1", name: "Test supplier" } }),
}));

vi.mock("../api/finance", () => ({
  useAccounts: () => ({
    data: [{ id: "bank-id", code: "1010", name: "Operating bank" }],
  }),
}));

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ hasPermission: () => true }),
}));

describe("live supplier bill settlement", () => {
  it("submits one server request with the exact supplier, bank, and GRN allocations", async () => {
    api.useSupplierPayments.mockReturnValue({
      data: { data: [], meta: { total: 0 } },
    });
    api.listBills.mockResolvedValue({
      items: [
        {
          id: "grn-1",
          grnNumber: "SAMPLE-GRN",
          supplierId: "supplier-1",
          receivedDate: "2026-12-09",
          amount: "115.0000",
          advances: "0",
          paid: "0",
          credits: "0",
          balance: "115.0000",
        },
      ],
      meta: { total: 1, page: 1, limit: 20 },
      unallocatedCount: 0,
    });
    api.settleBills.mockResolvedValue({ paymentNumber: "PAY-SUP-202612-0001" });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter
          initialEntries={["/finance/ap/payments/new?supplierId=supplier-1"]}
        >
          <SupplierBillSettlementPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.keyDown(screen.getByRole("combobox", { name: /cash or bank account/i }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: /operating bank/i }));
    fireEvent.change(
      await screen.findByLabelText("Allocation for SAMPLE-GRN"),
      { target: { value: "70.25" } },
    );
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
  });
});
