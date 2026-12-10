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
      <nav className="max-w-7xl mx-auto rounded-2xl glass-panel border border-white/10 px-4 sm:px-6 py-3 flex items-center justify-between shadow-glass">
        <Link to="/" className="flex items-center gap-2.5 group shrink-0">
          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#007BA7] to-[#FF2D95] flex items-center justify-center text-[#FFFFFF] shadow-blueGlow transition-transform duration-200 group-hover:scale-105">
            <Sparkles className="w-5 h-5" />
          </span>
          <span className="font-heading font-bold text-lg tracking-tight text-[#FFFFFF]">
            Club <span className="text-[#007BA7]">Connect</span>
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
                    ? 'text-[#007BA7] font-semibold'
                    : 'text-[#B0B0B0] hover:text-[#FFFFFF]'
                }`}
              >
                {item.label}
                <span
                  className={`absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-gradient-to-r from-[#007BA7] to-[#FF2D95] transition-transform duration-200 origin-left ${
                    active ? 'scale-x-100' : 'scale-x-0'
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
                className="px-4 py-2 rounded-xl btn-cerulean text-xs sm:text-sm"
              >
                Dashboard
              </Link>
              <button
                onClick={logout}
                className="px-3.5 py-2 rounded-xl btn-dark text-xs sm:text-sm"
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="px-3.5 py-2 rounded-xl text-[#B0B0B0] hover:text-[#007BA7] transition"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="px-4 py-2 rounded-xl btn-cerulean text-xs sm:text-sm"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="xl:hidden p-2 rounded-xl border border-white/15 text-[#FFFFFF] hover:border-[#007BA7] hover:text-[#007BA7] transition"
          aria-label="Toggle navigation menu"
        >
          {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </nav>

      {open && (
        <div className="xl:hidden max-w-7xl mx-auto mt-2 rounded-2xl glass-panel p-4 flex flex-col gap-1.5 font-nav text-sm shadow-2xl">
          {navItems.map((item) => {
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className={`px-3 py-2.5 rounded-xl transition ${
                  active
                    ? 'bg-[#007BA7] text-[#FFFFFF] font-semibold shadow-blueGlow'
                    : 'text-[#B0B0B0] hover:bg-white/5 hover:text-[#FFFFFF]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <div className="border-t border-white/10 my-1.5 pt-2.5 flex flex-col gap-2">
            {user ? (
              <>
                <Link
                  to={getHomeRouteForRole(user.role)}
                  onClick={() => setOpen(false)}
                  className="px-3 py-2.5 rounded-xl btn-cerulean text-center"
                >
                  Open Dashboard
                </Link>
                <button
                  onClick={() => {
                    setOpen(false);
                    logout();
                  }}
                  className="px-3 py-2.5 rounded-xl btn-dark text-center"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setOpen(false)}
                  className="px-3 py-2.5 rounded-xl btn-dark text-center"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setOpen(false)}
                  className="px-3 py-2.5 rounded-xl btn-cerulean text-center"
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
