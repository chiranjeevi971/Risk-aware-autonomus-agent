import React, { createContext, useContext, useState, useEffect } from 'react';
import { authApi } from '../services/api';
import socketService from '../services/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('risk_agent_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('risk_agent_token'));
  const [preferences, setPreferences] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadUser() {
      if (token) {
        try {
          const res = await authApi.getMe();
          if (res.success) {
            setUser(res.user);
            setPreferences(res.preferences);
            localStorage.setItem('risk_agent_user', JSON.stringify(res.user));
            // Connect WebSocket with active token
            socketService.connect(token);
          }
        } catch (err) {
          console.warn('[AUTH CONTEXT] Session expired or invalid:', err.message);
          logout();
        }
      }
      setLoading(false);
    }
    loadUser();
  }, [token]);

  const login = async (email, password) => {
    const res = await authApi.login({ email, password });
    if (res.success) {
      setToken(res.token);
      setUser(res.user);
      setPreferences(res.preferences);
      localStorage.setItem('risk_agent_token', res.token);
      localStorage.setItem('risk_agent_user', JSON.stringify(res.user));
      socketService.connect(res.token);
      return res;
    }
  };

  const register = async (email, password, fullName) => {
    const res = await authApi.register({ email, password, fullName });
    if (res.success) {
      setToken(res.token);
      setUser(res.user);
      setPreferences(res.preferences);
      localStorage.setItem('risk_agent_token', res.token);
      localStorage.setItem('risk_agent_user', JSON.stringify(res.user));
      socketService.connect(res.token);
      return res;
    }
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setPreferences(null);
    localStorage.removeItem('risk_agent_token');
    localStorage.removeItem('risk_agent_user');
    socketService.disconnect();
  };

  const updatePreferences = async (newPrefs) => {
    const res = await authApi.updatePreferences(newPrefs);
    if (res.success) {
      setPreferences(res.preferences);
    }
    return res;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        preferences,
        loading,
        isAuthenticated: !!token && !!user,
        login,
        register,
        logout,
        updatePreferences,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
