import { cache } from '../services/cache';
import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Sun, Layers, Bell, User, Users, Settings, ChevronRight, type LucideIcon } from 'lucide-react';
import api from '../services/api';
import { useLockBodyScroll } from './BottomSheetModal';
import { MAIN_ROUTES, type MainRoute } from '../utils/swipe';

const SOCIAL_ROUTES = ['/profile', '/friends', '/settings', '/terms'];

// A ordem vem de MAIN_ROUTES: é a mesma do gesto lateral entre as abas
const NAV_ITEMS: Record<MainRoute, { icon: LucideIcon; label: string }> = {
  '/': { icon: Sun, label: 'Meu Painel' },
  '/spaces': { icon: Layers, label: 'Espaços' },
  '/notifications': { icon: Bell, label: 'Alertas' },
};

export const BottomMenu: React.FC = () => {

  const [unreadCount, setUnreadCount] = useState<number>(() => {
    const cached = cache.get<any[]>('notifications_list', []);
    return cached.filter((n: any) => !n.read_at).length;
  });

  // Guarda a rota em que o menu foi aberto; se a rota mudar (inclusive pelo voltar do navegador),
  // o menu fecha durante o próprio render, sem esperar um efeito.
  const [socialOpenAt, setSocialOpenAt] = useState<string | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  if (socialOpenAt !== null && socialOpenAt !== location.pathname) {
    setSocialOpenAt(null);
  }
  const socialOpen = socialOpenAt !== null;
  const setSocialOpen = (open: boolean) => setSocialOpenAt(open ? location.pathname : null);

  useLockBodyScroll(socialOpen);

  // O cleanup do lock (que restaura o scroll anterior) roda antes deste efeito:
  // a nova rota sempre abre no topo.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    const fetchUnread = () => {
      api
        .get('/notifications')
        .then((res) => {
          cache.set('notifications_list', res.data);
          const unread = res.data.filter((n: any) => !n.read_at).length;
          setUnreadCount(unread);
        })
        .catch(() => {});
    };

    fetchUnread();
    window.addEventListener('notificationsUpdated', fetchUnread);
    return () => window.removeEventListener('notificationsUpdated', fetchUnread);
  }, [location.pathname]);

  const navItems = MAIN_ROUTES.map((to) => ({
    to,
    ...NAV_ITEMS[to],
    badge: to === '/notifications' ? unreadCount : 0,
  }));

  const socialItems = [
    { to: '/profile', icon: User, label: 'Perfil' },
    { to: '/friends', icon: Users, label: 'Amigos' },
    { to: '/settings', icon: Settings, label: 'Configurações' },
  ];

  const isSocialActive = SOCIAL_ROUTES.includes(location.pathname);

  return (
    <>
      {/* Backdrop para fechar o menu Social ao tocar fora (z-40: acima do botão + das páginas, abaixo do menu) */}
      {socialOpen && (
        <div
          onClick={() => setSocialOpen(false)}
          className="fixed inset-0 z-40 bg-black/15 backdrop-blur-[1px]"
        />
      )}

      <nav className="fixed bottom-0 left-0 right-0 z-40 mx-auto max-w-md border-t border-slate-200 bg-white/95 pb-[max(0.25rem,calc(env(safe-area-inset-bottom)*0.55))] backdrop-blur-md">
        {/* Menu Flutuante (Select/Popover) do Social */}
        {socialOpen && (
          <div className="absolute bottom-[calc(100%+0.5rem)] right-3 w-48 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-xl">
            {socialItems.map(({ to, icon: ItemIcon, label }) => {
              const active = location.pathname === to;
              return (
                <button
                  key={to}
                  type="button"
                  onClick={() => {
                    setSocialOpen(false);
                    navigate(to);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-indigo-50 text-indigo-600'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <ItemIcon className="h-4 w-4" />
                    <span>{label}</span>
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 opacity-40" />
                </button>
              );
            })}
          </div>
        )}

        <div className="flex h-14 items-center justify-around px-2">
          {navItems.map(({ to, icon: Icon, label, badge }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `relative flex flex-1 flex-col items-center justify-center gap-1 py-2 text-2xs font-semibold whitespace-nowrap transition-colors ${
                  // Dentro de um espaço (/houses/:id) o ícone Espaços continua ativo
                  isActive || (to === '/spaces' && location.pathname.startsWith('/houses/'))
                    ? 'text-indigo-600'
                    : 'text-slate-400 hover:text-slate-700'
                }`
              }
            >
              <div className="relative">
                <Icon className="h-5 w-5" />
                {badge > 0 && (
                  <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-3xs font-bold text-white">
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </div>
              <span>{label}</span>
            </NavLink>
          ))}

          {/* 4º Item: Botão Social que abre o menu flutuante */}
          <button
            type="button"
            onClick={() => setSocialOpen(!socialOpen)}
            className={`relative flex flex-1 flex-col items-center justify-center gap-1 py-2 text-2xs font-semibold whitespace-nowrap transition-colors ${
              isSocialActive ? 'text-indigo-600' : 'text-slate-400 hover:text-slate-700'
            }`}
          >
            <User className="h-5 w-5" />
            <span>Social</span>
          </button>
        </div>
      </nav>
    </>
  );
};