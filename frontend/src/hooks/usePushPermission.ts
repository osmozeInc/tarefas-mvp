import { useCallback, useEffect, useState } from 'react';
import { getPushSupport, hasPushSubscription, type PushSupport } from '../services/push';

/**
 * Estado real da permissão de notificação neste aparelho. Atualiza ao voltar o foco
 * para o app (o usuário pode ter mudado a permissão nos ajustes do sistema).
 * `subscribed` só é conhecido quando a permissão está concedida (null até checar).
 */
export function usePushPermission() {
  const [support, setSupport] = useState<PushSupport>(getPushSupport);
  const [subscribed, setSubscribed] = useState<boolean | null>(null);

  const refresh = useCallback(() => {
    const next = getPushSupport();
    setSupport((prev) =>
      prev.status === next.status && prev.reason === next.reason ? prev : next
    );
    hasPushSubscription().then(setSubscribed);
  }, []);

  useEffect(() => {
    let permissionStatus: PermissionStatus | null = null;
    let cancelled = false;

    hasPushSubscription().then((value) => {
      if (!cancelled) setSubscribed(value);
    });

    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisibility);

    navigator.permissions
      ?.query({ name: 'notifications' as PermissionName })
      .then((status) => {
        if (cancelled) return;
        permissionStatus = status;
        status.addEventListener('change', refresh);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisibility);
      permissionStatus?.removeEventListener('change', refresh);
    };
  }, [refresh]);

  return { ...support, subscribed, refresh };
}
