import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, Outlet, useNavigate } from 'react-router-dom';
import {
  HomeIcon,
  Cog6ToothIcon,
  FolderIcon,
  ClipboardDocumentListIcon,
  UserCircleIcon,
  MagnifyingGlassIcon,
  Bars3Icon,
  XMarkIcon,
  ArrowLeftOnRectangleIcon,
  ChartBarSquareIcon,
  Squares2X2Icon,
  ListBulletIcon,
  BellIcon,
} from '@heroicons/react/24/outline';
import { useAuth } from '../hooks/AuthContext';
import { usePermissions } from '../hooks/usePermissions';

const NAV_GROUPS_BASE = [
  {
    label: 'Overview',
    items: [
      { name: 'Dashboard', href: '/dashboard', icon: HomeIcon },
      { name: 'My Work', href: '/my-work', icon: UserCircleIcon },
    ],
  },
  {
    label: 'Work',
    items: [
      { name: 'Tasks', href: '/tasks', icon: ClipboardDocumentListIcon },
      { name: 'Projects', href: '/projects', icon: FolderIcon },
      { name: 'Project tasks', href: '/project-tasks', icon: ListBulletIcon },
      { name: 'Phases', href: '/phases', icon: Squares2X2Icon },
    ],
  },
  {
    label: 'Insights',
    items: [
      { name: 'Team', href: '/team-performance', icon: ChartBarSquareIcon, requiresReports: true },
    ],
  },
  {
    label: 'System',
    items: [
      { name: 'Settings', href: '/settings', icon: Cog6ToothIcon },
    ],
  },
];

const MOBILE_PRIMARY = ['/dashboard', '/tasks', '/projects', '/my-work', '/settings'];

const MainLayout = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const searchInputRef = useRef(null);
  const notifRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, logout } = useAuth();
  const { roleLabel, canViewReports, loading: permLoading } = usePermissions();

  const navGroups = NAV_GROUPS_BASE.map((g) => ({
    ...g,
    items: g.items.filter((item) => !item.requiresReports || canViewReports),
  })).filter((g) => g.items.length > 0);

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      console.error(error);
    }
  };

  const runSearch = (raw = searchQuery) => {
    const q = String(raw || '').trim();
    if (!q) {
      navigate('/tasks');
      return;
    }
    navigate(`/tasks?q=${encodeURIComponent(q)}`);
  };

  useEffect(() => {
    setMobileMenuOpen(false);
    setNotifOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const onClick = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const NavLink = ({ item, onClick }) => {
    const active =
      location.pathname === item.href ||
      location.pathname.startsWith(`${item.href}/`);
    return (
      <Link
        to={item.href}
        onClick={onClick}
        className={active ? 'nav-item nav-item-active' : 'nav-item'}
      >
        <item.icon className="h-5 w-5 shrink-0 opacity-90" />
        {item.name}
      </Link>
    );
  };

  const SidebarBody = ({ onNavClick }) => (
    <>
      <div className="app-sidebar-brand">
        <img src="/project-icon.png" alt="" className="w-9 h-9 rounded-xl shadow-lg shadow-amber-500/20" />
        <div className="min-w-0">
          <p className="text-sm font-bold text-white tracking-tight truncate">BMS Tracker</p>
          <p className="text-[10px] text-amber-400/90 font-medium tracking-wide">SunKing · Tech Ops</p>
        </div>
      </div>
      <nav className="flex-1 px-2.5 py-3 overflow-y-auto">
        {navGroups.map((group) => (
          <div key={group.label}>
            <p className="nav-section">{group.label}</p>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavLink key={item.href} item={item} onClick={onNavClick} />
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="p-4 border-t border-white/8">
        <div className="flex items-center gap-3 px-1">
          <img
            src={
              currentUser?.photoURL ||
              `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser?.displayName || 'U')}&background=d97706&color=fff`
            }
            alt=""
            className="w-10 h-10 rounded-full ring-2 ring-amber-500/30 object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">
              {currentUser?.displayName || currentUser?.email?.split('@')[0]}
            </p>
            <p className="text-xs text-slate-400 truncate">
              {permLoading ? '…' : roleLabel}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-medium
            text-slate-400 hover:text-white hover:bg-white/5 rounded-xl transition-colors"
        >
          <ArrowLeftOnRectangleIcon className="h-5 w-5" />
          Sign out
        </button>
      </div>
    </>
  );

  const flatNav = navGroups.flatMap((g) => g.items);
  const mobileNav = flatNav.filter((i) => MOBILE_PRIMARY.includes(i.href));

  return (
    <div className="app-shell">
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative flex flex-col w-72 max-w-[85vw] h-full app-sidebar shadow-2xl z-50">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-4 right-3 p-2 text-slate-400 hover:text-white rounded-lg z-10"
            >
              <XMarkIcon className="h-6 w-6" />
            </button>
            <SidebarBody onNavClick={() => setMobileMenuOpen(false)} />
          </div>
        </div>
      )}

      <aside className="hidden lg:flex lg:flex-col w-[16.5rem] app-sidebar">
        <SidebarBody />
      </aside>

      <div className="app-main">
        <header className="app-topbar">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Bars3Icon className="h-6 w-6" />
            </button>
            <form
              className="relative max-w-md w-full hidden sm:block"
              onSubmit={(e) => {
                e.preventDefault();
                runSearch();
              }}
            >
              <MagnifyingGlassIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="form-input pl-10 pr-16 py-2 bg-slate-50/80 border-slate-200/80"
                placeholder="Search tasks… (⌘K)"
                aria-label="Search tasks"
              />
              <kbd className="absolute right-3 top-1/2 -translate-y-1/2 hidden md:inline text-[10px] font-semibold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                ⌘K
              </kbd>
            </form>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                className="relative p-2.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                aria-label="Notifications"
                onClick={() => setNotifOpen((v) => !v)}
              >
                <BellIcon className="h-5 w-5" />
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white shadow-xl z-50 p-4">
                  <p className="text-sm font-semibold text-slate-900">Notifications</p>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                    In-app alerts are coming soon. Outbound email still runs through Zapier when configured.
                  </p>
                </div>
              )}
            </div>
            <div className="hidden md:flex flex-col items-end mr-1">
              <p className="text-sm font-semibold text-slate-800 leading-tight">
                {currentUser?.displayName?.split(' ')[0] || 'User'}
              </p>
              <p className="text-[11px] text-slate-500">{roleLabel}</p>
            </div>
            <img
              src={
                currentUser?.photoURL ||
                `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser?.displayName || 'U')}&background=d97706&color=fff`
              }
              alt=""
              className="w-9 h-9 rounded-full ring-2 ring-slate-100 object-cover"
            />
          </div>
        </header>

        <main className="app-content">
          <div className="app-content-inner animate-fade-up">
            <Outlet />
          </div>
        </main>

        <nav className="fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-lg border-t border-slate-200 lg:hidden z-30 safe-area-pb">
          <div className="flex justify-around py-1.5 px-1">
            {mobileNav.map((item) => {
              const active = location.pathname === item.href;
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={`flex flex-col items-center py-1.5 px-2.5 text-[10px] font-semibold transition-colors min-w-0 ${
                    active ? 'text-amber-700' : 'text-slate-500'
                  }`}
                >
                  <item.icon className={`h-5 w-5 mb-0.5 ${active ? 'text-amber-600' : ''}`} />
                  <span className="truncate max-w-[4.5rem]">{item.name.split(' ')[0]}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
};

export default MainLayout;
