// src/components/Layout.jsx
import { useState, useEffect } from 'react';
import { Link, useLocation, Outlet } from 'react-router-dom';
import {
  HomeIcon,
  ClipboardDocumentIcon,
  TruckIcon,
  CubeIcon,
  ChartBarIcon,
  Cog6ToothIcon,
  BellIcon,
  UserCircleIcon,
  MagnifyingGlassIcon,
  Bars3Icon,
  XMarkIcon,
  ArrowLeftOnRectangleIcon
} from '@heroicons/react/24/outline';

const MainLayout = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  
  const navigation = [
    { name: 'Dashboard', href: '/dashboard', icon: HomeIcon },
    { name: 'Purchase Request', href: '/', icon: ClipboardDocumentIcon },
    { name: 'Orders', href: '/orders', icon: ClipboardDocumentIcon },
    { name: 'Suppliers', href: '/suppliers', icon: TruckIcon },
    { name: 'Inventory', href: '/inventory', icon: CubeIcon },
    { name: 'Reports', href: '/reports', icon: ChartBarIcon },
    { name: 'Settings', href: '/settings', icon: Cog6ToothIcon },
  ];

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 10);
    };
    
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Mobile sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative flex flex-col w-64 max-w-sm bg-gradient-to-b from-indigo-900 to-indigo-800 shadow-xl z-50">
            <div className="flex items-center justify-between px-4 py-5 border-b border-indigo-600">
              <div className="flex items-center">
                <div className="bg-gray-200 border-2 border-dashed rounded-xl w-10 h-10" />
                <div className="ml-3 text-xl font-bold text-white">ProcureVision</div>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-md text-indigo-200 hover:text-white"
              >
                <XMarkIcon className="h-6 w-6" />
              </button>
            </div>
            <nav className="flex-1 px-2 py-4">
              {navigation.map((item) => (
                <Link
                  key={item.name}
                  to={item.href}
                  className={`flex items-center px-4 py-3 text-sm font-medium rounded-lg transition-all duration-200 ${
                    location.pathname === item.href
                      ? 'bg-indigo-700 text-white shadow-lg'
                      : 'text-indigo-200 hover:bg-indigo-600 hover:text-white'
                  }`}
                >
                  <item.icon className="mr-3 h-5 w-5" />
                  {item.name}
                </Link>
              ))}
            </nav>
            <div className="p-4 border-t border-indigo-600">
              <div className="flex items-center">
                <div className="bg-gray-200 border-2 border-dashed rounded-xl w-10 h-10" />
                <div className="ml-3">
                  <p className="text-sm font-medium text-white">Alex Morgan</p>
                  <p className="text-xs text-indigo-200">Procurement Manager</p>
                </div>
              </div>
              <button className="mt-4 w-full flex items-center justify-center px-4 py-2 text-sm font-medium text-indigo-200 hover:text-white">
                <ArrowLeftOnRectangleIcon className="h-5 w-5 mr-2" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop sidebar */}
      <div className="hidden lg:flex lg:flex-shrink-0">
        <div className="flex flex-col w-64 bg-gradient-to-b from-indigo-900 to-indigo-800">
          <div className="flex items-center justify-center h-20 flex-shrink-0 px-4">
            <div className="flex items-center">
              <div className="bg-gray-200 border-2 border-dashed rounded-xl w-10 h-10" />
              <div className="ml-3 text-xl font-bold text-white">ProcureVision</div>
            </div>
          </div>
          <nav className="flex-1 px-2 py-5">
            {navigation.map((item) => (
              <Link
                key={item.name}
                to={item.href}
                className={`flex items-center px-4 py-3 text-sm font-medium rounded-lg mb-1 transition-all duration-200 ${
                  location.pathname === item.href
                    ? 'bg-indigo-700 text-white shadow-lg'
                    : 'text-indigo-200 hover:bg-indigo-600 hover:text-white'
                }`}
              >
                <item.icon className="mr-3 h-5 w-5" />
                {item.name}
              </Link>
            ))}
          </nav>
          <div className="p-4 border-t border-indigo-600">
            <div className="flex items-center">
              <div className="bg-gray-200 border-2 border-dashed rounded-xl w-10 h-10" />
              <div className="ml-3">
                <p className="text-sm font-medium text-white">Alex Morgan</p>
                <p className="text-xs text-indigo-200">Procurement Manager</p>
              </div>
            </div>
            <button className="mt-4 w-full flex items-center justify-center px-4 py-2 text-sm font-medium text-indigo-200 hover:text-white">
              <ArrowLeftOnRectangleIcon className="h-5 w-5 mr-2" />
              Sign out
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-col flex-1 overflow-hidden">
        {/* Top bar */}
        <header className={`flex items-center justify-between px-4 py-3 bg-white border-b border-gray-200 lg:px-6 transition-all duration-300 ${scrolled ? 'shadow-md py-2' : ''}`}>
          <div className="flex items-center">
            <button
              type="button"
              className="p-2 mr-2 text-gray-500 rounded-md lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Bars3Icon className="h-6 w-6" />
            </button>
            <div className="relative w-64 hidden md:block">
              <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                <MagnifyingGlassIcon className="h-5 w-5 text-gray-400" />
              </div>
              <input
                type="text"
                className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg leading-5 bg-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent sm:text-sm"
                placeholder="Search orders, suppliers..."
              />
            </div>
          </div>
          
          <div className="flex items-center space-x-4">
            <button className="p-1 text-gray-500 hover:text-gray-700 relative">
              <BellIcon className="h-6 w-6" />
              <span className="sr-only">Notifications</span>
              <span className="absolute top-0 right-0 block h-2 w-2 rounded-full bg-red-500"></span>
            </button>
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="bg-gray-200 border-2 border-dashed rounded-xl w-8 h-8" />
              </div>
              <div className="ml-3 hidden md:block">
                <p className="text-sm font-medium text-gray-700">Alex Morgan</p>
                <p className="text-xs text-gray-500">Procurement Manager</p>
              </div>
            </div>
          </div>
        </header>

        {/* Main content */}
        <main className="flex-1 overflow-y-auto p-4 bg-gradient-to-b from-gray-50 to-gray-100 lg:p-6">
          <Outlet />
        </main>

        {/* Mobile bottom navigation */}
        <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 shadow-lg lg:hidden z-30">
          <div className="flex justify-around">
            {navigation.slice(0, 4).map((item) => (
              <Link
                key={item.name}
                to={item.href}
                className={`flex flex-col items-center py-2 px-4 text-xs transition-colors duration-200 ${
                  location.pathname === item.href
                    ? 'text-indigo-600'
                    : 'text-gray-500 hover:text-indigo-500'
                }`}
              >
                <item.icon className="h-6 w-6" />
                <span className="mt-1">{item.name}</span>
              </Link>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
};

export default MainLayout;