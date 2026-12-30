import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, LogIn } from 'lucide-react';
import Navbar from '../components/Navbar';
import GoogleSignInButton from '../components/GoogleSignInButton';
import { getHomeRouteForRole } from '../components/ProtectedRoute';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';

export default function LoginPage() {
  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [resetMode, setResetMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetMsg, setResetMsg] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await login(email, password);
      navigate(getHomeRouteForRole(user.role), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Invalid credentials'));
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetMsg(null);
    try {
      const res = await api.post('/auth/forgot-password', { email: resetEmail });
      setResetMsg(
        res.data.dev_reset_token
          ? `${res.data.message} (Dev token: ${res.data.dev_reset_token})`
          : res.data.message
      );
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.post('/auth/reset-password', {
        token: resetToken,
        new_password: newPassword,
      });
      setResetMsg(res.data.message);
      setResetMode(false);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#FFFFFF] relative overflow-hidden">
      <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#007BA7]/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-[#FF2D95]/10 blur-3xl" />
      <Navbar />

      <main className="relative z-10 max-w-md mx-auto px-4 pt-36 pb-16">
        <div className="glass-panel rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5 border-white/15">
          <div className="space-y-1">
            <span className="inline-block px-3 py-1 rounded-full bg-[#FF2D95]/15 border border-[#FF2D95]/40 text-[#FF2D95] text-[11px] font-bold">
              Club Connect Portal
            </span>
            <h1 className="font-heading font-extrabold text-2xl sm:text-3xl text-[#FFFFFF] pt-1">
              {resetMode ? 'Reset Password' : 'Welcome Back'}
            </h1>
            <p className="text-xs sm:text-sm text-[#B0B0B0]">
              {resetMode
                ? 'Request a reset token and set a new password.'
                : 'Sign in to your Student, Club Head, or Admin workspace.'}
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-[#FF2D95]/15 border border-[#FF2D95]/45 text-[#FFFFFF] text-xs font-medium">
              {error}
            </div>
          )}
          {resetMsg && (
            <div className="p-3 rounded-xl bg-[#007BA7]/20 border border-[#007BA7]/50 text-[#FFFFFF] text-xs font-medium break-all">
              {resetMsg}
            </div>
          )}

          {!resetMode ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#FFFFFF] mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@college.edu"
                  className="w-full rounded-xl bg-white/[0.04] border border-white/15 px-4 py-2.5 text-sm text-[#FFFFFF] placeholder:text-[#B0B0B0]/50 focus:outline-none focus:border-[#007BA7]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#FFFFFF] mb-1.5">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl bg-white/[0.04] border border-white/15 px-4 py-2.5 text-sm text-[#FFFFFF] placeholder:text-[#B0B0B0]/50 focus:outline-none focus:border-[#007BA7]"
                />
              </div>

              <div className="flex items-center justify-between text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setResetMode(true);
                    setError(null);
                  }}
                  className="text-[#007BA7] hover:text-[#FF2D95] underline transition"
                >
                  Forgot password?
                </button>
                <Link to="/register" className="text-[#B0B0B0] hover:text-[#FFFFFF] transition">
                  Create student account →
                </Link>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl btn-cerulean font-nav text-sm flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <LogIn className="w-4 h-4" />
                <span>{loading ? 'Signing in...' : 'Sign In'}</span>
              </button>

              <GoogleSignInButton
                text="signin_with"
                disabled={loading}
                onError={(msg) => setError(msg)}
                onCredential={async (credential) => {
                  setError(null);
                  setLoading(true);
                  try {
                    const { user } = await loginWithGoogle(credential);
                    navigate(getHomeRouteForRole(user.role), { replace: true });
                  } finally {
                    setLoading(false);
                  }
                }}
              />
            </form>
          ) : (
            <div className="space-y-5">
              <form onSubmit={handleRequestReset} className="space-y-3">
                <label className="block text-xs font-semibold text-[#FFFFFF]">Account Email</label>
                <div className="flex gap-2">
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="student@college.edu"
                    className="flex-1 rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2 text-sm text-[#FFFFFF] focus:outline-none focus:border-[#007BA7]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl btn-dark text-xs font-semibold"
                  >
                    Send Token
                  </button>
                </div>
              </form>

              <form onSubmit={handleConfirmReset} className="space-y-3 pt-3 border-t border-white/10">
                <input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste reset token"
                  className="w-full rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2 text-sm text-[#FFFFFF] focus:outline-none focus:border-[#007BA7]"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 8 chars)"
                  className="w-full rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2 text-sm text-[#FFFFFF] focus:outline-none focus:border-[#007BA7]"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl btn-cerulean text-sm flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-4 h-4" /> Update Password
                </button>
              </form>

              <button
                type="button"
                onClick={() => setResetMode(false)}
                className="text-xs font-semibold text-[#B0B0B0] hover:text-[#FFFFFF]"
              >
                ← Back to Login
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
