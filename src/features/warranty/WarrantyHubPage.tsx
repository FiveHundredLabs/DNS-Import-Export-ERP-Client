import { ResolveClaimModal } from './ResolveClaimModal';
import React, { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useWarrantyNotes } from '../../api/warranty/warranty.hooks';
import { useDebounce } from '../../hooks/useDebounce';
import { PageHeader } from '../../components/common/PageHeader';
import { Card } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { SalesRepWarrantyPage } from './SalesRepWarrantyPage';
import { WarrantyRegistrationView } from './components/WarrantyRegistrationView';
import { WarrantyClaimsView } from './components/WarrantyClaimsView';
import { WarrantyClaimHistoryView } from './components/WarrantyClaimHistoryView';
import { formatDate } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import {
  Barcode,
  CheckCircle2,
  ClipboardList,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';

type HubTab = 'registration' | 'claims' | 'history' | 'overview' | 'notes';

export function WarrantyHubPage() {
  const { role } = useAuth();
  const isSalesRepOrArea = role === 'SALES_REP' || role === 'AREA_MANAGER';
  const isDirector = role === 'DIRECTOR';
  const isManagerOrSalesMgr = role === 'MANAGER' || role === 'SALES_MANAGER';

  const [activeTab, setActiveTab] = useState<HubTab>(() => {
    if (isSalesRepOrArea) return 'overview';
    if (isDirector) return 'history';
    return 'registration';
  });
  const [liveReplacementOpen, setLiveReplacementOpen] = useState(false);
  const [prefilledBarcode, setPrefilledBarcode] = useState('');

  // Registered Warranty Notes tab state
  const [notesPage, setNotesPage] = useState(1);
  const [notesStatus, setNotesStatus] = useState<'ALL' | 'ACTIVE' | 'EXPIRED'>('ALL');
  const [notesSearch, setNotesSearch] = useState('');
  const debouncedNotesSearch = useDebounce(notesSearch.trim(), 300);

  const { data: notesRes, isLoading: notesLoading } = useWarrantyNotes(
    {
      page: notesPage,
      limit: 20,
      status: notesStatus,
      search: debouncedNotesSearch || undefined,
    },
    activeTab === 'notes',
  );

  // Strictly read-only mobile-first overview for Sales Rep & Area Manager
  if (isSalesRepOrArea) {
    return <SalesRepWarrantyPage />;
  }

  const tabs: Array<{ id: HubTab; label: string; icon: React.ComponentType<{ className?: string }> }> =
    isManagerOrSalesMgr
      ? [
          { id: 'registration', label: '1. Warranty Registration', icon: Barcode },
          { id: 'claims', label: '2. Warranty Claims', icon: ShieldAlert },
          { id: 'history', label: '3. Claim History & Tracking', icon: ClipboardList },
          { id: 'overview', label: 'Pending Overview', icon: ShieldCheck },
          { id: 'notes', label: 'Registered Notes', icon: CheckCircle2 },
        ]
      : [
          { id: 'history', label: 'Claim History & Tracking', icon: ClipboardList },
          { id: 'overview', label: 'Pending Registrations', icon: ShieldCheck },
          { id: 'notes', label: 'Registered Notes', icon: CheckCircle2 },
        ];

  return (
    <div className="p-3 sm:p-6 max-w-7xl mx-auto space-y-4">
      {(role === 'MANAGER' || role === 'SHOWROOM_MANAGER') && (
        <div className="flex justify-end">
          <Button variant="outline" onClick={() => setLiveReplacementOpen(true)}>Issue approved replacement</Button>
        </div>
      )}
      {liveReplacementOpen && (
        <ResolveClaimModal claim={null} open liveReferenceOnly onOpenChange={setLiveReplacementOpen} onSuccess={() => setLiveReplacementOpen(false)} />
      )}
      <PageHeader
        title="Warranty Management"
        subtitle={
          isDirector
            ? 'Executive read-only visibility across warranty registrations, claims, and replacement issuance.'
            : 'Register customer warranty notes by barcode, process warranty claims, and track replacement issuance.'
        }
        badge={
          isDirector ? (
            <Badge variant="info" className="text-xs gap-1">
              <ShieldCheck className="h-3.5 w-3.5" /> Read-Only
            </Badge>
          ) : (
            <Badge variant="outline" className="text-xs gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Warranty Desk
            </Badge>
          )
        }
      />

      {/* Workspace Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2.5">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={cn(
                'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                activeTab === t.id
                  ? 'bg-primary text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'registration' && isManagerOrSalesMgr && (
        <WarrantyRegistrationView initialBarcode={prefilledBarcode} />
      )}

      {activeTab === 'claims' && isManagerOrSalesMgr && <WarrantyClaimsView />}

      {activeTab === 'history' && <WarrantyClaimHistoryView />}

      {activeTab === 'overview' && (
        <SalesRepWarrantyPage
          embedded
          onRegisterBarcode={
            isManagerOrSalesMgr
              ? (barcode) => {
                  setPrefilledBarcode(barcode);
                  setActiveTab('registration');
                }
              : undefined
          }
        />
      )}

      {activeTab === 'notes' && (
        <div className="space-y-3">
          <Card className="p-3 border-slate-200 flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={notesSearch}
                onChange={(e) => {
                  setNotesSearch(e.target.value);
                  setNotesPage(1);
                }}
                placeholder="Search note #, barcode, invoice #, customer, or end-customer..."
                className="w-full pl-9 pr-3 h-9 text-sm rounded-lg border border-slate-300 bg-white"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {(['ALL', 'ACTIVE', 'EXPIRED'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setNotesStatus(st);
                    setNotesPage(1);
                  }}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer',
                    notesStatus === st
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
                  )}
                >
                  {st}
                </button>
              ))}
            </div>
          </Card>

          {notesLoading ? (
            <Card className="p-8 text-center text-sm text-slate-500">
              Loading registered warranty notes...
            </Card>
          ) : (notesRes?.data ?? []).length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-500">
              No registered warranty notes found.
            </Card>
          ) : (
            <div className="space-y-2.5">
              {(notesRes?.data ?? []).map((note) => (
                <Card key={note.id} className="p-3.5 border-slate-200 text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-sm text-slate-900">
                        {note.warrantyNoteNumber}
                      </span>
                      <Badge variant="outline" className="font-mono">
                        {note.unit?.barcode}
                      </Badge>
                      <Badge variant={note.isExpired ? 'destructive' : 'success'}>
                        {note.isExpired ? 'Expired' : `${note.remainingDays ?? 0}d left`}
                      </Badge>
                    </div>
                    <span className="text-slate-500">
                      Registered: {formatDate(note.registeredAt)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-700">
                    <span>
                      Product: <strong>{note.product?.name}</strong> ({note.product?.sku})
                    </span>
                    <span>
                      Invoice: <strong className="font-mono">{note.invoiceNumber}</strong>
                    </span>
                    <span>
                      Dealer:{' '}
                      <strong>
                        {note.customer?.displayName || note.customer?.companyName || '-'}
                      </strong>
                    </span>
                    <span>
                      End Customer: <strong>{note.endCustomerName}</strong>
                      {note.endCustomerPhone ? ` (${note.endCustomerPhone})` : ''}
                    </span>
                    <span>
                      Coverage: {formatDate(note.warrantyStartDate)} →{' '}
                      <strong>{formatDate(note.warrantyExpiryDate)}</strong> (
                      {note.warrantyPeriodMonths}M)
                    </span>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {(notesRes?.meta.totalPages ?? 1) > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>
                Page {notesRes?.meta.page} of {notesRes?.meta.totalPages} ({notesRes?.meta.total}{' '}
                notes)
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={notesPage <= 1}
                  onClick={() => setNotesPage((p) => Math.max(1, p - 1))}
                >
                  Prev
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={notesPage >= (notesRes?.meta.totalPages ?? 1)}
                  onClick={() => setNotesPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
