import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';
import { User } from '../types';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  loginWithGoogle: (credential: string) => Promise<{ user: User; isNewUser: boolean }>;
  register: (payload: {
    full_name: string;
    email: string;
    password: string;
    college?: string;
    department?: string;
    academic_year?: string;
    phone?: string;
  }) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('cc_token'));
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshUser = useCallback(async () => {
    const stored = localStorage.getItem('cc_token');
    if (!stored) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get<{ user: User }>('/auth/me');
      setUser(res.data.user);
      setToken(stored);
    } catch {
      localStorage.removeItem('cc_token');
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string): Promise<User> => {
    const res = await api.post<{ access_token: string; user: User }>('/auth/login', {
      email,
      password,
    });
    localStorage.setItem('cc_token', res.data.access_token);
    setToken(res.data.access_token);
    setUser(res.data.user);
    return res.data.user;
  };

  const loginWithGoogle = async (
    credential: string
  ): Promise<{ user: User; isNewUser: boolean }> => {
    const res = await api.post<{
      access_token: string;
      user: User;
      is_new_user?: boolean;
    }>('/auth/google', { credential });
    localStorage.setItem('cc_token', res.data.access_token);
    setToken(res.data.access_token);
    setUser(res.data.user);
    return { user: res.data.user, isNewUser: Boolean(res.data.is_new_user) };
  };

  const register = async (payload: {
    full_name: string;
    email: string;
    password: string;
    college?: string;
    department?: string;
    academic_year?: string;
    phone?: string;
  }): Promise<User> => {
    const res = await api.post<{ access_token: string; user: User }>('/auth/register', payload);
    localStorage.setItem('cc_token', res.data.access_token);
    setToken(res.data.access_token);
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = async () => {
    try {
      if (localStorage.getItem('cc_token')) {
        await api.post('/auth/logout');
      }
    } catch {
      // Ignore logout network error
    } finally {
      localStorage.removeItem('cc_token');
      setToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, token, loading, login, loginWithGoogle, register, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
