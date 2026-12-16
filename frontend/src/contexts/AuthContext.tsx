import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';
import { applyFontSize, type FontSize } from '../services/fontSize';
import { syncPushSubscription } from '../services/push';

export interface User {
  id: number;
  name: string;
  nickname?: string | null;
  email: string;
  bio?: string | null;
  status_text?: string | null;
  avatar?: string | null;
  theme_color?: string;
  /** Nulo: a conta nunca escolheu, vale o tamanho salvo no aparelho. */
  font_size?: FontSize | null;
  notifications_enabled?: boolean;
}

// Tema de contas novas e de aparelhos sem tema salvo
export const DEFAULT_THEME = 'indigo';

// swatch: cor fixa da amostra (as classes indigo-* mudam com o tema ativo)
export const THEME_OPTIONS = [
  { id: 'indigo', label: 'Índigo', swatch: 'bg-[#4f46e5]' },
  { id: 'orange', label: 'Laranja', swatch: 'bg-[#ea580c]' },
  { id: 'emerald', label: 'Esmeralda', swatch: 'bg-[#059669]' },
  { id: 'blue', label: 'Azul', swatch: 'bg-[#2563eb]' },
  { id: 'rose', label: 'Rubi', swatch: 'bg-[#e11d48]' },
  { id: 'amber', label: 'Âmbar', swatch: 'bg-[#d97706]' },
  { id: 'slate', label: 'Grafite', swatch: 'bg-[#334155]' },
];

export function applyThemeColor(color?: string | null) {
  const theme = color || localStorage.getItem('colabtask_theme') || DEFAULT_THEME;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('colabtask_theme', theme);
}

interface AuthContextData {
  user: User | null;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
  loading: boolean;
  login: (token: string, userData: User) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextData>({} as AuthContextData);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('pwa_token');
    if (!token) {
      setLoading(false);
      return;
    }

    api
      .get('/user')
      .then((res) => {
        setUser(res.data);
        applyThemeColor(res.data.theme_color);
        applyFontSize(res.data.font_size);
        // Só reinscreve se a permissão já foi dada: pedir sem clique é ignorado
        // (iOS/Firefox) ou faz o Chrome bloquear de vez.
        if (res.data.notifications_enabled !== false) {
          syncPushSubscription();
        }
      })
      .catch(() => localStorage.removeItem('pwa_token'))
      .finally(() => setLoading(false));
  }, []);

  const login = (token: string, userData: User) => {
    localStorage.setItem('pwa_token', token);
    setUser(userData);
    applyThemeColor(userData.theme_color);
    applyFontSize(userData.font_size);
    if (userData.notifications_enabled !== false) {
      syncPushSubscription();
    }
  };

  const logout = async () => {
    try {
      await api.post('/logout');
    } finally {
      localStorage.removeItem('pwa_token');
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, setUser, loading, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);