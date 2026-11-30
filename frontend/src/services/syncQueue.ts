import api from './api';

interface PendingEntry {
  payload: Record<string, any>;
  timer: number | null;
  onSettled?: () => void;
}

const pendingByTask = new Map<number, PendingEntry>();
const inFlightPayloads = new Map<number, Record<string, any>>();

async function flushTask(taskId: number) {
  const entry = pendingByTask.get(taskId);
  if (!entry) return;

  if (entry.timer !== null) {
    window.clearTimeout(entry.timer);
    entry.timer = null;
  }

  // Se já há um POST viajando para esta tarefa, aguarda terminar para enviar só o estado mais recente
  if (inFlightPayloads.has(taskId)) {
    return;
  }

  pendingByTask.delete(taskId);
  inFlightPayloads.set(taskId, entry.payload);

  try {
    await api.post('/jarvis/action', entry.payload);
  } catch (err) {
    console.error('Erro ao sincronizar checklist:', err);
  } finally {
    inFlightPayloads.delete(taskId);

    if (pendingByTask.has(taskId)) {
      flushTask(taskId);
    } else if (entry.onSettled) {
      entry.onSettled();
    }
  }
}

export function queueTaskChecklistSave(
  taskId: number,
  payload: Record<string, any>,
  onSettled?: () => void,
  debounceMs = 350
) {
  const existing = pendingByTask.get(taskId);
  if (existing && existing.timer !== null) {
    window.clearTimeout(existing.timer);
  }

  const timer = window.setTimeout(() => {
    flushTask(taskId);
  }, debounceMs);

  pendingByTask.set(taskId, { payload, timer, onSettled });
}

export function flushAllPendingTasks() {
  Array.from(pendingByTask.keys()).forEach((taskId) => {
    flushTask(taskId);
  });
}

export function applyPendingChecklist<T extends Record<string, any>>(task: T): T {
  if (!task || typeof task.id !== 'number') return task;
  const pending = pendingByTask.get(task.id)?.payload ?? inFlightPayloads.get(task.id);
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