import React, { useState, useMemo } from 'react';
import { UnitBarcodeRecord } from '../../../types/inventory';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import {
  Barcode,
  Search,
  CheckCircle2,
  Copy,
  Check,
  Cpu,
  ChevronLeft,
  ChevronRight,
  Table as TableIcon,
  AlertCircle,
  AlertTriangle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { cn } from '../../../utils/cn';
import { toast } from 'sonner';

interface UnitSerialBarcodeInspectorProps {
  totalUnits: number;
  unitRecords?: UnitBarcodeRecord[];
  unitBarcodes?: string[];
  serialNumbers?: string[];
  sku?: string;
  productName?: string;
  grnNumber?: string;
  /** Server-backed query state when loaded from GET /grns/:id/units */
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  serverTotal?: number;
  serverPage?: number;
  serverPageSize?: number;
  serverSearch?: string;
  onServerPageChange?: (page: number) => void;
  onServerPageSizeChange?: (pageSize: number) => void;
  onServerSearchChange?: (search: string) => void;
}

interface NormalizedPersistedUnit {
  key: string;
  index: number;
  barcode: string;
  serialNumber: string | null;
  isDamaged: boolean;
  statusLabel: string;
  isVerifiedStatus: boolean;
}

export const UnitSerialBarcodeInspector: React.FC<UnitSerialBarcodeInspectorProps> = ({
  totalUnits,
  unitRecords,
  unitBarcodes,
  serialNumbers,
  isLoading = false,
  isError = false,
  errorMessage,
  onRetry,
  serverTotal,
  serverPage,
  serverPageSize,
  serverSearch,
  onServerPageChange,
  onServerPageSizeChange,
  onServerSearchChange,
}) => {
  const isServerBacked = Boolean(onServerPageChange);

  const [localSearchQuery, setLocalSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'barcodes' | 'serials'>('table');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [localPageSize, setLocalPageSize] = useState<number>(50);
  const [localCurrentPage, setLocalCurrentPage] = useState<number>(1);

  const searchQuery = isServerBacked ? (serverSearch ?? '') : localSearchQuery;
  const pageSize = isServerBacked ? (serverPageSize ?? 50) : localPageSize;
  const currentPage = isServerBacked ? (serverPage ?? 1) : localCurrentPage;

  // Build rows STRICTLY from persisted unit records — never fabricate fallback barcodes or serials.
  const allUnits = useMemo<NormalizedPersistedUnit[]>(() => {
    const startOffset = isServerBacked ? (Math.max(1, currentPage) - 1) * pageSize : 0;

    if (unitRecords && unitRecords.length > 0) {
      return unitRecords
        .map((rec, idx) => {
          const barcode = (rec.unitBarcode || rec.barcode || '').trim();
          if (!barcode) return null;
          const serialNumber = rec.serialNumber?.trim() || null;
          const rawStatus = rec.persistedStatus;
          const statusLabel = rawStatus
            ? rawStatus.replace(/_/g, ' ')
            : rec.status === 'LABELED'
              ? 'Verified'
              : 'Pending Label';
          const isVerifiedStatus = rawStatus
            ? rawStatus !== 'PENDING' && rawStatus !== 'DAMAGED' && rawStatus !== 'REJECT'
            : rec.status === 'LABELED';

          return {
            key: rec.id || `${barcode}-${idx}`,
            index: rec.unitIndex ?? startOffset + idx + 1,
            barcode,
            serialNumber,
            isDamaged: Boolean(rec.isDamaged) || rawStatus === 'DAMAGED',
            statusLabel,
            isVerifiedStatus,
          };
        })
        .filter((row): row is NormalizedPersistedUnit => row !== null);
    }

    if (unitBarcodes && unitBarcodes.length > 0) {
      return unitBarcodes
        .map((rawBarcode, idx) => {
          const barcode = rawBarcode?.trim();
          if (!barcode) return null;
          const serialNumber = serialNumbers?.[idx]?.trim() || null;
          return {
            key: `${barcode}-${idx}`,
            index: startOffset + idx + 1,
            barcode,
            serialNumber,
            isDamaged: false,
            statusLabel: 'Verified',
            isVerifiedStatus: true,
          };
        })
        .filter((row): row is NormalizedPersistedUnit => row !== null);
    }

    return [];
  }, [unitRecords, unitBarcodes, serialNumbers, isServerBacked, currentPage, pageSize]);

  // Client-side search filtering (when not server-backed)
  const filteredUnits = useMemo(() => {
    if (isServerBacked || !searchQuery.trim()) return allUnits;
    const q = searchQuery.toLowerCase().trim();
    return allUnits.filter(
      (u) =>
        String(u.index) === q ||
        u.barcode.toLowerCase().includes(q) ||
        (u.serialNumber && u.serialNumber.toLowerCase().includes(q)),
    );
  }, [allUnits, isServerBacked, searchQuery]);

  // Pagination calculations
  const totalFiltered = isServerBacked ? (serverTotal ?? filteredUnits.length) : filteredUnits.length;
  const totalPersistedCount = isServerBacked ? (serverTotal ?? allUnits.length) : allUnits.length;
  const isShowAll = !isServerBacked && pageSize === -1;
  const totalPages = isShowAll ? 1 : Math.max(1, Math.ceil(totalFiltered / Math.max(1, pageSize)));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedUnits = useMemo(() => {
    if (isServerBacked || isShowAll) return filteredUnits;
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredUnits.slice(start, start + pageSize);
  }, [filteredUnits, isServerBacked, isShowAll, safeCurrentPage, pageSize]);

  const serializedVisibleUnits = useMemo(
    () => paginatedUnits.filter((u) => Boolean(u.serialNumber)),
    [paginatedUnits],
  );

  const totalSerializedLoaded = useMemo(
    () => filteredUnits.filter((u) => Boolean(u.serialNumber)).length,
    [filteredUnits],
  );

  const handleSearchChange = (value: string) => {
    if (isServerBacked) {
      onServerSearchChange?.(value);
    } else {
      setLocalSearchQuery(value);
      setLocalCurrentPage(1);
    }
  };

  const handlePageChange = (nextPage: number) => {
    if (isServerBacked) {
      onServerPageChange?.(nextPage);
    } else {
      setLocalCurrentPage(nextPage);
    }
  };

  const handlePageSizeChange = (nextSize: number) => {
    if (isServerBacked) {
      onServerPageSizeChange?.(nextSize);
    } else {
      setLocalPageSize(nextSize);
      setLocalCurrentPage(1);
    }
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied: ${text}`);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleCopyAll = (type: 'barcodes' | 'serials') => {
    const values =
      type === 'barcodes'
        ? filteredUnits.map((u) => u.barcode)
        : filteredUnits.map((u) => u.serialNumber).filter((sn): sn is string => Boolean(sn));

    if (values.length === 0) {
      toast.info(type === 'barcodes' ? 'No persisted barcodes available to copy.' : 'No serial numbers recorded for these units.');
      return;
    }

    navigator.clipboard.writeText(values.join('\n'));
    toast.success(`Copied ${values.length} ${type} to clipboard.`);
  };

  if (isLoading && allUnits.length === 0) {
    return (
      <div className="bg-white p-6 rounded-xl border border-slate-200/90 shadow-2xs flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Loading persisted unit records…</span>
      </div>
    );
  }

  if (isError) {
    return (
      <div
        role="alert"
        className="bg-rose-50/80 p-4 rounded-xl border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-rose-800"
      >
        <div className="flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{errorMessage || 'Failed to load persisted unit records for this product.'}</span>
        </div>
        {onRetry && (
          <Button type="button" variant="outline" size="sm" onClick={onRetry} className="h-7 text-2xs bg-white gap-1 w-fit">
            <RefreshCw className="h-3 w-3" />
            Retry
          </Button>
        )}
      </div>
    );
  }

  const hasActiveSearch = searchQuery.trim().length > 0;
  const isEmptyWithoutSearch = totalPersistedCount === 0 && !hasActiveSearch;

  if (isEmptyWithoutSearch) {
    return (
      <div className="bg-white p-5 rounded-xl border border-dashed border-slate-300 text-center space-y-1.5">
        <Barcode className="h-6 w-6 text-slate-300 mx-auto" />
        <p className="text-xs font-semibold text-slate-700">
          No persisted unit records available
        </p>
        <p className="text-[11px] text-slate-500 max-w-md mx-auto">
          No database-backed unit barcodes or serial numbers have been persisted for this product on this GRN yet.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 bg-white p-3.5 rounded-xl border border-slate-200/90 shadow-2xs">
      {/* Top Controls Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-200/80">
        <div className="flex items-center gap-2 flex-wrap">
          <Badge className="bg-emerald-50 text-emerald-800 border-emerald-300 font-mono text-2xs py-0.5 px-2">
            <CheckCircle2 className="h-3 w-3 mr-1 text-emerald-600 inline" />
            {totalUnits > 0
              ? `${totalPersistedCount} / ${totalUnits} Persisted Units`
              : `${totalPersistedCount} Persisted Units`}
          </Badge>
          {isLoading && (
            <span className="inline-flex items-center gap-1 text-2xs text-slate-500">
              <Loader2 className="h-3 w-3 animate-spin" />
              Updating…
            </span>
          )}
          {!isServerBacked && filteredUnits.length !== allUnits.length && (
            <span className="text-2xs text-slate-500 font-mono">
              (Filtered {filteredUnits.length} of {allUnits.length})
            </span>
          )}
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-2xs self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={cn(
              'flex items-center gap-1 px-2.5 py-1 rounded font-semibold transition-all cursor-pointer',
              viewMode === 'table'
                ? 'bg-white text-slate-900 shadow-2xs font-bold'
                : 'text-slate-600 hover:text-slate-900',
            )}
          >
            <TableIcon className="h-3 w-3" />
            <span>Paired Table</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('barcodes')}
            className={cn(
              'flex items-center gap-1 px-2.5 py-1 rounded font-semibold transition-all cursor-pointer',
              viewMode === 'barcodes'
                ? 'bg-white text-slate-900 shadow-2xs font-bold'
                : 'text-slate-600 hover:text-slate-900',
            )}
          >
            <Barcode className="h-3 w-3" />
            <span>Barcodes ({totalFiltered})</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('serials')}
            className={cn(
              'flex items-center gap-1 px-2.5 py-1 rounded font-semibold transition-all cursor-pointer',
              viewMode === 'serials'
                ? 'bg-white text-slate-900 shadow-2xs font-bold'
                : 'text-slate-600 hover:text-slate-900',
            )}
          >
            <Cpu className="h-3 w-3" />
            <span>Serials ({totalSerializedLoaded})</span>
          </button>
        </div>
      </div>

      {/* Filter and Quick Action Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <Input
            placeholder={`Search across ${totalPersistedCount} persisted units (barcode or serial)...`}
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="pl-8 h-8 text-xs rounded-lg bg-slate-50 border-slate-200"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleCopyAll('barcodes')}
            disabled={filteredUnits.length === 0}
            className="h-7 text-2xs gap-1 text-slate-700 bg-white"
          >
            <Copy className="h-3 w-3 text-slate-500" />
            <span>{isServerBacked ? 'Copy Page Barcodes' : 'Copy All Barcodes'}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleCopyAll('serials')}
            disabled={totalSerializedLoaded === 0}
            className="h-7 text-2xs gap-1 text-slate-700 bg-white"
          >
            <Copy className="h-3 w-3 text-slate-500" />
            <span>{isServerBacked ? 'Copy Page Serials' : 'Copy All Serials'}</span>
          </Button>
        </div>
      </div>

      {paginatedUnits.length === 0 ? (
        <div className="text-center py-6 rounded-lg border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500 space-y-2">
          <p>No persisted units match &quot;{searchQuery}&quot;.</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleSearchChange('')}
            className="h-7 text-2xs bg-white"
          >
            Clear Search
          </Button>
        </div>
      ) : (
        <>
          {/* 1. VIEW MODE: PAIRED TABLE (1-to-1 Barcode & Serial Mapping) */}
          {viewMode === 'table' && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="max-h-80 overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100/90 sticky top-0 z-10 border-b border-slate-200 text-slate-600 font-semibold text-2xs uppercase tracking-wider">
                    <tr>
                      <th className="p-2 w-16 text-center">Unit #</th>
                      <th className="p-2 min-w-[200px]">Assigned Unit Barcode</th>
                      <th className="p-2 min-w-[200px]">Registered Serial Number</th>
                      <th className="p-2 w-32 text-center">Unit Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {paginatedUnits.map((u) => {
                      const bcKey = `bc-${u.key}`;
                      const snKey = `sn-${u.key}`;
                      return (
                        <tr key={u.key} className="hover:bg-slate-50/70 transition-colors">
                          <td className="p-2 text-center text-slate-400 font-bold text-2xs">
                            #{u.index}
                          </td>
                          <td className="p-2">
                            <div className="flex items-center gap-1.5">
                              <Barcode className="h-3 w-3 text-slate-400 shrink-0" />
                              <span className="font-semibold text-slate-900">{u.barcode}</span>
                              <button
                                type="button"
                                onClick={() => handleCopy(u.barcode, bcKey)}
                                className="p-0.5 text-slate-400 hover:text-slate-700"
                                title="Copy Barcode"
                              >
                                {copiedKey === bcKey ? (
                                  <Check className="h-3 w-3 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="p-2">
                            {u.serialNumber ? (
                              <div className="flex items-center gap-1.5">
                                <Cpu className="h-3 w-3 text-emerald-600 shrink-0" />
                                <span className="font-semibold text-emerald-800">{u.serialNumber}</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(u.serialNumber!, snKey)}
                                  className="p-0.5 text-slate-400 hover:text-slate-700"
                                  title="Copy Serial Number"
                                >
                                  {copiedKey === snKey ? (
                                    <Check className="h-3 w-3 text-emerald-600" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </button>
                              </div>
                            ) : (
                              <span className="text-slate-400 font-sans italic text-[11px]">—</span>
                            )}
                          </td>
                          <td className="p-2 text-center">
                            {u.isDamaged ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-sans font-medium bg-rose-50 text-rose-700 border border-rose-200">
                                <AlertTriangle className="h-2.5 w-2.5 text-rose-600 shrink-0" />
                                Damaged
                              </span>
                            ) : (
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-sans font-medium border',
                                  u.isVerifiedStatus
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200',
                                )}
                              >
                                <CheckCircle2
                                  className={cn(
                                    'h-2.5 w-2.5 shrink-0',
                                    u.isVerifiedStatus ? 'text-emerald-600' : 'text-amber-600',
                                  )}
                                />
                                {u.statusLabel}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 2. VIEW MODE: BARCODES GRID */}
          {viewMode === 'barcodes' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-2xs font-semibold text-slate-600">
                <span>Persisted Unit Barcodes ({totalFiltered})</span>
                <span className="text-slate-400">Click any badge to copy</span>
              </div>
              <div className="flex flex-wrap gap-1 max-h-72 overflow-y-auto p-2 bg-slate-50/60 rounded-lg border border-slate-200">
                {paginatedUnits.map((u) => {
                  const k = `bc-pill-${u.key}`;
                  const isCopied = copiedKey === k;
                  return (
                    <button
                      key={u.key}
                      type="button"
                      onClick={() => handleCopy(u.barcode, k)}
                      className={cn(
                        'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono border transition-all cursor-pointer',
                        isCopied
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300 font-bold'
                          : u.isDamaged
                            ? 'bg-rose-50 text-rose-800 border-rose-200 hover:border-rose-300'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400 hover:bg-slate-50',
                      )}
                      title={`Unit #${u.index} - Click to copy`}
                    >
                      <span className="text-[9px] text-slate-400">#{u.index}</span>
                      <span>{u.barcode}</span>
                      {isCopied ? (
                        <Check className="h-2.5 w-2.5 text-emerald-600" />
                      ) : u.isDamaged ? (
                        <AlertTriangle className="h-2.5 w-2.5 text-rose-500" />
                      ) : (
                        <CheckCircle2 className="h-2.5 w-2.5 text-emerald-500" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. VIEW MODE: SERIAL NUMBERS GRID */}
          {viewMode === 'serials' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-2xs font-semibold text-slate-600">
                <span>Registered Serial Numbers ({serializedVisibleUnits.length})</span>
                <span className="text-slate-400">Click any serial to copy</span>
              </div>
              {serializedVisibleUnits.length === 0 ? (
                <div className="text-center py-6 rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-xs text-slate-500">
                  No serial numbers are recorded for the persisted units on this page.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1 max-h-72 overflow-y-auto p-2 bg-slate-50/60 rounded-lg border border-slate-200">
                  {serializedVisibleUnits.map((u) => {
                    const k = `sn-pill-${u.key}`;
                    const isCopied = copiedKey === k;
                    return (
                      <button
                        key={u.key}
                        type="button"
                        onClick={() => handleCopy(u.serialNumber!, k)}
                        className={cn(
                          'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono border transition-all cursor-pointer',
                          isCopied
                            ? 'bg-emerald-200 text-emerald-900 border-emerald-400 font-bold'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:border-emerald-300 hover:bg-emerald-100/60',
                        )}
                        title={`Unit #${u.index} - Click to copy`}
                      >
                        <span className="text-[9px] text-emerald-600 font-medium">#{u.index}</span>
                        <span>{u.serialNumber}</span>
                        {isCopied && <Check className="h-2.5 w-2.5 text-emerald-700" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Pagination Footer */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2 border-t border-slate-100 text-2xs text-slate-600">
            <div className="flex items-center gap-2">
              <span>Displaying:</span>
              <select
                value={pageSize}
                onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                className="text-2xs font-semibold bg-white border border-slate-200 rounded px-1.5 py-0.5"
              >
                <option value={25}>25 per page</option>
                <option value={50}>50 per page</option>
                <option value={100}>100 per page</option>
                {isServerBacked ? (
                  <option value={200}>200 per page</option>
                ) : (
                  <option value={-1}>All {allUnits.length} units</option>
                )}
              </select>
              <span className="font-mono text-slate-400">
                {!isShowAll
                  ? `${(safeCurrentPage - 1) * pageSize + 1} - ${Math.min(
                      safeCurrentPage * pageSize,
                      totalFiltered,
                    )} of ${totalFiltered} units`
                  : `All ${totalFiltered} units visible`}
              </span>
            </div>

            {!isShowAll && totalPages > 1 && (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safeCurrentPage <= 1}
                  onClick={() => handlePageChange(Math.max(1, safeCurrentPage - 1))}
                  className="h-6 w-6 p-0"
                >
                  <ChevronLeft className="h-3 w-3" />
                </Button>
                <span className="px-2 font-mono text-2xs">
                  Page {safeCurrentPage} of {totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safeCurrentPage >= totalPages}
                  onClick={() => handlePageChange(Math.min(totalPages, safeCurrentPage + 1))}
                  className="h-6 w-6 p-0"
                >
                  <ChevronRight className="h-3 w-3" />
                </Button>
                {!isServerBacked && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handlePageSizeChange(-1)}
                    className="h-6 text-2xs text-primary hover:underline ml-1"
                  >
                    Show All {allUnits.length}
                  </Button>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
