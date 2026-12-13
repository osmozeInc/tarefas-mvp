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
 * Tarefa com prazo depois de hoje, ainda aberta e fora de foco: exibida de forma mais discreta.
 * Listas e notas não entram (não têm o fluxo de focar/concluir).
 */
export function isFutureTask(task: any): boolean {
  if (!isActionableTask(task) || task?.completed_at || task?.in_progress_by) return false;
  const due = dueDateString(task);
  return Boolean(due && due > todayDateString());
}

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
