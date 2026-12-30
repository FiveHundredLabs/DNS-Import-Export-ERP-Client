import React, { useMemo, useState } from 'react';
import { TerritoryPerformanceResponse } from '../../api/commissions/commissions.types';
import { formatCurrency } from '../../utils/formatters';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { CLICKABLE_ROW_CLASS, getClickableRowProps } from '../../utils/clickableRow';
import { Search } from 'lucide-react';

interface SubordinateRepsTableProps {
  reps: TerritoryPerformanceResponse['subordinateReps'];
  onViewRep: (repId: string) => void;
}

export function SubordinateRepsTable({ reps, onViewRep }: SubordinateRepsTableProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredReps = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return reps;
    return reps.filter((rep) => rep.repName.toLowerCase().includes(q));
  }, [reps, searchQuery]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
      <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Sales Representative Performance &amp; Commission Leaderboard
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Strictly scoped to Sales Representatives assigned to this area.
          </p>
        </div>

        <div className="relative min-w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search representative..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9 text-xs border-slate-200"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-slate-50/75">
            <TableRow className="border-b border-slate-200">
              <TableHead className="w-16 text-center text-xs font-semibold text-slate-600">
                Rank
              </TableHead>
              <TableHead className="text-xs font-semibold text-slate-600">Representative</TableHead>
              <TableHead className="text-xs font-semibold text-slate-600 text-right">
                Qualifying Sales
              </TableHead>
              <TableHead className="text-xs font-semibold text-slate-600 text-right">
                Cleared Collections
              </TableHead>
              <TableHead className="text-xs font-semibold text-slate-600">Scheme</TableHead>
              <TableHead className="text-xs font-semibold text-slate-600 text-right">
                Earned Commission
              </TableHead>
              <TableHead className="text-xs font-semibold text-slate-600 text-right w-28">
                Action
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredReps.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-10 text-xs text-slate-500">
                  No sales representatives found in this area.
                </TableCell>
              </TableRow>
            ) : (
              filteredReps.map((rep) => (
                <TableRow
                  key={rep.repId}
                  className={`${CLICKABLE_ROW_CLASS} border-b border-slate-100`}
                  {...getClickableRowProps(() => onViewRep(rep.repId))}
                >
                  <TableCell className="text-center">
                    <span
                      className={`inline-flex items-center justify-center h-6 w-6 rounded-md text-xs font-semibold ${
                        rep.rank === 1
                          ? 'bg-slate-900 text-white'
                          : rep.rank === 2
                            ? 'bg-slate-200 text-slate-800'
                            : rep.rank === 3
                              ? 'bg-slate-100 text-slate-700'
                              : 'text-slate-500'
                      }`}
                    >
                      {rep.rank}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="font-semibold text-xs text-slate-900">{rep.repName}</div>
                    <div className="text-[11px] text-slate-500">Sales Representative</div>
                  </TableCell>
                  <TableCell className="text-xs font-medium text-slate-800 text-right font-mono">
                    {formatCurrency(rep.actualSales)}
                  </TableCell>
                  <TableCell className="text-xs font-semibold text-slate-900 text-right font-mono">
                    {formatCurrency(rep.clearedCollections)}
                  </TableCell>
                  <TableCell className="text-xs">
                    {rep.eligible ? (
                      <Badge variant="outline" className="text-[10px]">
                        {rep.scenario}
                      </Badge>
                    ) : (
                      <span className="text-[11px] text-slate-400">Not Eligible</span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs font-bold text-emerald-600 text-right font-mono">
                    {rep.eligible ? formatCurrency(rep.earnedCommission) : '—'}
                  </TableCell>
                  <TableCell
                    className="text-right"
                    data-row-click-ignore="true"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onViewRep(rep.repId)}
                      className="h-7 text-xs px-2.5 text-slate-700 border-slate-200"
                    >
                      View Ledger
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
