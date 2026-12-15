import { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CollectionReceiptPayload,
  downloadCollectionReceiptPdf,
  printCollectionThermalReceipt,
  shareCollectionReceiptOnWhatsApp,
} from '../../../services/CollectionReceiptService';
import { Button } from '../../../components/ui/button';
import { formatCurrency } from '../../../utils/formatters';
import { Printer, FileDown, MessageSquare, X } from 'lucide-react';
import { toast } from 'sonner';

interface CollectionReceiptModalProps {
  open: boolean;
  onClose: () => void;
  receipt: CollectionReceiptPayload | null;
}

export function CollectionReceiptModal({ open, onClose, receipt }: CollectionReceiptModalProps) {
  const [sharing, setSharing] = useState(false);

  if (!open || !receipt) return null;

  const formattedDate = new Date(receipt.collectionDate).toLocaleDateString('en-GB');
  const formattedTime = new Date(receipt.collectionDate).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const handlePrint = async () => {
    const ok = await printCollectionThermalReceipt(receipt);
    if (ok) {
      toast.success(`Thermal receipt ${receipt.receiptNumber} sent to printer.`);
    } else {
      toast.error('Unable to open print window. Please allow popups for thermal printing.');
    }
  };

  const handleDownloadPdf = () => {
    const fileName = downloadCollectionReceiptPdf(receipt);
    toast.success(`Downloaded ${fileName}`);
  };

  const handleWhatsAppShare = async () => {
    try {
      setSharing(true);
      const mode = await shareCollectionReceiptOnWhatsApp(receipt);
      if (mode === 'shared_file') {
        toast.success('PDF receipt shared via WhatsApp.');
      } else if (receipt.customerWhatsapp || receipt.customerPhone) {
        toast.success('PDF downloaded & WhatsApp chat opened with customer number.');
      } else {
        toast.info('PDF downloaded. No customer WhatsApp/contact number on file.');
      }
    } finally {
      setSharing(false);
    }
  };

  const content = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative z-[101] w-full max-w-[440px] max-h-[94dvh] bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-white">
        <div className="shrink-0 px-4 py-3 border-b border-slate-800 bg-slate-900/95 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-600/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
              <Printer className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">Collection Receipt</h2>
              <span className="text-[11px] text-slate-400 font-mono block truncate">
                {receipt.receiptNumber} • {receipt.lines.length} invoice(s)
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            aria-label="Close receipt"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4 bg-slate-950/60 flex justify-center">
          <div className="w-full max-w-[330px] text-xs p-4 bg-white text-black shadow-2xl font-mono border border-neutral-300">
            <div className="text-center">
              <div className="font-extrabold text-sm tracking-wide">
                DNS IMPORT &amp; EXPORT (PVT) LTD
              </div>
              <div className="text-[10px] text-neutral-700">
                142 First Cross Street, Colombo 11
              </div>
              <div className="text-[10px] text-neutral-700">
                Tel: +94 11 234 5678 | VAT: 109847291-7000
              </div>
            </div>

            <div className="border-t border-dashed border-black my-2.5" />

            <div className="text-center">
              <span className="inline-block border border-black bg-black text-white text-[10px] font-bold px-2.5 py-0.5 uppercase tracking-wider">
                COLLECTION ACKNOWLEDGEMENT
              </span>
            </div>

            <div className="border-t border-dashed border-black my-2" />

            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between gap-2">
                <span className="text-neutral-600">Rcpt No:</span>
                <span className="font-bold">{receipt.receiptNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-neutral-600">Date &amp; Time:</span>
                <span>
                  {formattedDate} {formattedTime}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-neutral-600 shrink-0">Customer:</span>
                <span className="font-bold text-right">{receipt.customerName}</span>
              </div>
              {receipt.customerPhone && (
                <div className="flex justify-between gap-2">
                  <span className="text-neutral-600">Contact:</span>
                  <span>{receipt.customerPhone}</span>
                </div>
              )}
              {receipt.customerWhatsapp && (
                <div className="flex justify-between gap-2">
                  <span className="text-neutral-600">WhatsApp:</span>
                  <span>{receipt.customerWhatsapp}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-neutral-600">Collected By:</span>
                <span className="font-semibold text-right">{receipt.collectorName}</span>
              </div>
            </div>

            <div className="border-t border-dashed border-black my-2.5" />

            <div className="font-bold text-[10.5px] uppercase mb-1 flex justify-between">
              <span>Invoice / Method</span>
              <span>Amount</span>
            </div>
            <div className="space-y-1.5">
              {receipt.lines.map((line) => (
                <div key={line.paymentNumber} className="text-[11px] border-b border-dotted border-neutral-300 pb-1">
                  <div className="flex justify-between items-baseline">
                    <span className="font-bold">{line.invoiceNumber}</span>
                    <span className="font-bold tabular-nums">{formatCurrency(line.amount)}</span>
                  </div>
                  <div className="text-[10px] text-neutral-700 flex justify-between">
                    <span>
                      {line.paymentMethod === 'BANK_TRANSFER'
                        ? `Bank Transfer (${line.referenceNumber || '-'})`
                        : line.paymentMethod === 'CHEQUE'
                          ? `Cheque (${line.chequeNumber || '-'})`
                          : 'Cash'}
                    </span>
                    <span>{line.paymentNumber}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="my-2.5 p-2 bg-black text-white text-center">
              <div className="text-[10px] uppercase tracking-widest font-bold text-neutral-300">
                Total Collected
              </div>
              <div className="text-base font-black tabular-nums mt-0.5">
                {formatCurrency(receipt.totalAmount)}
              </div>
            </div>

            {receipt.remainingCustomerBalance !== undefined && (
              <div className="flex justify-between items-center py-1 border-t border-b border-black text-[11px]">
                <span className="font-bold">Remaining Balance:</span>
                <span className="font-black tabular-nums">
                  {formatCurrency(receipt.remainingCustomerBalance)}
                </span>
              </div>
            )}

            <div className="text-center text-[10px] text-neutral-700 mt-3">
              Thank you for your business!
            </div>
          </div>
        </div>

        <div className="shrink-0 p-3 sm:p-4 border-t border-slate-800 bg-slate-900/95 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadPdf}
              className="border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700 text-xs gap-1.5 h-10"
            >
              <FileDown className="h-4 w-4" />
              Save PDF
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={sharing}
              onClick={handleWhatsAppShare}
              className="border-emerald-700/70 bg-emerald-950/60 text-emerald-300 hover:bg-emerald-900/80 text-xs gap-1.5 h-10"
            >
              <MessageSquare className="h-4 w-4" />
              {sharing ? 'Preparing...' : 'WhatsApp'}
            </Button>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={handlePrint}
            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold gap-2 h-10 shadow-lg"
          >
            <Printer className="h-4 w-4" />
            Print Thermal Receipt (80mm)
          </Button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
