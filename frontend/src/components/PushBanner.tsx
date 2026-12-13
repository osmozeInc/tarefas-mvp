import React, { useState } from 'react';
import { Bell, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePushPermission } from '../hooks/usePushPermission';
import { enablePush } from '../services/push';

const DISMISS_KEY = 'hub_push_banner_dismissed';

/**
 * Convite discreto para ativar notificações. Só aparece enquanto o navegador ainda
 * não perguntou (permissão "default") e o usuário não silenciou alertas na conta.
 */
export const PushBanner: React.FC = () => {
  const { user } = useAuth();
  const { status, refresh } = usePushPermission();
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === '1');
  const [busy, setBusy] = useState(false);

  if (dismissed || status !== 'default' || user?.notifications_enabled === false) {
    return null;
  }

  const handleEnable = async () => {
    setBusy(true);
    try {
      await enablePush();
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_KEY, '1');
    setDismissed(true);
  };

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-3">
      <Bell className="h-4 w-4 shrink-0 text-indigo-600" />
      <p className="flex-1 text-[11px] leading-snug text-slate-600">
        Ative as notificações para saber quando alguém te menciona ou atribui uma tarefa.
      </p>
      <button
        type="button"
        onClick={handleEnable}
        disabled={busy}
        className="shrink-0 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white transition active:scale-95 disabled:opacity-60"
      >
        Ativar
      </button>
      <button
        type="button"
        onClick={handleDismiss}
        className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-white/70 hover:text-slate-600"
        aria-label="Dispensar"
        title="Agora não"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
