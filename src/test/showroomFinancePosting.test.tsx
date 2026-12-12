import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiGet, apiGetPaginated, apiPost } from '../api/client';
import { ResolveClaimModal } from '../features/warranty/ResolveClaimModal';
import { ShowroomPostingRegister } from '../features/finance/pages/journal/ShowroomPostingRegister';

vi.mock('../api/client', () => ({
  apiGet: vi.fn(),
  apiGetPaginated: vi.fn(),
  apiPost: vi.fn(),
  extractErrorMessage: (error: Error) => error.message,
}));
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ currentUser: { id: 'authorised-user' } }),
}));
vi.mock('../hooks/useProducts', () => ({
  useProducts: () => ({ products: [] }),
}));

describe('showroom Finance API handoff', () => {
  beforeEach(() => vi.resetAllMocks());

  it('verifies the approved reference, submits the physical barcode and shows the posted warranty journal', async () => {
    vi.mocked(apiGet).mockResolvedValue({ claimNumber: 'CLM-11', customer: { id: 'customer', name: 'Customer' } });
    vi.mocked(apiPost).mockResolvedValue({ replacementNoteNumber: 'RN-11', journalEntryNumber: 'JV-11' });
    render(<ResolveClaimModal claim={null} open liveReferenceOnly onOpenChange={vi.fn()} onSuccess={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Approved warranty reference'), { target: { value: 'WRC-11' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify reference' }));
    await screen.findByText('CLM-11 · Customer');
    expect(apiGet).toHaveBeenCalledWith('/pos/warranty-claims/WRC-11', expect.anything());

    fireEvent.change(screen.getByLabelText('Replacement unit barcode'), { target: { value: 'UNIT-11' } });
    const notes = screen.getByPlaceholderText(/Record technical inspection outcome/);
    fireEvent.change(notes, { target: { value: 'Replacement verified' } });
    fireEvent.submit(notes.closest('form')!);
    expect(await screen.findByText('Journal JV-11')).toBeInTheDocument();
    expect(apiPost).toHaveBeenCalledWith('/pos/warranty-claims/WRC-11/issue-replacement',
      expect.objectContaining({ replacementBarcode: 'UNIT-11', notes: 'Replacement verified' }), expect.anything());
  });

  it('reads the POS journal register and switches to warranty journal data', async () => {
    vi.mocked(apiGetPaginated).mockResolvedValue({
      data: [{ id: 'journal-1', entryNumber: 'JV-11', description: 'Posted journal', transactionDate: '2026-12-10', status: 'POSTED', lines: [] }],
      meta: { page: 1, pageSize: 20, total: 1 },
    });
    render(<QueryClientProvider client={new QueryClient()}><ShowroomPostingRegister /></QueryClientProvider>);
    await screen.findByText('JV-11');
    expect(apiGetPaginated).toHaveBeenCalledWith('/finance/journals/showroom',
      expect.objectContaining({ params: { sourceType: 'POS_SALE', limit: 20, page: 1 } }));
    fireEvent.keyDown(screen.getByRole('combobox', { name: /journal source/i }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('option', { name: 'Warranty replacements' }));
    await screen.findByText('JV-11');
    expect(apiGetPaginated).toHaveBeenLastCalledWith('/finance/journals/showroom',
      expect.objectContaining({ params: { sourceType: 'WARRANTY_REPLACEMENT', limit: 20, page: 1 } }));
    fireEvent.keyDown(screen.getByRole('combobox', { name: /journal source/i }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('option', { name: 'POS cash-outs' }));
    await screen.findByText('JV-11');
    expect(apiGetPaginated).toHaveBeenLastCalledWith('/finance/journals/showroom',
      expect.objectContaining({ params: { sourceType: 'EXPENSE_VOUCHER', limit: 20, page: 1 } }));
  });
});
