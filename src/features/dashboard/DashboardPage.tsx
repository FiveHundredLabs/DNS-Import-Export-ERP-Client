import { useAuth } from '../../hooks/useAuth';
import { DirectorDashboard } from './DirectorDashboard';
import { ManagerDashboard } from './ManagerDashboard';
import { SalesManagerDashboard } from './SalesManagerDashboard';
import { SalesRepDashboard } from './SalesRepDashboard';
import { AreaManagerDashboard } from './AreaManagerDashboard';
import { FinanceManagerDashboard } from './FinanceManagerDashboard';
import { PurchasingDashboard } from '../purchasing/PurchasingDashboard';
import { ShowroomManagerDashboard } from './ShowroomManagerDashboard';
import { StockKeeperDashboard } from './StockKeeperDashboard';
import { StockManagerDashboard } from './StockManagerDashboard';
import { CashierStandaloneNotice } from '../pos/CashierStandaloneNotice';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { CheckCircle2 } from 'lucide-react';

export function DashboardPage() {
  const { currentUser, role } = useAuth();

  if (role === 'CASHIER' || role === 'SHOWROOM_CASHIER') {
    return <CashierStandaloneNotice />;
  }

  if (role === 'DIRECTOR') {
    return <DirectorDashboard />;
  }

  if (role === 'MANAGER') {
    return <ManagerDashboard />;
  }

  if (role === 'SALES_MANAGER') {
    return <SalesManagerDashboard />;
  }

  if (role === 'SALES_REP') {
    return <SalesRepDashboard />;
  }

  if (role === 'AREA_MANAGER') {
    return <AreaManagerDashboard />;
  }

  if (role === 'PURCHASING_OFFICER' || role === 'PURCHASING_MANAGER') {
    return <PurchasingDashboard />;
  }

  if (role === 'SHOWROOM_MANAGER') {
    return <ShowroomManagerDashboard />;
  }

  if (role === 'STOCK_KEEPER') {
    return <StockKeeperDashboard />;
  }

  if (role === 'STOCK_MANAGER') {
    return <StockManagerDashboard />;
  }

  if (role === 'FINANCE_MANAGER' || role === 'FINANCE_OFFICER') {
    return <FinanceManagerDashboard />;
  }

  // Fallback for any unrecognized role
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          {String(role).replace(/_/g, ' ')} Workspace
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Authenticated as <span className="font-semibold text-slate-700">{currentUser?.name}</span>
        </p>
      </div>
      <Card className="bg-white border border-slate-200/80 rounded-2xl shadow-sm p-6">
        <CardHeader className="p-0 pb-3">
          <CardTitle className="text-base font-semibold text-slate-900">Role Workspace</CardTitle>
        </CardHeader>
        <CardContent className="p-0 text-xs text-slate-600 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          Use the left navigation sidebar to access authorized modules for your role.
        </CardContent>
      </Card>
    </div>
  );
}
