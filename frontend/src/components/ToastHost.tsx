import React, { useSyncExternalStore } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { dismissToast, getToasts, subscribeToasts, type Toast } from '../services/toast';

const TONE_STYLES: Record<Toast['tone'], { box: string; icon: typeof Info }> = {
  error: { box: 'border-red-200 bg-white text-red-700', icon: AlertCircle },
  success: { box: 'border-emerald-200 bg-white text-emerald-700', icon: CheckCircle2 },
  info: { box: 'border-slate-200 bg-white text-slate-700', icon: Info },
};

/** Pilha de avisos acima do menu inferior. Montado uma vez no layout privado. */
export const ToastHost: React.FC = () => {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts);
  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[70] mx-auto flex max-w-md flex-col gap-2 px-3"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const tone = TONE_STYLES[toast.tone];
        const Icon = tone.icon;
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center gap-2.5 rounded-2xl border p-3 text-xs font-medium shadow-lg ${tone.box}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <p className="flex-1 leading-snug">{toast.message}</p>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  dismissToast(toast.id);
                  toast.action?.onClick();
                }}
                className="shrink-0 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white active:scale-95"
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Fechar aviso"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
