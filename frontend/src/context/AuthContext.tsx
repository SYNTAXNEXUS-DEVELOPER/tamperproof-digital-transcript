import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { clearStoredTokens, getStoredTokens, setStoredTokens } from '../api/client';
import { authService } from '../api/services';
import type { LoginResponse, User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<LoginResponse>;
  verifyMfa: (mfaSessionToken: string, code: string) => Promise<LoginResponse>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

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

  const login = useCallback(async (email: string, password: string) => {
    const res = await authService.login(email, password);
    if (!res.mfa_required && res.tokens && res.user) {
      setStoredTokens(res.tokens.access, res.tokens.refresh);
      setUser(res.user);
    }
    return res;
  }, []);

  const verifyMfa = useCallback(async (mfaSessionToken: string, code: string) => {
    const res = await authService.verifyMfa(mfaSessionToken, code);
    if (res.tokens && res.user) {
      setStoredTokens(res.tokens.access, res.tokens.refresh);
      setUser(res.user);
    }
    return res;
  }, []);

  const logout = useCallback(() => {
    clearStoredTokens();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, verifyMfa, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
