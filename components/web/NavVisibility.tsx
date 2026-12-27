'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

type NavVisibilityCtx = {
  hidden: boolean;
  setHidden: (hidden: boolean) => void;
};

const Ctx = createContext<NavVisibilityCtx | null>(null);

export function NavVisibilityProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  const value = useMemo(() => ({ hidden, setHidden }), [hidden]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useNavVisibility() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useNavVisibility outside provider');
  return ctx;
}
