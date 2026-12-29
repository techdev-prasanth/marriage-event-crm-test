import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, onUnauthorized, setAccessToken } from '../api/client';
import type { UserProfile } from '../types/crm';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isManager: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  signup: (payload: {
    business_name: string;
    full_name: string;
    email: string;
    password: string;
    confirm_password: string;
  }) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<UserProfile | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    onUnauthorized(clearSession);
  }, [clearSession]);

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      try {
        const res = await api.post('/auth/token/refresh/', {});
        if (!active) return;
        if (res.data?.access && res.data?.user) {
          setAccessToken(res.data.access);
          setUser(res.data.user);
        }
      } catch {
        if (active) {
          clearSession();
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    restoreSession();
    return () => {
      active = false;
    };
  }, [clearSession]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.post('/auth/token/', { email, password });
    setAccessToken(res.data.access);
    setUser(res.data.user);
    return res.data.user as UserProfile;
  }, []);

  const signup = useCallback(
    async (payload: {
      business_name: string;
      full_name: string;
      email: string;
      password: string;
      confirm_password: string;
    }) => {
      const res = await api.post('/auth/signup/', payload);
      setAccessToken(res.data.access);
      setUser(res.data.user);
      return res.data.user as UserProfile;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout/', {});
    } catch {
      // Clear local session regardless of network outcome.
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const refreshProfile = useCallback(async () => {
    try {
      const res = await api.get('/auth/me/');
      setUser(res.data);
      return res.data as UserProfile;
    } catch {
      return null;
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isManager: user?.role === 'manager',
      login,
      signup,
      logout,
      refreshProfile,
    }),
    [user, loading, login, signup, logout, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
