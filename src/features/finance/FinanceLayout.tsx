import { Suspense, useLayoutEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { PageLoadingFallback } from '../../components/common/PageLoadingFallback';
import './financeWorkspace.css';

export function FinanceLayout() {
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  const panel = [params.get('view'), params.get('grnId'), params.get('id')].join('/');
  const workspace = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    if (workspace.current) {
      workspace.current.scrollTop = 0;
      workspace.current.scrollLeft = 0;
    }
  }, [pathname, panel]);

  return (
    <main ref={workspace} className="finance-workspace relative h-full min-w-0 flex-1 overflow-y-auto px-3 py-4 sm:px-5 lg:px-6">
      <div className="finance-content mx-auto min-w-0 max-w-[96rem] pb-7">
        <Suspense fallback={<PageLoadingFallback />}>
          <Outlet />
        </Suspense>
      </div>
    </main>
  );
}
