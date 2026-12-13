import api from './api';

/**
 * Fila serial por tarefa para todas as escritas no Hub (status, edição e checklist).
 *
 * - Requisições da mesma tarefa saem uma de cada vez, na ordem dos cliques: "Focar → Pausar"
 *   nunca chega invertido ao servidor.
 * - Checklist é salvo com debounce; antes de qualquer outra ação da mesma tarefa, o checklist
 *   pendente é enviado primeiro (evita perder marcações ao concluir logo em seguida).
 * - Vários toques seguidos no checklist enquanto um envio está na fila viram um único envio
 *   com o estado mais recente.
 */

interface DebouncedEntry {
  payload: Record<string, any>;
  timer: number | null;
  onSettled?: () => void;
}

interface QueuedChecklist {
  payload: Record<string, any>;
  onSettled?: () => void;
}

const chains = new Map<number, Promise<unknown>>();
const debounced = new Map<number, DebouncedEntry>();
const queuedChecklist = new Map<number, QueuedChecklist>();
const sendingChecklist = new Map<number, Record<string, any>>();

function enqueue<T>(taskId: number, job: () => Promise<T>): Promise<T> {
  const previous = chains.get(taskId) ?? Promise.resolve();
  const run = previous.then(job, job);
  const tail = run.then(
    () => undefined,
    () => undefined
  );
  chains.set(taskId, tail);
  tail.then(() => {
    if (chains.get(taskId) === tail) chains.delete(taskId);
  });
  return run;
}

function flushTask(taskId: number) {
  const entry = debounced.get(taskId);
  if (!entry) return;

  if (entry.timer !== null) {
    window.clearTimeout(entry.timer);
  }
  debounced.delete(taskId);

  const alreadyQueued = queuedChecklist.has(taskId);
  queuedChecklist.set(taskId, { payload: entry.payload, onSettled: entry.onSettled });

  // Já existe um envio de checklist na fila: ele vai pegar o payload mais recente
  if (alreadyQueued) return;

  enqueue(taskId, async () => {
    const job = queuedChecklist.get(taskId);
    if (!job) return;
    queuedChecklist.delete(taskId);
    sendingChecklist.set(taskId, job.payload);

    try {
      await api.post('/hub/action', job.payload);
    } catch (err) {
      console.error('Erro ao sincronizar checklist:', err);
    } finally {
      sendingChecklist.delete(taskId);
      if (!debounced.has(taskId) && !queuedChecklist.has(taskId)) {
        job.onSettled?.();
      }
    }
  });
}

export function queueTaskChecklistSave(
  taskId: number,
  payload: Record<string, any>,
  onSettled?: () => void,
  debounceMs = 350
) {
  const existing = debounced.get(taskId);
  if (existing && existing.timer !== null) {
    window.clearTimeout(existing.timer);
  }

  const timer = window.setTimeout(() => {
    flushTask(taskId);
  }, debounceMs);

  debounced.set(taskId, { payload, timer, onSettled });
}

/**
 * Envia uma ação do Hub para a tarefa respeitando a fila dela.
 * O checklist pendente da mesma tarefa sai antes. Resolve/rejeita com a resposta do POST.
 */
export function runTaskAction(taskId: number, payload: Record<string, any>) {
  flushTask(taskId);
  return enqueue(taskId, () => api.post('/hub/action', payload));
}

export function flushAllPendingTasks() {
  Array.from(debounced.keys()).forEach((taskId) => {
    flushTask(taskId);
  });
}

export function applyPendingChecklist<T extends Record<string, any>>(task: T): T {
  if (!task || typeof task.id !== 'number') return task;
  const pending =
    debounced.get(task.id)?.payload ??
    queuedChecklist.get(task.id)?.payload ??
    sendingChecklist.get(task.id);
  if (pending && pending.checklist !== undefined) {
    return { ...task, checklist: pending.checklist };
  }
  return task;
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushAllPendingTasks);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushAllPendingTasks();
    }
  });
}
