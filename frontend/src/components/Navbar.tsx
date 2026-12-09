import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Sparkles, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getHomeRouteForRole } from './ProtectedRoute';

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const location = useLocation();

  const navItems = [
    { label: 'Home', to: '/' },
    { label: 'Explore Clubs', to: '/clubs' },
    { label: 'AI Match', to: user?.role === 'student' ? '/student/recommendations' : '/recommendations' },
    { label: 'Opportunities', to: '/opportunities' },
    { label: 'Community', to: '/community' },
    { label: 'History', to: '/history' },
    { label: 'About', to: '/about' },
    { label: 'Contact', to: '/contact' },
  ];

  return (
    <header className="fixed top-0 inset-x-0 z-50 px-3 sm:px-6 lg:px-10 pt-3">
      <nav className="max-w-7xl mx-auto rounded-2xl glass-panel-aubergine px-4 sm:px-6 py-3 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5 group shrink-0">
          <span className="w-9 h-9 rounded-xl bg-[#EAAA00] flex items-center justify-center text-[#3A0F34] shadow-marigold transition-transform duration-200 group-hover:scale-105">
            <Sparkles className="w-5 h-5" />
          </span>
          <span className="font-heading font-bold text-lg tracking-tight text-[#DDE3E8]">
            Club <span className="text-[#EAAA00]">Connect</span>
          </span>
        </Link>

        <div className="hidden xl:flex items-center gap-5 font-nav text-sm">
          {navItems.map((item) => {
            const active =
              location.pathname === item.to ||
              (item.to !== '/' && location.pathname.startsWith(item.to));
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`relative py-1 transition-colors duration-200 whitespace-nowrap ${
                  active
                    ? 'text-[#EAAA00] font-semibold'
                    : 'text-[#DDE3E8]/85 hover:text-[#EAAA00]'
                }`}
              >
                {item.label}
                <span
                  className={`absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[#EAAA00] transition-transform duration-200 origin-left ${
                    active ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                  }`}
                />
              </Link>
            );
          })}
        </div>

        <div className="hidden xl:flex items-center gap-2.5 font-nav text-sm shrink-0">
          {user ? (
            <>
              <Link
                to={getHomeRouteForRole(user.role)}
                className="px-4 py-2 rounded-xl btn-marigold text-xs sm:text-sm"
              >
                Dashboard
              </Link>
              <button
                onClick={logout}
                className="px-3.5 py-2 rounded-xl border border-[#DDE3E8]/25 text-[#DDE3E8] hover:border-[#EAAA00] hover:text-[#EAAA00] transition text-xs sm:text-sm"
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="px-3.5 py-2 rounded-xl text-[#DDE3E8] hover:text-[#EAAA00] transition"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="px-4 py-2 rounded-xl btn-marigold text-xs sm:text-sm"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="xl:hidden p-2 rounded-xl border border-[#DDE3E8]/25 text-[#DDE3E8] hover:border-[#EAAA00] hover:text-[#EAAA00] transition"
          aria-label="Toggle navigation menu"
        >
          {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </nav>

      {open && (
        <div className="xl:hidden max-w-7xl mx-auto mt-2 rounded-2xl glass-panel-aubergine p-4 flex flex-col gap-1.5 font-nav text-sm shadow-2xl">
          {navItems.map((item) => {
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className={`px-3 py-2.5 rounded-xl transition ${
                  active
                    ? 'bg-[#EAAA00] text-[#3A0F34] font-bold'
                    : 'text-[#DDE3E8] hover:bg-[#DDE3E8]/10 hover:text-[#EAAA00]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <div className="border-t border-[#DDE3E8]/15 my-1.5 pt-2.5 flex flex-col gap-2">
            {user ? (
              <>
                <Link
                  to={getHomeRouteForRole(user.role)}
                  onClick={() => setOpen(false)}
                  className="px-3 py-2.5 rounded-xl btn-marigold text-center"
                >
                  Open Dashboard
                </Link>
                <button
                  onClick={() => {
                    setOpen(false);
                    logout();
                  }}
                  className="px-3 py-2.5 rounded-xl border border-[#DDE3E8]/25 text-[#DDE3E8]"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setOpen(false)}
                  className="px-3 py-2.5 rounded-xl border border-[#DDE3E8]/25 text-center text-[#DDE3E8]"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setOpen(false)}
                  className="px-3 py-2.5 rounded-xl btn-marigold text-center"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
