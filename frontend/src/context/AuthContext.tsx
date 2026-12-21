import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { clearStoredTokens, getStoredTokens, setStoredTokens } from '../api/client';
import { authService } from '../api/services';
import type { LoginResponse, User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (
    identifier: string,
    password: string,
    remember?: boolean,
    loginCategory?: 'student' | 'staff' | 'admin'
  ) => Promise<LoginResponse>;
  verifyMfa: (mfaSessionToken: string, code: string) => Promise<LoginResponse>;
  refreshUser: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [remember, setRemember] = useState(true);

  const refreshUser = useCallback(async () => {
    const u = await authService.getCurrentUser();
    setUser(u);
  }, []);

  useEffect(() => {
    const { access } = getStoredTokens();
    if (!access) {
      setLoading(false);
      return;
    }
    authService
      .getCurrentUser()
      .then((u) => setUser(u))
      .catch(() => clearStoredTokens())
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(
    async (
      identifier: string,
      password: string,
      rememberMe = true,
      loginCategory?: 'student' | 'staff' | 'admin'
    ) => {
      setRemember(rememberMe);
      const res = await authService.login(identifier, password, loginCategory);
      if (!res.mfa_required && res.tokens && res.user) {
        setStoredTokens(res.tokens.access, res.tokens.refresh, rememberMe);
        setUser(res.user);
      }
      return res;
    },
    []
  );

  const verifyMfa = useCallback(
    async (mfaSessionToken: string, code: string) => {
      const res = await authService.verifyMfa(mfaSessionToken, code);
      if (res.tokens && res.user) {
        setStoredTokens(res.tokens.access, res.tokens.refresh, remember);
        setUser(res.user);
      }
      return res;
    },
    [remember]
  );

  const logout = useCallback(() => {
    void authService.logout();
    clearStoredTokens();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, verifyMfa, refreshUser, setUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
