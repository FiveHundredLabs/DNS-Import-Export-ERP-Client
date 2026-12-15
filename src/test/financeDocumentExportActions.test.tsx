import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DocumentExportActions } from '../components/common/DocumentExportActions';
import { documentTable } from '../services/documentExport';

const load = () => ({
  title: 'Payment Voucher',
  filename: 'PV-001',
  tables: [documentTable('Voucher Details', [1500], [
    { label: 'Amount (LKR)', value: (amount) => amount, format: 'amount' },
  ])],
});

afterEach(() => vi.restoreAllMocks());

describe('Finance export actions', () => {
  it('downloads PDF and XLSX blobs from the selected document data', async () => {
    const original = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const createUrl = vi.fn(() => 'blob:finance-export');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createUrl });
    const downloads: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push(this.download);
    });
    const screenPrint = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const open = vi.spyOn(window, 'open').mockReturnValue(null);

    try {
      render(<DocumentExportActions load={load} />);
      fireEvent.click(screen.getByRole('button', { name: 'Export PDF' }));
      await waitFor(() => expect(downloads).toEqual(['PV-001.pdf']));
      fireEvent.click(screen.getByRole('button', { name: 'Export Excel' }));
      await waitFor(() => expect(downloads).toEqual(['PV-001.pdf', 'PV-001.xlsx']));
      expect(createUrl).toHaveBeenNthCalledWith(1, expect.objectContaining({ type: 'application/pdf' }));
      expect(createUrl).toHaveBeenNthCalledWith(2, expect.objectContaining({
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }));
      fireEvent.click(screen.getByRole('button', { name: 'Print' }));
      await waitFor(() => expect(downloads).toEqual(['PV-001.pdf', 'PV-001.xlsx', 'PV-001.pdf']));
      expect(open).toHaveBeenCalledWith('', '_blank');
      expect(screenPrint).not.toHaveBeenCalled();
    } finally {
      if (original) Object.defineProperty(URL, 'createObjectURL', original);
      else Reflect.deleteProperty(URL, 'createObjectURL');
    }
  });
});
