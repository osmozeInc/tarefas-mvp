// Regras de tarefa compartilhadas entre Meu Painel e Espaço

/** Data local do aparelho no formato YYYY-MM-DD. */
export function todayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function dueDateString(task: any): string | null {
  return task?.due_date ? String(task.due_date).substring(0, 10) : null;
}

export function isTaskOverdue(task: any): boolean {
  const due = dueDateString(task);
  if (!due || task.completed_at) return false;
  return due < todayDateString();
}

/** Tarefa "de ação" (conta como pendência). Listas e notas não contam. */
export function isActionableTask(task: any): boolean {
  return task?.type !== 'list' && task?.type !== 'note';
}

/**
 * Recorrente cuja próxima ocorrência ainda não chegou: aparece só na aba do Espaço.
 * Exceção: se estiver em foco, continua visível no Meu Painel.
 */
export function isUpcomingRecurrence(task: any): boolean {
  if (!task?.recurrence || task.recurrence === 'none' || task.in_progress_by) return false;
  const due = dueDateString(task);
  return Boolean(due && due > todayDateString());
}

/**
 * Visual discreto de "tarefa futura": só recorrentes, abertas, fora de foco e com vencimento
 * depois de hoje. Tarefa comum com prazo futuro usa o visual normal, com a data.
 */
export function isFutureTask(task: any): boolean {
  return isActionableTask(task) && !task?.completed_at && isUpcomingRecurrence(task);
}

export type TaskVisualState = 'completed' | 'focus' | 'overdue' | 'future' | 'normal';

/** Estado que define o visual do card, em ordem de prioridade: o foco vence o atraso. */
export function getTaskVisualState(task: any): TaskVisualState {
  if (task?.completed_at) return 'completed';
  if (task?.in_progress_by) return 'focus';
  if (isTaskOverdue(task)) return 'overdue';
  if (isFutureTask(task)) return 'future';
  return 'normal';
}

const NORMAL_CARD = 'rounded-2xl border border-slate-200/80 bg-white shadow-2xs';

export const TASK_CARD_CLASSES: Record<TaskVisualState, string> = {
  completed: NORMAL_CARD,
  focus: 'rounded-2xl border-2 border-amber-400 bg-amber-50/80 shadow-sm',
  overdue: 'rounded-2xl border-2 border-red-500 bg-red-50/40 shadow-sm',
  future: 'rounded-2xl border border-dashed border-slate-300 bg-white/75',
  normal: NORMAL_CARD,
};

export const TASK_TITLE_CLASSES: Record<TaskVisualState, string> = {
  completed: 'font-semibold text-slate-400 line-through',
  focus: 'font-semibold text-amber-950',
  overdue: 'font-semibold text-slate-800',
  future: 'font-medium text-slate-500',
  normal: 'font-semibold text-slate-800',
};

/** "dd/mm" a partir do due_date, sem passar por fuso (evita voltar um dia). */
export function formatDueShort(task: any): string {
  const due = dueDateString(task);
  if (!due) return '';
  const [, m, d] = due.split('-');
  return `${d}/${m}`;
}

export type TaskStatusAction = 'complete' | 'uncomplete' | 'start_progress' | 'stop_progress';

interface Actor {
  id: number;
  name: string;
  nickname?: string | null;
}

/** Campos que mudam na tarefa ao executar cada ação de status (para a atualização otimista). */
export function buildStatusPatch(
  action: TaskStatusAction,
  user: Actor | null,
  note?: string
): Record<string, any> {
  if (action === 'complete') {
    return {
      is_completed: true,
      completed_at: new Date().toISOString(),
      completed_by: user?.id ?? null,
      completer: user ? { id: user.id, name: user.name, nickname: user.nickname } : null,
      in_progress_by: null,
      completion_note: note || null,
    };
  }
  if (action === 'uncomplete') {
    return {
      is_completed: false,
      completed_at: null,
      completed_by: null,
      completer: null,
      completion_note: null,
    };
  }
  if (action === 'start_progress') {
    return { in_progress_by: user?.id ?? null };
  }
  return { in_progress_by: null };
}
