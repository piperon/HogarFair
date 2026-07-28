import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, setToken, getToken } from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Rehidratar sesión al cargar
  useEffect(() => {
    (async () => {
      if (!getToken()) {
        setLoading(false);
        return;
      }
      try {
        const { user } = await api.get('/api/auth/me');
        setUser(user);
      } catch {
        setToken(null);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const applyAuth = useCallback((data) => {
    if (data.token) setToken(data.token);
    if (data.user) setUser(data.user);
  }, []);

  const login = useCallback(
    async (identifier, password) => {
      const data = await api.post('/api/auth/login', { identifier, password });
      applyAuth(data);
    },
    [applyAuth]
  );

  const register = useCallback(
    async (username, email, password) => {
      const data = await api.post('/api/auth/register', { username, email, password });
      applyAuth(data);
    },
    [applyAuth]
  );

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  // Refresca datos del usuario (p.ej. tras crear/unirse a un hogar)
  const refreshUser = useCallback(async () => {
    const { user } = await api.get('/api/auth/me');
    setUser(user);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout, applyAuth, refreshUser, setUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
