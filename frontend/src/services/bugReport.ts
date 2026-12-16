import { isStandalone } from './push';

const LAST_SCREEN_KEY = 'colabtask_last_screen';

export interface BugReportContext {
  screen: string;
  theme: string;
  font_size: string;
  viewport: string;
  display_mode: 'app' | 'browser';
}

/** O formulário fica em Configurações: o que interessa no relato é a tela aberta antes dela. */
export function rememberScreen(pathname: string): void {
  if (pathname !== '/settings') sessionStorage.setItem(LAST_SCREEN_KEY, pathname);
}

/** Contexto técnico enviado com o relato. O backend só guarda estas chaves. */
export function getBugReportContext(): BugReportContext {
  const { theme = '', fontSize = '' } = document.documentElement.dataset;
  return {
    screen: sessionStorage.getItem(LAST_SCREEN_KEY) ?? '/settings',
    theme,
    font_size: fontSize,
    viewport: `${window.innerWidth}x${window.innerHeight}@${window.devicePixelRatio}`,
    display_mode: isStandalone() ? 'app' : 'browser',
  };
}
