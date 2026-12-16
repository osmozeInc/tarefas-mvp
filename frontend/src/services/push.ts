import api from './api';

export type PushStatus = 'granted' | 'default' | 'denied' | 'unsupported';

// Por que o push não está disponível neste aparelho:
// - insecure: página servida por HTTP fora do localhost (ex.: IP da rede local)
// - ios-browser: iPhone/iPad no navegador; push só existe no app da Tela de Início
// - browser: navegador sem suporte a Push API
export type PushUnavailableReason = 'insecure' | 'ios-browser' | 'browser' | null;

export interface PushSupport {
  status: PushStatus;
  reason: PushUnavailableReason;
}

const SW_URL = '/service-worker.js';

function isIos(): boolean {
  const ua = navigator.userAgent;
  // iPadOS 13+ se apresenta como Mac; o toque denuncia
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

/** App aberto pelo ícone instalado, e não numa aba do navegador. */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true;
}

export function getPushSupport(): PushSupport {
  if (typeof window === 'undefined') return { status: 'unsupported', reason: 'browser' };
  if (!window.isSecureContext) return { status: 'unsupported', reason: 'insecure' };

  const hasApis =
    'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
  if (!hasApis) {
    return {
      status: 'unsupported',
      reason: isIos() && !isStandalone() ? 'ios-browser' : 'browser',
    };
  }

  return { status: Notification.permission as PushStatus, reason: null };
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

/**
 * Registra o service worker e, se a permissão já foi concedida, garante a inscrição
 * deste aparelho no backend. Nunca pede permissão: seguro para rodar no load/login.
 */
export async function syncPushSubscription(): Promise<boolean> {
  if (getPushSupport().status !== 'granted') {
    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.register(SW_URL).catch(() => {});
    }
    return false;
  }

  try {
    const registration = await navigator.serviceWorker.register(SW_URL);
    await navigator.serviceWorker.ready;

    const { data } = await api.get('/vapid-public-key');
    if (!data?.key) return false;

    const subscription =
      (await registration.pushManager.getSubscription()) ||
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(data.key),
      }));

    await api.post('/push-subscriptions', subscription.toJSON());
    return true;
  } catch (err) {
    console.warn('Não foi possível registrar o WebPush:', err);
    return false;
  }
}

/**
 * Pede permissão e inscreve o aparelho. Chame direto do handler de um clique:
 * requestPermission() precisa ser invocado antes de qualquer await, senão iOS e
 * Firefox recusam por falta de gesto do usuário.
 */
export async function enablePush(): Promise<{ status: PushStatus; subscribed: boolean }> {
  const support = getPushSupport();
  if (support.status === 'unsupported') return { status: 'unsupported', subscribed: false };

  const status =
    support.status === 'default'
      ? ((await Notification.requestPermission()) as PushStatus)
      : support.status;

  const subscribed = status === 'granted' ? await syncPushSubscription() : false;
  return { status, subscribed };
}

export async function hasPushSubscription(): Promise<boolean> {
  if (getPushSupport().status !== 'granted') return false;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    return !!(await registration?.pushManager.getSubscription());
  } catch {
    return false;
  }
}
