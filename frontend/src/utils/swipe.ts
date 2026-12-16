// Regras do gesto lateral entre as abas. Sem DOM, para dar para simular com Node.

/** Abas do menu inferior, na ordem do menu. O Social abre um menu, não é uma tela. */
export const MAIN_ROUTES = ['/', '/spaces', '/notifications'] as const;
export type MainRoute = (typeof MAIN_ROUTES)[number];

// Até aqui ainda pode ser um toque
const AXIS_LOCK_PX = 10;
const MIN_DISTANCE_PX = 64;
// Mais lento que isso é arrasto ou seleção de texto
const MAX_DURATION_MS = 800;
// O deslocamento lateral precisa ser pelo menos o dobro do vertical
const HORIZONTAL_RATIO = 2;

const isHorizontal = (dx: number, dy: number) => Math.abs(dx) >= Math.abs(dy) * HORIZONTAL_RATIO;

/**
 * Decide o eixo logo no início do movimento. 'vertical' vale até o dedo sair da tela:
 * quem começou rolando nunca troca de aba, mesmo que desvie para o lado depois.
 */
export function detectAxis(dx: number, dy: number): 'pending' | 'horizontal' | 'vertical' {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < AXIS_LOCK_PX) return 'pending';
  return isHorizontal(dx, dy) ? 'horizontal' : 'vertical';
}

/** Aba de destino do gesto completo, ou null se ele não valer. Arrastar para a esquerda avança. */
export function swipeTarget(
  pathname: string,
  dx: number,
  dy: number,
  durationMs: number
): MainRoute | null {
  const index = MAIN_ROUTES.indexOf(pathname as MainRoute);
  if (index === -1 || durationMs > MAX_DURATION_MS) return null;
  if (Math.abs(dx) < MIN_DISTANCE_PX || !isHorizontal(dx, dy)) return null;
  return MAIN_ROUTES[index + (dx < 0 ? 1 : -1)] ?? null;
}
