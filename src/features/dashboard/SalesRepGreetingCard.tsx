import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Users } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { UserAvatar } from '../../components/common/UserAvatar';

export interface SalesRepGreetingCardProps {
  areaName?: string;
  assignedDealersCount?: number;
}

export function SalesRepGreetingCard({
  areaName,
  assignedDealersCount,
}: SalesRepGreetingCardProps) {
  const { currentUser } = useAuth();

  const greetingMessage = useMemo(() => {
    const hour = new Date().getHours();
    let timeOfDay = 'Good morning';
    if (hour >= 12 && hour < 17) {
      timeOfDay = 'Good afternoon';
    } else if (hour >= 17) {
      timeOfDay = 'Good evening';
    }
    const firstName = currentUser?.name?.split(' ')[0] || 'Sales Rep';
    return `${timeOfDay}, ${firstName}`;
  }, [currentUser?.name]);

  const resolvedArea = areaName || currentUser?.areaName || 'Assigned Territory';
  const territoryName = resolvedArea.toLowerCase().includes('territory')
    ? resolvedArea
    : `${resolvedArea} Territory`;
  const dealersCount = assignedDealersCount ?? currentUser?.assignedCustomersCount ?? 0;

  return (
    <div className="sales-rep-mobile-greeting relative p-5 pb-7 text-white rounded-t-none rounded-b-[2rem] overflow-hidden transition-all shadow-md shadow-slate-900/10 border-none">
      {/* Subtle Decorative Ambient Waves */}
      <div className="absolute -top-12 -right-12 w-44 h-44 rounded-full bg-white/10 blur-2xl pointer-events-none" />
      <div className="absolute -bottom-10 -left-10 w-36 h-36 rounded-full bg-white/5 blur-xl pointer-events-none" />

      <div className="flex items-start justify-between gap-3 relative z-10">
        <div className="min-w-0 flex-1">
          <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-white leading-tight truncate">
            {greetingMessage}
          </h1>

          <div className="flex items-center gap-1.5 text-xs text-white/90 font-medium mt-1 truncate">
            <MapPin className="h-3.5 w-3.5 text-rose-300 shrink-0" />
            <span className="truncate">{territoryName}</span>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-white/85 font-medium mt-1.5 flex-wrap">
            <div className="flex items-center gap-1 shrink-0">
              <Users className="h-3 w-3 text-sky-300 shrink-0" />
              <span>{dealersCount} Assigned Dealers</span>
            </div>
            <span className="opacity-40">•</span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-200 bg-emerald-500/20 px-1.5 py-0.5 rounded-md border border-emerald-400/30">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Active Route
            </span>
          </div>
        </div>

        <Link
          to="/profile"
          title="View Profile"
          className="h-10 w-10 rounded-xl bg-white/15 p-0.5 shadow-sm ring-1 ring-white/30 shrink-0 overflow-hidden flex items-center justify-center"
        >
          <UserAvatar
            src={currentUser?.avatarUrl || currentUser?.avatar}
            name={currentUser?.name}
            className="h-full w-full rounded-[10px] bg-white text-primary text-xs"
          />
        </Link>
      </div>
    </div>
  );
}
