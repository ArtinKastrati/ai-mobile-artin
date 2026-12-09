import { Alert as RNAlert, AlertButton, AlertOptions, Platform } from 'react-native';

/**
 * Drop-in replacement for React Native's `Alert`.
 *
 * On iOS/Android it forwards to the native Alert. React Native Web's
 * `Alert.alert` does nothing, so on web it falls back to the browser's
 * built-in dialogs:
 *   - no buttons / one button     → window.alert, then that button's onPress
 *   - one action + Cancel         → window.confirm
 *   - several actions             → window.prompt with a numbered list
 */
function alert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) {
  if (Platform.OS !== 'web') {
    RNAlert.alert(title, message, buttons, options);
    return;
  }
  if (typeof window === 'undefined') return;

  const text = [title, message].filter(Boolean).join('\n\n');
  const all = buttons ?? [];
  const cancel = all.find((b) => b.style === 'cancel');
  const actions = all.filter((b) => b !== cancel);

  if (actions.length <= 1 && !cancel) {
    window.alert(text);
    actions[0]?.onPress?.();
    return;
  }

  if (actions.length === 1) {
    if (window.confirm(text)) actions[0].onPress?.();
    else cancel?.onPress?.();
    return;
  }

  if (actions.length === 0) {
    // only a cancel button
    window.alert(text);
    cancel?.onPress?.();
    return;
  }

  const list = actions.map((b, i) => `${i + 1}. ${b.text ?? ''}`).join('\n');
  const answer = window.prompt(`${text}\n\n${list}`, '1');
  const index = answer ? parseInt(answer, 10) - 1 : -1;
  if (index >= 0 && index < actions.length) actions[index].onPress?.();
  else cancel?.onPress?.();
}

export const Alert = { alert };
