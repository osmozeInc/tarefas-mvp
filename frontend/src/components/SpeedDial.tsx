import React from 'react';
import { Plus, X, type LucideIcon } from 'lucide-react';
import { useLockBodyScroll } from './BottomSheetModal';

export interface SpeedDialAction {
  id: string;
  label: string;
  icon: LucideIcon;
  onClick: () => void;
}

interface SpeedDialProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Exibidas de cima para baixo; a última fica logo acima do botão. */
  actions: SpeedDialAction[];
  title?: string;
}

// Botão (+) flutuante com menu de ações acima dele (usado no Meu Painel e no Espaço)
export const SpeedDial: React.FC<SpeedDialProps> = ({ open, onOpenChange, actions, title }) => {
  useLockBodyScroll(open);

  return (
    <>
      {open && (
        <div
          onClick={() => onOpenChange(false)}
          className="fixed inset-0 z-30 bg-black/20 backdrop-blur-[1px]"
        />
      )}

      <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom)*0.55)] right-5 z-40 flex flex-col items-end gap-2">
        {open && (
          <div className="mb-1 flex flex-col items-end gap-2">
            {actions.map(({ id, label, icon: Icon, onClick }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  onClick();
                }}
                className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-lg transition active:scale-95"
              >
                <Icon className="h-4 w-4 text-slate-700" /> {label}
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => onOpenChange(!open)}
          title={title}
          className={`flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg transition active:scale-95 ${
            open ? 'bg-slate-900 shadow-slate-900/30' : 'bg-indigo-600 shadow-indigo-600/30'
          }`}
        >
          {open ? <X className="h-6 w-6" /> : <Plus className="h-6 w-6" />}
        </button>
      </div>
    </>
  );
};
