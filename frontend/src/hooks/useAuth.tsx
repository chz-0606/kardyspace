import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { ApiError } from '@/lib/api/client';
import { clearArtworkMetricsCache } from '@/lib/shelfLayout';

interface AuthContextValue {
  authenticated: boolean;
  username: string | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * 站主登录态上下文（v2）
 * - 监听 401 失效事件，退出与会话过期均在 finally 强制清空本地登录态
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(false);
  const [username, setUsername] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getMe()
      .then((res) => {
        setAuthenticated(res.authenticated);
        setUsername(res.username);
      })
      .catch(() => {
        setAuthenticated(false);
        setUsername(null);
      })
      .finally(() => setLoading(false));

    const onExpired = () => {
      clearArtworkMetricsCache();
      setAuthenticated(false);
      setUsername(null);
    };
    window.addEventListener('kardy-auth-expired', onExpired);
    return () => window.removeEventListener('kardy-auth-expired', onExpired);
  }, []);

  const login = async (u: string, p: string) => {
    const res = await api.login(u, p);
    setAuthenticated(res.authenticated);
    setUsername(res.username);
  };

  const logout = async () => {
    try {
      await api.logout();
      clearArtworkMetricsCache();
      setAuthenticated(false);
      setUsername(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearArtworkMetricsCache();
        setAuthenticated(false);
        setUsername(null);
        return;
      }
      throw err;
    }
  };

  const logoutAll = async () => {
    try {
      await api.logoutAll();
      clearArtworkMetricsCache();
      setAuthenticated(false);
      setUsername(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearArtworkMetricsCache();
        setAuthenticated(false);
        setUsername(null);
        return;
      }
      throw err;
    }
  };

  return (
    <AuthContext.Provider value={{ authenticated, username, loading, login, logout, logoutAll }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth 必须在 AuthProvider 内使用');
  return ctx;
}
