import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import {
  Users,
  Target,
  DollarSign,
  AlertCircle,
  FileCheck2,
  PlusCircle,
  MapPin,
  Clock,
  ArrowRight,
  ShieldAlert,
  CreditCard,
  Banknote,
  Phone,
  MessageSquare,
  ChevronRight,
  TrendingUp,
  FileSpreadsheet,
  CheckCircle2,
} from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { SendWhatsAppButton } from '../../components/common/SendWhatsAppButton';
import { cn } from '../../utils/cn';
import { useAuth } from '../../hooks/useAuth';
import { SalesRepGreetingCard } from './SalesRepGreetingCard';
import { useSalesRepDashboard } from '../../api/dashboards/dashboards.hooks';
import {
  DashboardErrorState,
  DashboardLoadingSkeleton,
} from './components/executive/DashboardStateViews';

export function SalesRepDashboard() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const { data: dashboard, isPending, isError, error, refetch } = useSalesRepDashboard();

  const greetingMessage = useMemo(() => {
    const hour = new Date().getHours();
    let timeOfDay = 'Good morning';
    if (hour >= 12 && hour < 17) timeOfDay = 'Good afternoon';
    else if (hour >= 17) timeOfDay = 'Good evening';
    const firstName = currentUser?.name?.split(' ')[0] || 'Sales Rep';
    return `${timeOfDay}, ${firstName}`;
  }, [currentUser?.name]);

  if (isPending && !dashboard) {
    return <DashboardLoadingSkeleton cards={5} />;
  }

  if (isError || !dashboard) {
    return (
      <DashboardErrorState
        error={error}
        onRetry={() => void refetch()}
        title="Unable to load Sales Rep Dashboard"
      />
    );
  }

  const { repProfile, kpis, dueNext7DaysInvoices, recentOrders } = dashboard;

  const buildInvoiceReminderMessage = (
    inv: (typeof dueNext7DaysInvoices)[number],
    publicUrl: string,
  ) =>
    [
      `Dear ${inv.customerName},`,
      ``,
      `This is a gentle reminder from DNS Import & Export (Pvt) Ltd regarding Invoice *${inv.invoiceNumber}* with an outstanding balance of *${formatCurrency(inv.balanceAmount)}* (${inv.dueStatus === 'OVERDUE' ? 'overdue' : `due on ${inv.dueDate}`}).`,
      ``,
      `You can view and download your invoice using the secure link below:`,
      ``,
      publicUrl,
      ``,
      `Please arrange for settlement at your earliest convenience. Thank you for your business.`,
    ].join('\n');

  return (
    <div className="w-full max-w-full overflow-x-hidden space-y-4 sm:space-y-6 pb-24 md:pb-6">
      {/* Mobile Greeting Card (flush with header, curved bottom) */}
      <div className="block md:hidden -mx-3.5 -mt-3.5 sm:-mx-5 sm:-mt-5 mb-2">
        <SalesRepGreetingCard
          areaName={repProfile.areaName}
          assignedDealersCount={repProfile.assignedDealersCount}
        />
      </div>

      {/* 1. Desktop Header Banner */}
      <div className="hidden md:flex items-center justify-between gap-4 p-5 lg:p-6 rounded-2xl bg-white text-slate-900 shadow-xs border border-slate-200/90">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 leading-tight truncate">
              {greetingMessage}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-600 font-medium mt-1 truncate">
            <MapPin className="h-3.5 w-3.5 text-rose-500 shrink-0" />
            <span className="truncate">{repProfile.areaName} Territory</span>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-500 font-medium mt-1">
            <div className="flex items-center gap-1 shrink-0">
              <Users className="h-3 w-3 text-primary shrink-0" />
              <span>{repProfile.assignedDealersCount} Assigned Dealers</span>
            </div>
            <span className="opacity-40">•</span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Active Route
            </span>
          </div>
        </div>

        {/* Desktop Quick Actions (Authorized for SALES_REP) */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate('/customers')}
            className="h-10 px-3.5 text-xs font-bold text-slate-700 hover:text-slate-900 rounded-xl border-slate-300 shadow-2xs gap-1.5 cursor-pointer"
            title="View Assigned Customer Directory"
          >
            <Users className="h-4 w-4 text-emerald-600" />
            <span>Customer Directory</span>
          </Button>
          <Button
            size="sm"
            onClick={() => navigate('/payments')}
            className="h-10 px-3.5 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-xl shadow-xs gap-1.5 cursor-pointer"
          >
            <Banknote className="h-4 w-4" />
            <span>Cash in Hand</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate('/payments/collect')}
            className="h-10 px-3.5 text-xs font-bold text-slate-700 hover:text-slate-900 rounded-xl border-slate-300 shadow-2xs gap-1.5 cursor-pointer"
          >
            <CreditCard className="h-4 w-4 text-primary" />
            <span>Collect Payments</span>
          </Button>
        </div>
      </div>

      {/* 2. Mobile Field Services & Shortcuts Grid — Balanced 4x2 Touch-Friendly Grid */}
      <div className="block md:hidden bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs">
        <div className="flex items-center justify-between pb-3 px-0.5">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Field Shortcuts
          </span>
        </div>
        <div className="grid grid-cols-4 gap-2 text-center">
          {[
            { label: 'Order Desk', to: '/orders', icon: PlusCircle, bg: 'bg-primary/10 text-primary' },
            { label: 'Dealers', to: '/customers', icon: Users, bg: 'bg-emerald-50 text-emerald-600' },
            { label: 'Collect', to: '/payments/collect', icon: CreditCard, bg: 'bg-teal-50 text-teal-600' },
            { label: 'Warranty', to: '/warranty', icon: ShieldAlert, bg: 'bg-amber-50 text-amber-600' },
            { label: 'Quotes', to: '/quotations', icon: FileSpreadsheet, bg: 'bg-purple-50 text-purple-600' },
            { label: 'Wallet', to: '/payments', icon: Banknote, bg: 'bg-orange-50 text-orange-600' },
            { label: 'Performance', to: '/my-performance', icon: TrendingUp, bg: 'bg-primary-light text-primary' },
            { label: 'Overdue', to: '/payments/collect?filter=OVERDUE', icon: AlertCircle, bg: 'bg-rose-50 text-rose-600' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                to={item.to}
                className="flex flex-col items-center justify-center py-1 rounded-xl active:scale-95 transition-transform min-h-[68px]"
              >
                <div className={cn('h-11 w-11 rounded-xl flex items-center justify-center shadow-2xs', item.bg)}>
                  <Icon className="h-5 w-5" />
                </div>
                <span className="text-[11px] font-medium text-slate-700 mt-1.5 truncate max-w-full px-0.5">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* 3. Performance Snapshot (Responsive 2-col Mobile → 5-col Desktop) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Performance Snapshot
          </span>
          <Link
            to="/my-performance"
            className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-0.5"
          >
            My Performance <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4">
          {/* Card 1: Monthly Sales */}
          <div className="col-span-1 rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 shadow-xs flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] sm:text-xs font-bold text-slate-600 truncate">
                Monthly Sales
              </span>
              <div className="h-8 w-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <DollarSign className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2.5 text-sm sm:text-lg font-extrabold text-slate-900 tracking-tight font-mono tabular-nums truncate">
              {formatCurrency(kpis.monthlySales)}
            </div>
          </div>

          {/* Card 2: Route Collections */}
          <div className="col-span-1 rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 shadow-xs flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] sm:text-xs font-bold text-slate-600 truncate">
                Collections
              </span>
              <div className="h-8 w-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                <FileCheck2 className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2.5 text-sm sm:text-lg font-extrabold text-slate-900 tracking-tight font-mono tabular-nums truncate">
              {formatCurrency(kpis.routeCollections)}
            </div>
          </div>

          {/* Card 3: Wallet */}
          <div
            onClick={() => navigate('/payments')}
            className="col-span-1 rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 shadow-xs hover:border-amber-300 transition-all flex flex-col justify-between cursor-pointer active:scale-[0.98] min-w-0"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] sm:text-xs font-bold text-slate-600 truncate">
                Cash Wallet
              </span>
              <div className="h-8 w-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <Banknote className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2.5 space-y-1">
              <div className="text-sm sm:text-lg font-extrabold text-slate-900 tracking-tight font-mono tabular-nums truncate">
                {formatCurrency(kpis.walletCashInHand)}
              </div>
              {kpis.overdueHandoverCount > 0 ? (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                  <Clock className="w-2.5 h-2.5" /> {kpis.overdueHandoverCount} &gt;24h
                </span>
              ) : kpis.pendingHandoverCount > 0 ? (
                <span className="inline-block text-[10px] font-medium text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                  {kpis.pendingHandoverCount} unhanded
                </span>
              ) : null}
            </div>
          </div>

          {/* Card 4: Earned Incentive */}
          <div
            onClick={() => navigate('/my-performance')}
            className="col-span-1 rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 shadow-xs hover:border-primary/40 transition-all flex flex-col justify-between cursor-pointer active:scale-[0.98] min-w-0"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] sm:text-xs font-bold text-slate-600 truncate">
                Est. Incentive
              </span>
              <div className="h-8 w-8 rounded-xl bg-primary-light text-primary flex items-center justify-center shrink-0">
                <Target className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2.5 space-y-0.5">
              {kpis.incentiveEligible && kpis.earnedIncentive != null ? (
                <>
                  <div className="text-sm sm:text-lg font-extrabold text-slate-900 tracking-tight font-mono tabular-nums truncate">
                    {formatCurrency(kpis.earnedIncentive)}
                  </div>
                  {kpis.incentiveSchemeLabel && (
                    <div className="text-[10px] text-slate-400 truncate">{kpis.incentiveSchemeLabel}</div>
                  )}
                </>
              ) : (
                <span className="inline-block text-xs font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                  No Active Scheme
                </span>
              )}
            </div>
          </div>

          {/* Card 5: Overdue Accounts */}
          <div
            onClick={() => navigate('/payments/collect?filter=OVERDUE')}
            className="col-span-2 sm:col-span-1 rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 shadow-xs hover:border-rose-300 transition-all flex flex-col justify-between cursor-pointer active:scale-[0.98] min-w-0"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] sm:text-xs font-bold text-slate-600 truncate">
                Overdue Dealers
              </span>
              <div className="h-8 w-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertCircle className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2.5 text-sm sm:text-lg font-extrabold text-rose-600 tracking-tight tabular-nums">
              {kpis.overdueDealersCount} {kpis.overdueDealersCount === 1 ? 'Dealer' : 'Dealers'}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Main Dashboard Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* Priority Section: Next 7 Days Collections Due */}
        <div className="lg:col-span-2 rounded-2xl border border-amber-300/90 bg-gradient-to-br from-amber-500/[0.06] via-amber-50/30 to-white p-3.5 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-amber-200/70 pb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <Clock className="h-5 w-5 text-amber-700" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xs sm:text-sm font-bold text-amber-950 uppercase tracking-wide">
                    Next 7 Days Collections Due
                  </h2>
                  <Badge variant="destructive" className="bg-rose-600 text-white text-[10px] px-2 py-0.5 rounded-full font-bold">
                    {dueNext7DaysInvoices.length} Priority
                  </Badge>
                </div>
              </div>
            </div>
            <Link to="/payments/collect" className="self-start sm:self-auto">
              <Button size="sm" variant="outline" className="h-9 sm:h-8 text-xs font-semibold border-amber-300 text-amber-900 bg-white hover:bg-amber-100/70 rounded-xl">
                Route Planner <ArrowRight className="h-3 w-3 ml-1" />
              </Button>
            </Link>
          </div>

          {dueNext7DaysInvoices.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              <CheckCircle2 className="h-8 w-8 mx-auto text-emerald-500 mb-2" />
              All assigned dealer invoices are current for the next 7 days.
            </div>
          ) : (
            <div className="space-y-2.5">
              {dueNext7DaysInvoices.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-2xl bg-white border border-amber-200/80 shadow-2xs gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Link
                        to={`/customers/${inv.customerId}`}
                        className="text-xs sm:text-sm font-bold text-slate-900 hover:text-primary truncate max-w-[220px] sm:max-w-none"
                      >
                        {inv.customerName}
                      </Link>
                      <span className="font-mono text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-semibold">
                        {inv.customerCode}
                      </span>
                      <Badge
                        variant={inv.dueStatus === 'OVERDUE' || inv.dueStatus === 'DUE_TODAY' ? 'destructive' : 'outline'}
                        className={cn(
                          'text-[10px] px-2 py-0 rounded-full font-bold',
                          inv.dueStatus === 'DUE_TOMORROW' && 'bg-amber-500 text-white border-amber-500',
                          inv.dueStatus === 'WITHIN_TERMS' && 'bg-slate-50 text-slate-700 border-slate-200',
                        )}
                      >
                        {inv.dueStatusLabel}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-1 flex-wrap">
                      <span className="font-mono font-semibold text-slate-700">{inv.invoiceNumber}</span>
                      {inv.orderNumber && <span>· {inv.orderNumber}</span>}
                      <span>· {inv.contactPerson}</span>
                    </div>
                  </div>

                  {/* Mobile-Friendly Action Bar (40px+ touch targets) */}
                  <div className="flex items-center justify-between sm:justify-end gap-2.5 pt-2.5 sm:pt-0 border-t sm:border-0 border-slate-100">
                    <div className="text-left sm:text-right">
                      <span className="text-[10px] text-slate-400 font-medium uppercase block">Balance</span>
                      <span className="font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                        {formatCurrency(inv.balanceAmount)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={`tel:${inv.phone.replace(/[^0-9+]/g, '')}`}
                        className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 active:scale-95 transition-all"
                        title={`Call ${inv.contactPerson}`}
                      >
                        <Phone className="h-4 w-4" />
                      </a>
                      <SendWhatsAppButton
                        documentType="SALES_INVOICE"
                        documentId={inv.id}
                        fallbackPhone={inv.phone}
                        fallbackRecipientName={inv.customerName}
                        label="WhatsApp"
                        size="sm"
                        title="Send WhatsApp Invoice Reminder"
                        className="h-10 sm:h-9 px-2.5 rounded-xl text-xs"
                        customMessageBuilder={(_share, publicUrl) =>
                          buildInvoiceReminderMessage(inv, publicUrl)
                        }
                      />
                      <Button
                        size="sm"
                        onClick={() => navigate(`/payments/collect/${inv.customerId}?invoiceId=${inv.id}`)}
                        className="h-10 sm:h-9 px-3 text-xs font-bold bg-primary hover:bg-primary-hover text-primary-foreground rounded-xl gap-1 cursor-pointer"
                      >
                        <Banknote className="h-4 w-4" />
                        <span>Collect</span>
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Order Status Tracking */}
        <Card className="lg:col-span-1 rounded-2xl border border-slate-200/80 shadow-xs bg-white overflow-hidden">
          <CardHeader className="p-4 pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-bold text-slate-900">
              Recent Order Tracking
            </CardTitle>
            <Link to="/orders">
              <Button variant="ghost" size="sm" className="text-xs text-primary font-semibold gap-0.5 px-2 h-7 hover:bg-primary-light">
                All <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>

          <CardContent className="p-3.5 sm:p-4">
            <div className="space-y-3">
              {recentOrders.map((order) => (
                <div
                  key={order.id}
                  onClick={() => navigate('/orders')}
                  className="p-3.5 rounded-xl border border-slate-200/80 bg-white hover:border-slate-300 transition-all shadow-2xs space-y-2.5 cursor-pointer active:scale-[0.99]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono font-bold text-[11px] text-primary bg-primary-light/60 border border-primary/20 px-2 py-0.5 rounded-md whitespace-nowrap shrink-0">
                        {order.orderNumber}
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {order.customerName}
                      </span>
                    </div>
                    <Badge variant={order.statusVariant} className="text-[10px] rounded-full px-2 shrink-0">
                      {order.status}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>{order.createdAt}</span>
                    <span className="font-mono font-bold text-slate-800 tabular-nums">
                      {formatCurrency(order.totalAmount)}
                    </span>
                  </div>

                  <div className="pt-1 space-y-1.5">
                    {order.steps.map((step, idx) => (
                      <div
                        key={idx}
                        className={cn(
                          'flex items-center gap-2 text-xs',
                          step.state === 'done'
                            ? 'text-emerald-700 font-medium'
                            : step.state === 'current'
                            ? 'text-amber-700 font-bold'
                            : 'text-slate-400',
                        )}
                      >
                        <span className="flex h-4 w-4 items-center justify-center rounded-full shrink-0 text-[10px]">
                          {step.state === 'done' && (
                            <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500 text-white font-bold text-[9px]">
                              ✓
                            </span>
                          )}
                          {step.state === 'current' && (
                            <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-400 text-amber-900 font-black text-[9px] animate-pulse">
                              ●
                            </span>
                          )}
                          {step.state === 'pending' && (
                            <span className="h-3 w-3 rounded-full border border-slate-300" />
                          )}
                        </span>
                        <span className="truncate">{step.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
