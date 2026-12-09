import { Alert as RNAlert, AlertButton, AlertOptions, Platform } from 'react-native';

/**
 * Drop-in replacement for React Native's `Alert`.
 *
 * - iOS / Android: forwards to the native Alert.
 * - Web: React Native Web's `Alert.alert` does nothing, so the request is
 *   shown by <AlertHost /> (components/AlertHost.tsx) as a pop-up styled
 *   like the rest of the app. If no host is mounted, it falls back to the
 *   browser's own dialogs so the message is never lost.
 */

export type AlertRequest = {
  id: number;
  title: string;
  message?: string;
  buttons: AlertButton[];
  cancelable: boolean;
};

type Listener = (request: AlertRequest) => void;

let listener: Listener | null = null;
let nextId = 1;

/** Called by <AlertHost /> to receive alert requests. Returns an unsubscribe. */
export function registerAlertHost(fn: Listener) {
  listener = fn;
  return () => {
    if (listener === fn) listener = null;
  };
}

function browserFallback(title: string, message: string | undefined, buttons: AlertButton[]) {
  if (typeof window === 'undefined') return;
  const text = [title, message].filter(Boolean).join('\n\n');
  const cancel = buttons.find((b) => b.style === 'cancel');
  const actions = buttons.filter((b) => b !== cancel);
  if (actions.length === 1 && cancel) {
    if (window.confirm(text)) actions[0].onPress?.();
    else cancel.onPress?.();
    return;
  }
  window.alert(text);
  (actions[0] ?? cancel)?.onPress?.();
}

function alert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) {
  if (Platform.OS !== 'web') {
    RNAlert.alert(title, message, buttons, options);
    return;
  }

  const list = buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }];
  if (!listener) {
    browserFallback(title, message, list);
    return;
  }
  listener({
    id: nextId++,
    title,
    message,
    buttons: list,
    // A pop-up with a Cancel button can also be dismissed by tapping outside it
    cancelable: options?.cancelable ?? list.some((b) => b.style === 'cancel'),
  });
}

export const Alert = { alert };
