import { useCallback, useEffect, useState } from 'react';
import { usePreferences } from '@/context/PreferencesContext';
import { useAuth } from '@/context/AuthContext';
import { disablePush, enablePush, getPushState, type PushState } from '@/lib/push';

/** This device's push notification state, with on/off actions. */
export function usePush() {
  const { language } = usePreferences();
  const { session } = useAuth();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!session) return setState('unsupported');
    getPushState().then(setState).catch(() => setState('unsupported'));
  }, [session]);

  const enable = useCallback(async () => {
    setBusy(true);
    try {
      const s = await enablePush(language);
      setState(s);
      return s;
    } finally {
      setBusy(false);
    }
  }, [language]);

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      setState(await disablePush());
    } finally {
      setBusy(false);
    }
  }, []);

  return { state, busy, enable, disable };
}
