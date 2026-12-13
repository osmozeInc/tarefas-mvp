/** Avisos curtos (toasts) sem dependência de contexto: qualquer módulo pode disparar. */

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface Toast {
  id: number;
  message: string;
  tone: 'error' | 'success' | 'info';
  action?: ToastAction;
}

const DEFAULT_DURATION = 4000;
// Com ação ("Tentar de novo"), mais tempo para dar tempo de clicar
const ACTION_DURATION = 9000;

let toasts: Toast[] = [];
let nextId = 0;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function showToast(input: {
  message: string;
  tone?: Toast['tone'];
  action?: ToastAction;
  duration?: number;
}): number {
  nextId += 1;
  const toast: Toast = { id: nextId, message: input.message, tone: input.tone ?? 'info', action: input.action };
  // Limita a 3 avisos na tela
  toasts = [...toasts, toast].slice(-3);
  emit();
  const duration = input.duration ?? (input.action ? ACTION_DURATION : DEFAULT_DURATION);
  window.setTimeout(() => dismissToast(toast.id), duration);
  return toast.id;
}

export function dismissToast(id: number): void {
  if (!toasts.some((t) => t.id === id)) return;
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getToasts(): Toast[] {
  return toasts;
}
