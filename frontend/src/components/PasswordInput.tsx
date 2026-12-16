import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface PasswordInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  autoComplete?: string;
  id?: string;
  invalid?: boolean;
  /** id do texto de erro ou ajuda do campo. */
  describedBy?: string;
  /** Classes do campo (o espaço do botão à direita é acrescentado aqui). */
  className?: string;
}

/** Campo de senha com botão de mostrar/ocultar. */
export const PasswordInput: React.FC<PasswordInputProps> = ({
  value,
  onChange,
  placeholder,
  required,
  autoComplete,
  id,
  invalid,
  describedBy,
  className = '',
}) => {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        autoComplete={autoComplete}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className={`${className} pr-9`}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-xl text-slate-400 hover:text-slate-600"
      >
        <Icon className="h-4 w-4" />
      </button>
    </div>
  );
};
