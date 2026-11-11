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
} from '@heroicons/react/24/outline';
import { useAuth } from '../hooks/AuthContext';
import NotificationBell from '../components/shared/NotificationBell';
import SectionErrorBoundary from '../components/shared/SectionErrorBoundary';
import { usePermissions } from '../hooks/usePermissions';
import { ROLES } from '../constants/roles';

/** v2 shell navigation (README §14.2) — PM/Kanban routes removed */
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
      { name: 'Requests', href: '/tasks', icon: ClipboardDocumentListIcon },
      { name: 'Projects', href: '/projects', icon: FolderIcon },
    ],
  },
  {
    label: 'System',
    items: [
      { name: 'Administration', href: '/settings', icon: Cog6ToothIcon, requiresAdmin: true },
    ],
  },
];

const MOBILE_PRIMARY = ['/dashboard', '/tasks', '/projects', '/my-work', '/settings'];

const MainLayout = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, logout } = useAuth();
  const { role, roleLabel, loading: permLoading } = usePermissions();

  const navGroups = NAV_GROUPS_BASE.map((g) => ({
    ...g,
    items: g.items.filter((item) => {
      if (item.requiresAdmin) return role === ROLES.ADMIN;
      return true;
    }),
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
        <span className="app-mark h-9 w-9 text-base" aria-hidden="true">B</span>
        <div className="min-w-0">
          <p className="text-sm font-bold text-white tracking-tight truncate">BMS Tracker</p>
          <p className="text-[10px] text-amber-400/90 font-medium tracking-wide">SunKing Business systems</p>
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
            <NotificationBell email={currentUser?.email} />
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
            <SectionErrorBoundary label="This page" resetKey={location.pathname}>
              <Outlet />
            </SectionErrorBoundary>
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
