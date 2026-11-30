import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  Clock,
  PoundSterling,
  CalendarRange,
  ShieldAlert,
  Building2,
  LogOut,
  User,
  ShieldCheck,
  CalendarDays,
  Ban,
  CreditCard,
  Gavel,
  Users,
  BarChart3,
  UserCog,
} from 'lucide-react';
import { clearClubSession, getCurrentStaff, getCurrentClubId } from '../lib/api';

const NAV_ITEMS = [
  { path: '/day-sheet', label: 'Day Sheet', icon: CalendarDays, screenId: 'A03' },
  { path: '/blocks', label: 'Blocks & Closures', icon: Ban, screenId: 'A05' },
  { path: '/courts', label: 'Courts & Facilities', icon: LayoutGrid, screenId: 'A06' },
  { path: '/hours', label: 'Hours & Slots', icon: Clock, screenId: 'A07' },
  { path: '/pricing', label: 'Pricing Rules', icon: PoundSterling, screenId: 'A08' },
  { path: '/booking-rules', label: 'Booking Rules', icon: CalendarRange, screenId: 'A09' },
  { path: '/cancellation', label: 'Cancellation Policy', icon: ShieldAlert, screenId: 'A10' },
  { path: '/memberships', label: 'Memberships', icon: Users, screenId: 'A11' },
  { path: '/payments', label: 'Payments & Payouts', icon: CreditCard, screenId: 'A12' },
  { path: '/reports', label: 'Reports & CSV', icon: BarChart3, screenId: 'A13' },
  { path: '/staff', label: 'Staff & Roles', icon: UserCog, screenId: 'A14' },
  { path: '/profile', label: 'Club Profile', icon: Building2, screenId: 'A15' },
  { path: '/platform-admin', label: 'Platform Admin', icon: Gavel, screenId: 'A16' },
];

export const AdminLayout: React.FC = () => {
  const navigate = useNavigate();
  const staff = getCurrentStaff();
  const clubId = getCurrentClubId();

  const handleLogout = () => {
    clearClubSession();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Sidebar Navigation */}
      <aside className="w-64 bg-slate-900 text-slate-200 flex flex-col border-r border-slate-800 flex-shrink-0">
        {/* Brand Header */}
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800">
          <img
            src="/brand/logo-admin-color-dark.png"
            alt="Rally Admin"
            className="h-8 w-auto object-contain"
          />
        </div>

        {/* Club Switcher / Context */}
        <div className="px-4 py-3 border-b border-slate-800/80 bg-slate-950/40">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-1">
            Current Club
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-white truncate">
              {clubId === 'club_wrfc' ? 'Wimbledon R&FC' : clubId}
            </span>
            <span className="text-[10px] bg-teal-900/60 text-teal-300 font-mono px-2 py-0.5 rounded border border-teal-700/50">
              {clubId}
            </span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-teal-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`
                }
              >
                <div className="flex items-center gap-3">
                  <Icon className="w-4 h-4 flex-shrink-0" />
                  <span>{item.label}</span>
                </div>
                <span className="text-[10px] font-mono opacity-70 bg-black/20 px-1.5 py-0.5 rounded">
                  {item.screenId}
                </span>
              </NavLink>
            );
          })}
        </nav>

        {/* Staff User Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-slate-800 flex items-center justify-center text-slate-300 border border-slate-700">
              <User className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">
                {staff ? `${staff.firstName || ''} ${staff.lastName || ''}`.trim() || staff.email : 'Club Manager'}
              </div>
              <div className="flex items-center gap-1 text-[11px] text-teal-400 capitalize">
                <ShieldCheck className="w-3 h-3" />
                <span>{staff?.role?.replace('club_', '') || 'Manager'}</span>
              </div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-rose-300 hover:bg-rose-950/40 border border-slate-800 hover:border-rose-900/60 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <header className="h-16 bg-white border-b border-slate-200 px-8 flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold text-slate-800">Club Operations Portal</h1>
            <span className="text-xs bg-slate-100 text-slate-600 font-mono px-2 py-0.5 rounded border border-slate-200">
              Europe/London
            </span>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              API Connected
            </span>
            <span className="text-slate-300">|</span>
            <span>Pilot: Wimbledon Racquets &amp; Fitness Club</span>
          </div>
        </header>

        <main className="flex-1 p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
