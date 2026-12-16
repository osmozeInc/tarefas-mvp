import React, { useRef, useState } from 'react';
import { Bug, ChevronDown, ChevronUp } from 'lucide-react';
import api from '../services/api';
import { getBugReportContext } from '../services/bugReport';
import { FONT_SIZE_OPTIONS } from '../services/fontSize';
import { showToast } from '../services/toast';
import { THEME_OPTIONS } from '../contexts/AuthContext';

// Mesmos limites e tipos do backend (BugReportController)
const MIN_LENGTH = 10;
const MAX_LENGTH = 2000;
const TYPES = [
  { id: 'blocker', label: 'Trava o uso', hint: 'Não consigo continuar' },
  { id: 'broken', label: 'Funciona errado', hint: 'Faz algo que não deveria' },
  { id: 'visual', label: 'Visual ou texto', hint: 'Cortado, torto ou mal escrito' },
];

const SCREEN_LABELS: Record<string, string> = {
  '/': 'Meu Painel',
  '/spaces': 'Espaços',
  '/notifications': 'Alertas',
  '/profile': 'Perfil',
  '/friends': 'Amigos',
  '/terms': 'Termos',
  '/settings': 'Configurações',
};

/** Resumo, em linguagem comum, do contexto que vai junto com o relato. */
function describeContext(): string {
  const context = getBugReportContext();
  const screen = SCREEN_LABELS[context.screen] ?? 'Espaço';
  const theme = THEME_OPTIONS.find((t) => t.id === context.theme)?.label ?? context.theme;
  const font = FONT_SIZE_OPTIONS.find((f) => f.id === context.font_size)?.label ?? context.font_size;
  const place = context.display_mode === 'app' ? 'app instalado' : 'navegador';
  return `última tela aberta (${screen}), tema ${theme}, fonte ${font}, tamanho da tela e ${place}`;
}

/** "Reportar bug" em Configurações, recolhido por padrão. */
export const BugReportSection: React.FC = () => {
  const [expanded, setExpanded] = useState(false);
  const [type, setType] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = description.trim();

    if (!type) {
      setError('Escolha o tipo do problema.');
      return;
    }
    if (text.length < MIN_LENGTH) {
      setError(`Conte um pouco mais: use pelo menos ${MIN_LENGTH} caracteres.`);
      descriptionRef.current?.focus();
      return;
    }

    setError('');
    setSending(true);
    try {
      await api.post('/bug-reports', { type, description: text, context: getBugReportContext() });
      setType('');
      setDescription('');
      setExpanded(false);
      showToast({ tone: 'success', message: 'Relato enviado. Obrigado por avisar!' });
    } catch (err: any) {
      const validation = Object.values(err.response?.data?.errors ?? {}) as string[][];
      if (err.response?.status === 429) {
        setError('Você enviou vários relatos seguidos. Espere alguns minutos e tente de novo.');
      } else {
        setError(
          validation[0]?.[0] ??
            'Não foi possível enviar. Seu texto continua aqui: tente de novo em instantes.'
        );
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-2xl bg-white p-4 shadow-2xs">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between text-left"
      >
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
          <Bug className="h-3.5 w-3.5" /> Reportar bug
        </span>
        {expanded ? (
          <ChevronUp className="h-4 w-4 text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-400" />
        )}
      </button>

      {expanded && (
        <form onSubmit={handleSubmit} className="mt-4 space-y-4 border-t border-slate-100 pt-4">
          <fieldset>
            <legend className="mb-1.5 text-2xs font-medium text-slate-500">O que aconteceu?</legend>
            <div className="space-y-1.5">
              {TYPES.map((option) => (
                <label
                  key={option.id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-2 transition ${
                    type === option.id ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200 bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="bug-type"
                    value={option.id}
                    checked={type === option.id}
                    onChange={() => {
                      setType(option.id);
                      setError('');
                    }}
                    className="h-4 w-4 shrink-0 accent-indigo-600"
                  />
                  <span>
                    <span className="block text-xs font-semibold text-slate-800">{option.label}</span>
                    <span className="block text-2xs text-slate-500">{option.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="bug-descricao" className="mb-1 block text-2xs font-medium text-slate-500">
              Descreva o problema
            </label>
            <textarea
              id="bug-descricao"
              ref={descriptionRef}
              rows={4}
              maxLength={MAX_LENGTH}
              placeholder="O que você fez e o que apareceu na tela?"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setError('');
              }}
              className="w-full rounded-xl border border-slate-200 p-3 text-xs leading-relaxed focus:border-indigo-600 focus:outline-none"
            />
            <p className="mt-1 text-2xs leading-snug text-slate-500">
              Enviamos junto: {describeContext()}.
            </p>
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-600">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={sending}
            className="w-full rounded-xl bg-indigo-600 py-3 text-xs font-semibold text-white transition active:bg-indigo-700 disabled:opacity-50"
          >
            {sending ? 'Enviando...' : 'Enviar relato'}
          </button>
        </form>
      )}
    </div>
  );
};
