import { ArrowUpRight, FileBarChart2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';

interface ReportLink {
  to: string;
  title: string;
  description: string;
}

interface ReportNavigationTabProps {
  title: string;
  description: string;
  reports: ReportLink[];
}

export function ReportNavigationTab({ title, description, reports }: ReportNavigationTabProps) {
  return (
    <section className="space-y-4" aria-label={title}>
      <header>
        <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
        <p className="mt-1 text-sm text-slate-600">{description}</p>
      </header>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {reports.map((report) => (
          <Link key={report.to} to={report.to} className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            <Card className="h-full transition-colors group-hover:border-primary/40 group-hover:bg-slate-50">
              <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <FileBarChart2 className="h-4 w-4 shrink-0 text-primary" />
                  {report.title}
                </CardTitle>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 transition-colors group-hover:text-primary" />
              </CardHeader>
              <CardContent className="text-sm text-slate-600">{report.description}</CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </section>
  );
}
