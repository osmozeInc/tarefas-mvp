import React from 'react';
import { FONT_SIZE_OPTIONS, type FontSize } from '../services/fontSize';

// Tamanho fixo em rem: a amostra compara as opções e não muda com a escolha atual
const SAMPLE_CLASSES: Record<FontSize, string> = {
  compact: 'text-[0.875rem]',
  default: 'text-[1.0625rem]',
  large: 'text-[1.375rem]',
};

interface FontSizeSelectorProps {
  value: FontSize;
  onChange: (size: FontSize) => void;
}

/** Escolha do tamanho da fonte (cadastro e Configurações). Quem usa aplica na hora. */
export const FontSizeSelector: React.FC<FontSizeSelectorProps> = ({ value, onChange }) => (
  <div className="grid grid-cols-3 gap-2" role="group" aria-label="Tamanho da fonte">
    {FONT_SIZE_OPTIONS.map((option) => {
      const active = value === option.id;
      return (
        <button
          key={option.id}
          type="button"
          onClick={() => onChange(option.id)}
          aria-pressed={active}
          className={`flex flex-col items-center justify-end gap-1 rounded-xl border px-1 py-2.5 transition ${
            active
              ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <span aria-hidden="true" className={`font-semibold leading-none ${SAMPLE_CLASSES[option.id]}`}>
            Aa
          </span>
          <span className="text-xs font-medium">{option.label}</span>
        </button>
      );
    })}
  </div>
);
