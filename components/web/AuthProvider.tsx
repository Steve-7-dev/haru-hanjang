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
import { invalidateAppData } from '@/lib/client/queryCache';

type AuthCtx = {
  user: ApiUser | null;
  loading: boolean;
  verificationRequired: boolean;
  refresh: () => Promise<void>;
  setUser: (u: ApiUser | null) => void;
  logout: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({
  children,
  initialUser = null,
  initialReady = false,
}: {
  children: ReactNode;
  initialUser?: ApiUser | null;
  initialReady?: boolean;
}) {
  const [user, setUser] = useState<ApiUser | null>(initialUser);
  const [loading, setLoading] = useState(!initialReady);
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
    if (initialReady) {
      void apiGet<{ verificationRequired?: boolean }>('/api/auth/me')
        .then((data) => setVerificationRequired(Boolean(data.verificationRequired)))
        .catch(() => undefined);
      return;
    }
    void refresh();
  }, [initialReady, refresh]);

  const logout = useCallback(async () => {
    try {
      await apiPostJson('/api/auth/logout', {});
    } finally {
      invalidateAppData();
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
