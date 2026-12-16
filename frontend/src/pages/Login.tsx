import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { getDeviceFontSize } from '../services/fontSize';
import { BrandMark } from '../components/BrandMark';
import { PasswordInput } from '../components/PasswordInput';
import { RegisterWizard, type RegisterForm } from '../components/RegisterWizard';
import { useAuth, DEFAULT_THEME } from '../contexts/AuthContext';

export const Login: React.FC = () => {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const registerStep = Number(searchParams.get('cadastro'));
  const isRegister = searchParams.has('cadastro');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [registerForm, setRegisterForm] = useState<RegisterForm>(() => ({
    name: '',
    nickname: '',
    email: '',
    password: '',
    passwordConfirmation: '',
    themeColor: DEFAULT_THEME,
    fontSize: getDeviceFontSize(),
  }));

  // Cobre o login, o cadastro concluído e o voltar do navegador com a sessão já aberta
  if (user) return <Navigate to="/" replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { data } = await api.post('/login', { email: email.trim(), password });
      if (!data?.token || !data?.user) {
        setError('Não foi possível conectar. Verifique sua internet e tente novamente.');
        return;
      }
      login(data.token, data.user);
    } catch (err: any) {
      const firstValidationError = err.response?.data?.errors
        ? (Object.values(err.response.data.errors)[0] as string[])[0]
        : null;
      setError(
        firstValidationError ||
          err.response?.data?.message ||
          'Erro ao autenticar. Verifique os dados informados.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openRegister = () => {
    setError('');
    navigate('?cadastro=1', { state: { depth: 1 } });
  };

  // Desfaz as etapas no histórico: no login, o voltar do celular não reabre o cadastro
  const openLogin = () => {
    if (registerStep > 0 && location.state?.depth === registerStep) navigate(-registerStep);
    else navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-dvh flex-col justify-center bg-slate-100 p-6">
      <div className="mx-auto w-full max-w-sm rounded-3xl bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-3">
          <BrandMark className="h-11 w-11 shrink-0" />
          <div>
            <h1 className="text-2xl font-bold leading-tight text-slate-900">CoLabTask</h1>
            <p className="text-xs text-slate-500">Espaços e tarefas em equipe</p>
          </div>
        </div>

        {isRegister ? (
          <RegisterWizard
            form={registerForm}
            onChange={(patch) => setRegisterForm((prev) => ({ ...prev, ...patch }))}
            onRegistered={login}
          />
        ) : (
          <>
            <p className="mb-5 text-xs text-slate-500">
              Entre para acessar seu painel e seus espaços
            </p>

            {error && (
              <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-600">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label htmlFor="login-email" className="mb-1 block text-2xs font-medium text-slate-500">
                  E-mail *
                </label>
                <input
                  id="login-email"
                  type="email"
                  placeholder="seu@email.com"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="login-senha" className="mb-1 block text-2xs font-medium text-slate-500">
                  Senha *
                </label>
                <PasswordInput
                  id="login-senha"
                  placeholder="Mín. 6 caracteres"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={setPassword}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 w-full rounded-xl bg-indigo-600 py-3 text-xs font-semibold text-white transition active:bg-indigo-700 disabled:opacity-50"
              >
                {submitting ? 'Processando...' : 'Entrar'}
              </button>
            </form>
          </>
        )}

        <button
          type="button"
          onClick={isRegister ? openLogin : openRegister}
          className="mt-4 w-full text-center text-xs font-semibold text-indigo-600"
        >
          {isRegister ? 'Já tem conta? Faça login' : 'Não tem conta? Cadastre-se'}
        </button>
      </div>
    </div>
  );
};
