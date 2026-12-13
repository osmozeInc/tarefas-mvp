import React from 'react';

/**
 * Envolve um card enquanto ele está sendo salvo: borda giratória (.card-loading-*), visual
 * suave e card inerte (sem clique nem foco) até o servidor confirmar.
 */
export const SavingFrame: React.FC<{ saving: boolean; children: React.ReactNode }> = ({
  saving,
  children,
}) => {
  if (!saving) return <>{children}</>;
  return (
    <div className="card-loading-wrap" aria-busy="true">
      <div className="card-loading-inner card-saving" inert>
        {children}
      </div>
    </div>
  );
};
