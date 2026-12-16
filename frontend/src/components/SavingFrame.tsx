import React from 'react';

/**
 * Envolve um card salvável. Enquanto salva: linha fina animada na borda inferior, card suave e
 * inerte (sem clique nem foco). O wrapper é o mesmo nos dois estados, então o card não é
 * recriado nem muda de tamanho. Estilos: .saving-frame no index.css.
 */
export const SavingFrame: React.FC<{ saving: boolean; children: React.ReactNode }> = ({
  saving,
  children,
}) => (
  <div className={`saving-frame ${saving ? 'is-saving' : ''}`} aria-busy={saving}>
    <div inert={saving}>{children}</div>
  </div>
);
