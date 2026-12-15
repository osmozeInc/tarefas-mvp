import React from 'react';
import markUrl from '../assets/colabtask-mark.svg';

/** Símbolo da marca. As cores são fixas: não acompanham o tema escolhido pelo usuário. */
export const BrandMark: React.FC<{ className?: string }> = ({ className = 'h-10 w-10' }) => (
  // Decorativo: o nome "CoLabTask" sempre aparece em texto ao lado
  <img src={markUrl} alt="" className={className} />
);
