'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { apiGet, apiPostJson, type ApiUser } from '@/lib/client/api';

type AuthCtx = {
  user: ApiUser | null;
  loading: boolean;
  verificationRequired: boolean;
  refresh: () => Promise<void>;
  setUser: (u: ApiUser | null) => void;
  logout: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<ApiUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [verificationRequired, setVerificationRequired] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const data = await apiGet<{ user: ApiUser | null; verificationRequired?: boolean }>(
        '/api/auth/me',
      );
      setUser(data.user);
      setVerificationRequired(Boolean(data.verificationRequired));
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      await apiPostJson('/api/auth/logout', {});
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, verificationRequired, refresh, setUser, logout }),
    [user, loading, verificationRequired, refresh, logout],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth outside provider');
  return ctx;
}
