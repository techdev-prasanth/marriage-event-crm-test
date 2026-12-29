import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  CheckSquare,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface AppLayoutProps {
  children: ReactNode;
  title: string;
  breadcrumb?: string;
  action?: ReactNode;
}

export function AppLayout({ children, title, breadcrumb, action }: AppLayoutProps) {
  const { user, isManager, logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/leads', label: 'Leads', icon: CalendarDays, end: false },
    { to: '/approvals', label: 'Pending Approvals', icon: CheckSquare, end: false },
    ...(isManager
      ? [
          { to: '/team', label: 'Team', icon: Users, end: false },
          { to: '/audit-log', label: 'Audit History', icon: History, end: false },
        ]
      : []),
    { to: '/profile', label: 'Profile', icon: User, end: false },
  ];

  async function handleLogout() {
    await logout();
    notify('You have signed out.', 'info');
    navigate('/login');
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-[#E2E5E2]">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-[#E2E5E2] px-6">
          <Link
            to="/"
            onClick={() => setDrawerOpen(false)}
            className="font-display text-base font-semibold tracking-tight text-[#1B4332] whitespace-nowrap shrink-0"
          >
            Verdant Events
          </Link>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setDrawerOpen(false)}
            className="rounded-md p-1 text-[#646E68] hover:text-[#1C211E] lg:hidden cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav aria-label="Primary navigation" className="px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setDrawerOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#EAF0EC] text-[#1B4332]'
                      : 'text-[#4A544E] hover:bg-[#F0F2F0] hover:text-[#1C211E]'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#E2E5E2] p-4">
        <div className="px-2 pb-3">
          <p className="truncate text-sm font-medium text-[#1C211E]">
            {user?.full_name}
          </p>
          <p className="mt-0.5 truncate text-xs text-[#646E68]">
            {user?.organization_name}
            <span aria-hidden="true"> · </span>
            {user?.role === 'manager' ? 'Manager' : 'Employee'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-[#4A544E] hover:bg-[#F0F2F0] hover:text-[#9F2521] transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F7F5] lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[248px]">
        {sidebarContent}
      </aside>

      {/* Mobile slide-out drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-[#1C211E]/35"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-[264px] max-w-[85vw]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#E2E5E2] bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setDrawerOpen(true)}
              className="rounded-md border border-[#E2E5E2] p-2 text-[#1C211E] hover:bg-[#F0F2F0] lg:hidden cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              {breadcrumb && (
                <p className="hidden truncate text-xs text-[#646E68] sm:block">
                  {breadcrumb}
                </p>
              )}
              <h1 className="truncate font-display text-lg font-semibold text-[#1C211E]">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {action ? (
              action
            ) : location.pathname !== '/leads/new' ? (
              <Link
                to="/leads/new"
                className="inline-flex items-center gap-2 rounded-md bg-[#1B4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#143326] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>New Lead</span>
              </Link>
            ) : null}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
