// Tamanho da fonte: um atributo no <html> muda a escala dos textos (--font-scale no index.css)

export type FontSize = 'compact' | 'default' | 'large';

export const FONT_SIZE_OPTIONS: { id: FontSize; label: string }[] = [
  { id: 'compact', label: 'Compacta' },
  { id: 'default', label: 'Padrão' },
  { id: 'large', label: 'Ampliada' },
];

const STORAGE_KEY = 'colabtask_font_size';

function toFontSize(value: unknown): FontSize | null {
  return FONT_SIZE_OPTIONS.find((option) => option.id === value)?.id ?? null;
}

/** Tamanho salvo neste aparelho (ou o padrão). */
export function getDeviceFontSize(): FontSize {
  return toFontSize(localStorage.getItem(STORAGE_KEY)) ?? 'default';
}

/**
 * Aplica e guarda no aparelho. Sem valor (conta que nunca escolheu, ou início do app),
 * mantém o que já estava salvo aqui.
 */
export function applyFontSize(size?: string | null): FontSize {
  const next = toFontSize(size) ?? getDeviceFontSize();
  document.documentElement.setAttribute('data-font-size', next);
  localStorage.setItem(STORAGE_KEY, next);
  return next;
}
