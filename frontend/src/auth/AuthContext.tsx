import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, setUnauthorizedHandler, tokenStore } from "../api/client";
import type { Me } from "../api/types";

interface AuthState {
  me: Me | null;
  /** True until we know whether a stored token is still valid. */
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setToken: (token: string) => void;
  setMe: (me: Me) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(() => !!tokenStore.get());

  const clear = useCallback(() => {
    tokenStore.set(null);
    setMe(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(clear);
    if (!tokenStore.get()) return;
    api
      .me()
      .then(setMe)
      .catch(() => clear())
      .finally(() => setLoading(false));
  }, [clear]);

  const login = useCallback(async (username: string, password: string) => {
    const { access_token } = await api.login({ username, password });
    tokenStore.set(access_token);
    setMe(await api.me());
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      /* token may already be invalid */
    }
    clear();
  }, [clear]);

  const setToken = useCallback((token: string) => tokenStore.set(token), []);

  const value = useMemo(
    () => ({ me, loading, login, logout, setToken, setMe }),
    [me, loading, login, logout, setToken],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
