import { useState } from 'react';
import { Shield, Search, RefreshCw, User as UserIcon } from 'lucide-react';
import { useAuditLogs } from '../../api/audit/audit.hooks';
import { useUsers } from '../../hooks/useUsers';
import { useAuth } from '../../hooks/useAuth';
import { useDebounce } from '../../hooks/useDebounce';
import { hasAnyRole, ROLE_ACCESS } from '../../rules/permissions';
import { formatDate, formatDateTime } from '../../utils/formatters';
import { PageHeader } from '../../components/common/PageHeader';
import { PaginationControls } from '../../components/common/PaginationControls';
import { Card, CardContent } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { TableLoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { UserAvatar } from '../../components/common/UserAvatar';

export function AuditLogPage() {
  const { currentUser } = useAuth();
  const isDirector = hasAnyRole(currentUser?.role, ROLE_ACCESS.auditLogs);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [category, setCategory] = useState<'ALL' | 'ORDER' | 'PAYMENT' | 'QUOTATION' | 'ACCOUNT'>('ALL');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const { users } = useUsers({ pageSize: 100 });
  const { data, isLoading, isFetching, refetch } = useAuditLogs({
    page,
    limit: pageSize,
    actorUserId: selectedUserId || undefined,
    category,
    search: debouncedSearch || undefined,
  });

  if (!isDirector) {
    return (
      <div className="p-12 text-center space-y-2">
        <Shield className="h-10 w-10 text-rose-500 mx-auto" />
        <h3 className="text-sm font-bold text-slate-800">Access Denied</h3>
        <p className="text-xs text-slate-500">
          Only Directors are authorized to view centralized user audit logs.
        </p>
      </div>
    );
  }

  const logs = data?.data ?? [];
  const total = data?.meta?.total ?? 0;
  const fromDate = data?.meta?.fromDate;
  const toDate = data?.meta?.toDate;

  return (
    <div className="space-y-6 w-full pb-12">
      <PageHeader
        title="Audit Log"
        subtitle={
          fromDate && toDate
            ? `Showing user activity logs for the past 1 month (${formatDate(fromDate)} – ${formatDate(toDate)}).`
            : 'Centralized 1-month rolling user activity and audit trail.'
        }
        badge={
          <Badge variant="outline" className="bg-slate-100 text-slate-700 border-slate-300 text-xs gap-1">
            <Shield className="h-3 w-3" />
            Director Only • 1-Month Rolling
          </Badge>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        }
      />

      <Card className="border-slate-200 shadow-2xs">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="sm:w-72">
              <div className="relative">
                <UserIcon className="absolute left-3 top-2.5 h-4 w-4 text-slate-400 pointer-events-none" />
                <Select
                  value={selectedUserId}
                  onChange={(e) => {
                    setSelectedUserId(e.target.value);
                    setPage(1);
                  }}
                  className="pl-9 h-9 text-xs bg-white"
                  aria-label="Filter by user"
                >
                  <option value="">All Users</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName || u.name} ({u.role.replace(/_/g, ' ')})
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search activity, user name, or email..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9 h-9 text-xs"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            {(
              [
                { label: 'All', value: 'ALL' },
                { label: 'Orders', value: 'ORDER' },
                { label: 'Payments', value: 'PAYMENT' },
                { label: 'Quotations', value: 'QUOTATION' },
                { label: 'Account', value: 'ACCOUNT' },
              ] as const
            ).map((chip) => (
              <button
                key={chip.value}
                type="button"
                onClick={() => {
                  setCategory(chip.value);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap text-xs ${
                  category === chip.value
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-4">
            <TableLoadingSkeleton rows={8} />
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500">
            No activity records found for the past 1 month.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Timestamp</th>
                  <th className="py-3 px-4 font-semibold">User</th>
                  <th className="py-3 px-4 font-semibold">Activity</th>
                  <th className="py-3 px-4 font-semibold">Area / Module</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 whitespace-nowrap text-slate-600 font-mono">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar
                          src={log.actor?.profileImage}
                          name={log.actor?.fullName || log.actor?.displayName || 'System'}
                          className="h-7 w-7 text-[10px] bg-slate-100 text-slate-700 border border-slate-200/80"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-800 truncate">
                            {log.actor?.fullName || log.actor?.displayName || 'System'}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {log.actor?.email || '—'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">
                        {log.title || log.action}
                      </div>
                      {log.description && (
                        <div className="text-[11px] text-slate-500 mt-0.5">{log.description}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant="outline" className="text-[10px] font-medium text-slate-700">
                        {log.entityLabel || log.entityType}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <PaginationControls
        currentPage={page}
        totalItems={total}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />
    </div>
  );
}
