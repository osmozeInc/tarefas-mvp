import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import api from '../services/api';
import { applyFontSize, type FontSize } from '../services/fontSize';
import { applyThemeColor, THEME_OPTIONS, type User } from '../contexts/AuthContext';
import { FontSizeSelector } from './FontSizeSelector';
import { PasswordInput } from './PasswordInput';

export interface RegisterForm {
  name: string;
  nickname: string;
  email: string;
  password: string;
  passwordConfirmation: string;
  themeColor: string;
  fontSize: FontSize;
}

type TextField = 'name' | 'nickname' | 'email' | 'password' | 'passwordConfirmation';
type FieldErrors = Partial<Record<TextField, string>>;

const STEPS = [
  {
    title: 'Aparência',
    hint: 'Escolha a cor e o tamanho da letra. Dá para mudar depois em Configurações.',
  },
  { title: 'Sobre você', hint: 'É assim que os participantes dos seus espaços veem você.' },
  { title: 'Acesso', hint: 'Você entra no CoLabTask com este e-mail e esta senha.' },
];

// Mesmas regras de /register
function validateStep(step: number, form: RegisterForm): FieldErrors {
  const errors: FieldErrors = {};
  if (step === 2) {
    if (!form.name.trim()) errors.name = 'Informe seu nome.';
    if (!form.nickname.trim()) errors.nickname = 'Informe um nome ou apelido.';
  }
  if (step === 3) {
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errors.email = 'Informe um e-mail válido.';
    if (form.password.length < 6) {
      errors.password = 'A senha precisa ter pelo menos 6 caracteres.';
    } else if (form.password !== form.passwordConfirmation) {
      errors.passwordConfirmation = 'A confirmação de senha não confere.';
    }
  }
  return errors;
}

const inputClass = (error?: string) =>
  `w-full rounded-xl border px-3.5 py-2.5 text-xs focus:border-indigo-600 focus:outline-none ${
    error ? 'border-red-400' : 'border-slate-200'
  }`;

const Field: React.FC<{
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}> = ({ id, label, error, children }) => (
  <div>
    <label htmlFor={id} className="mb-1 block text-2xs font-medium text-slate-500">
      {label}
    </label>
    {children}
    {error && (
      <p id={`${id}-erro`} className="mt-1 text-2xs font-medium text-red-600">
        {error}
      </p>
    )}
  </div>
);

interface RegisterWizardProps {
  /** Os dados ficam na tela de login: ir ao login e voltar não apaga nada (só em memória). */
  form: RegisterForm;
  onChange: (patch: Partial<RegisterForm>) => void;
  onRegistered: (token: string, user: User) => void;
}

/**
 * Cadastro em etapas. A etapa fica na URL (?cadastro=2) para o botão voltar do celular
 * retornar uma etapa em vez de sair da tela. `state.depth` conta as entradas criadas
 * no histórico desde o login.
 */
export const RegisterWizard: React.FC<RegisterWizardProps> = ({ form, onChange, onRegistered }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const depth: number = location.state?.depth ?? 0;

  // Só abre etapas já liberadas: recarregar a página apaga os dados e volta ao início
  const [reached, setReached] = useState(1);
  const requested = Number(searchParams.get('cadastro')) || 1;
  const step = Math.min(Math.max(requested, 1), reached);

  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // Muda a cada validação recusada, para o foco ir ao campo com erro
  const [rejections, setRejections] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // A tela já mostra a cor que será salva na conta
  useLayoutEffect(() => {
    applyThemeColor(form.themeColor);
  }, [form.themeColor]);

  useEffect(() => {
    if (requested !== step) {
      navigate(`?cadastro=${step}`, { replace: true, state: { depth } });
    }
  }, [requested, step, depth, navigate]);

  useEffect(() => {
    const invalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (invalid ?? headingRef.current)?.focus();
  }, [step, rejections]);

  const rejectWith = (found: FieldErrors) => {
    setErrors(found);
    setRejections((count) => count + 1);
  };

  const setText = (field: TextField, value: string) => {
    onChange({ [field]: value });
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const goBack = () => {
    if (depth > 0) navigate(-1);
    else navigate(`?cadastro=${step - 1}`, { replace: true });
  };

  const register = async () => {
    setSubmitting(true);
    try {
      const { data } = await api.post('/register', {
        name: form.name.trim(),
        nickname: form.nickname.trim(),
        email: form.email.trim(),
        password: form.password,
        password_confirmation: form.passwordConfirmation,
        theme_color: form.themeColor,
        font_size: form.fontSize,
      });
      if (!data?.token || !data?.user) throw new Error('Resposta sem token');
      onRegistered(data.token, data.user);
    } catch (err: any) {
      const serverErrors = err.response?.data?.errors ?? {};
      const found: FieldErrors = {};
      (['name', 'nickname', 'email', 'password'] as const).forEach((field) => {
        if (serverErrors[field]?.[0]) found[field] = serverErrors[field][0];
      });

      if (Object.keys(found).length > 0) {
        rejectWith(found);
        // Nome e apelido ficam na etapa anterior
        if (found.name || found.nickname) goBack();
      } else {
        setFormError(
          err.response?.data?.message ||
            'Não foi possível criar a conta. Verifique sua internet e tente novamente.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const found = validateStep(step, form);
    if (Object.keys(found).length > 0) {
      rejectWith(found);
      return;
    }

    setErrors({});
    if (step === STEPS.length) {
      register();
      return;
    }
    setReached((prev) => Math.max(prev, step + 1));
    navigate(`?cadastro=${step + 1}`, { state: { depth: depth + 1 } });
  };

  const { title, hint } = STEPS[step - 1];

  return (
    <>
      <p id="cadastro-etapa" className="text-2xs font-medium text-slate-500">
        Etapa {step} de {STEPS.length}
      </p>
      <div aria-hidden="true" className="mt-1.5 mb-4 flex gap-1.5">
        {STEPS.map((item, index) => (
          <span
            key={item.title}
            className={`h-1 flex-1 rounded-full transition-colors ${
              index < step ? 'bg-indigo-600' : 'bg-slate-200'
            }`}
          />
        ))}
      </div>

      <h2
        ref={headingRef}
        tabIndex={-1}
        aria-describedby="cadastro-etapa"
        className="text-base font-bold text-slate-900 outline-none"
      >
        {title}
      </h2>
      <p className="mt-0.5 mb-4 text-xs text-slate-500">{hint}</p>

      {formError && (
        <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-600">
          {formError}
        </div>
      )}

      <form ref={formRef} noValidate onSubmit={handleSubmit} className="space-y-3">
        {step === 1 && (
          <>
            <div role="group" aria-labelledby="cadastro-cor">
              <p id="cadastro-cor" className="mb-1.5 text-2xs font-medium text-slate-500">
                Cor do tema:{' '}
                <span className="font-semibold text-slate-700">
                  {THEME_OPTIONS.find((t) => t.id === form.themeColor)?.label}
                </span>
              </p>
              <div className="grid grid-cols-7 gap-1.5">
                {THEME_OPTIONS.map((t) => {
                  const active = form.themeColor === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onChange({ themeColor: t.id })}
                      aria-label={t.label}
                      aria-pressed={active}
                      title={t.label}
                      className={`flex h-9 items-center justify-center rounded-xl text-white transition ${t.swatch} ${
                        active ? 'ring-2 ring-slate-900 ring-offset-1' : 'opacity-75'
                      }`}
                    >
                      {active && <Check className="h-4 w-4" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-1">
              <p className="mb-1.5 text-2xs font-medium text-slate-500">Tamanho da fonte</p>
              <FontSizeSelector
                value={form.fontSize}
                onChange={(size) => onChange({ fontSize: applyFontSize(size) })}
              />
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <Field id="cadastro-nome" label="Nome Completo *" error={errors.name}>
              <input
                id="cadastro-nome"
                type="text"
                placeholder="Seu nome completo"
                maxLength={255}
                autoComplete="name"
                value={form.name}
                onChange={(e) => setText('name', e.target.value)}
                aria-invalid={!!errors.name}
                aria-describedby={errors.name ? 'cadastro-nome-erro' : undefined}
                className={inputClass(errors.name)}
              />
            </Field>

            <Field id="cadastro-apelido" label="Nome ou apelido *" error={errors.nickname}>
              <input
                id="cadastro-apelido"
                type="text"
                placeholder="Ex: Caio"
                maxLength={60}
                autoComplete="nickname"
                value={form.nickname}
                onChange={(e) => setText('nickname', e.target.value)}
                aria-invalid={!!errors.nickname}
                aria-describedby={errors.nickname ? 'cadastro-apelido-erro' : undefined}
                className={inputClass(errors.nickname)}
              />
            </Field>
          </>
        )}

        {step === 3 && (
          <>
            <Field id="cadastro-email" label="E-mail *" error={errors.email}>
              <input
                id="cadastro-email"
                type="email"
                placeholder="seu@email.com"
                autoComplete="email"
                value={form.email}
                onChange={(e) => setText('email', e.target.value)}
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? 'cadastro-email-erro' : undefined}
                className={inputClass(errors.email)}
              />
            </Field>

            <Field id="cadastro-senha" label="Senha *" error={errors.password}>
              <PasswordInput
                id="cadastro-senha"
                placeholder="Mín. 6 caracteres"
                autoComplete="new-password"
                value={form.password}
                onChange={(value) => setText('password', value)}
                invalid={!!errors.password}
                describedBy={errors.password ? 'cadastro-senha-erro' : undefined}
                className={inputClass(errors.password)}
              />
            </Field>

            <Field
              id="cadastro-confirmacao"
              label="Confirmar Senha *"
              error={errors.passwordConfirmation}
            >
              <PasswordInput
                id="cadastro-confirmacao"
                placeholder="Repita a senha"
                autoComplete="new-password"
                value={form.passwordConfirmation}
                onChange={(value) => setText('passwordConfirmation', value)}
                invalid={!!errors.passwordConfirmation}
                describedBy={
                  errors.passwordConfirmation ? 'cadastro-confirmacao-erro' : undefined
                }
                className={inputClass(errors.passwordConfirmation)}
              />
            </Field>
          </>
        )}

        <div className="flex gap-2 pt-2">
          {step > 1 && (
            <button
              type="button"
              onClick={goBack}
              disabled={submitting}
              className="rounded-xl bg-slate-100 px-5 py-3 text-xs font-semibold text-slate-600 transition active:bg-slate-200 disabled:opacity-50"
            >
              Voltar
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 rounded-xl bg-indigo-600 py-3 text-xs font-semibold text-white transition active:bg-indigo-700 disabled:opacity-50"
          >
            {step < STEPS.length ? 'Continuar' : submitting ? 'Criando conta...' : 'Criar Conta'}
          </button>
        </div>
      </form>
    </>
  );
};
