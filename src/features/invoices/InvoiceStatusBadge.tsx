import type { InvoiceStatus as ApiInvoiceStatus } from '../../api/invoices/invoices.types';
import { InvoiceStatus } from '../../types/invoice';
import type { InvoiceCollectionStatus } from '../../api/customers/customers.types';
import { Badge } from '../../components/ui/badge';
import { CheckCircle2, Clock, AlertTriangle, XCircle, FileEdit, FileText } from 'lucide-react';

interface InvoiceStatusBadgeProps {
  status: InvoiceStatus | ApiInvoiceStatus | InvoiceCollectionStatus;
  className?: string;
  writtenOffAmount?: number;
}

export function InvoiceStatusBadge({ status, className, writtenOffAmount = 0 }: InvoiceStatusBadgeProps) {
  switch (status) {
    case 'PAID':
      return (
        <Badge variant="success" className={`gap-1 font-semibold ${className || ''}`}>
          <CheckCircle2 className="h-3 w-3" /> {writtenOffAmount > 0 ? 'Settled with write-off' : 'Paid'}
        </Badge>
      );
    case 'COLLECTED':
      return (
        <Badge variant="info" className={`gap-1 font-semibold ${className || ''}`}>
          <CheckCircle2 className="h-3 w-3" /> Collected
        </Badge>
      );
    case 'PARTIALLY_COLLECTED':
      return (
        <Badge variant="warning" className={`gap-1 font-semibold ${className || ''}`}>
          <Clock className="h-3 w-3" /> Partially Collected
        </Badge>
      );
    case 'PARTIALLY_PAID':
      return (
        <Badge variant="warning" className={`gap-1 font-semibold ${className || ''}`}>
          <Clock className="h-3 w-3" /> Partially Paid
        </Badge>
      );
    case 'NEARBY_DUE':
      return (
        <Badge
          variant="outline"
          className={`gap-1 font-semibold bg-amber-50 text-amber-800 border-amber-300 ${className || ''}`}
        >
          <Clock className="h-3 w-3" /> Nearby Due
        </Badge>
      );
    case 'OVERDUE':
      return (
        <Badge variant="destructive" className={`gap-1 font-semibold ${className || ''}`}>
          <AlertTriangle className="h-3 w-3" /> Overdue
        </Badge>
      );
    case 'PENDING_APPROVAL':
      return <Badge variant="warning" className={className}>Pending Approval</Badge>;
    case 'PENDING':
      return (
        <Badge
          variant="outline"
          className={`gap-1 font-semibold bg-slate-100 text-slate-700 border-slate-300 ${className || ''}`}
        >
          <Clock className="h-3 w-3" /> Pending
        </Badge>
      );
    case 'ISSUED':
      return (
        <Badge variant="primary" className={`gap-1 font-semibold ${className || ''}`}>
          <FileText className="h-3 w-3" /> Issued
        </Badge>
      );
    case 'DRAFT':
      return (
        <Badge
          variant="outline"
          className={`gap-1 font-semibold bg-amber-50 text-amber-800 border-amber-300 ${className || ''}`}
        >
          <FileEdit className="h-3 w-3" /> Draft
        </Badge>
      );
    case 'CANCELLED':
      return (
        <Badge variant="outline" className={`gap-1 line-through text-slate-500 ${className || ''}`}>
          <XCircle className="h-3 w-3" /> Cancelled
        </Badge>
      );
    default:
      return <Badge variant="outline" className={className}>{status}</Badge>;
  }
}
