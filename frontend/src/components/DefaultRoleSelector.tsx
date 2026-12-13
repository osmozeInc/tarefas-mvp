import React from 'react';
import { Eye, UserCheck } from 'lucide-react';

export type JoinRole = 'resident' | 'guest';

const OPTIONS: { id: JoinRole; label: string; hint: string; icon: typeof Eye }[] = [
  { id: 'resident', label: 'Participante', hint: 'Cria e edita itens', icon: UserCheck },
  { id: 'guest', label: 'Visitante', hint: 'Apenas visualiza', icon: Eye },
];

interface DefaultRoleSelectorProps {
  value: JoinRole;
  onChange: (role: JoinRole) => void;
}

/** Papel aplicado a quem entra pelo código ou aceita um convite para o espaço. */
export const DefaultRoleSelector: React.FC<DefaultRoleSelectorProps> = ({ value, onChange }) => (
  <div>
    <label className="mb-1.5 block text-[11px] font-medium text-slate-500">
      Quem entrar pelo código ou convite será
    </label>
    <div className="grid grid-cols-2 gap-2">
      {OPTIONS.map((opt) => {
        const active = value === opt.id;
        const Icon = opt.icon;
        return (
          <button
            type="button"
            key={opt.id}
            onClick={() => onChange(opt.id)}
            aria-pressed={active}
            className={`flex items-center gap-2 rounded-xl border p-2.5 text-left transition ${
              active
                ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>
              <span className="block text-xs font-semibold">{opt.label}</span>
              <span className="block text-[10px] text-slate-500">{opt.hint}</span>
            </span>
          </button>
        );
      })}
    </div>
  </div>
);
