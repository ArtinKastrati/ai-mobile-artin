import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { supabase } from '@/lib/supabase';

/**
 * Phone push (iOS/Android builds). The website uses lib/push.web.ts instead.
 * Works only in an installed build made with EAS, which gives the app its
 * project id; in Expo Go or without one it reports 'unsupported'.
 */

export type PushState = 'on' | 'off' | 'denied' | 'unsupported';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const projectId = (Constants.expoConfig?.extra as any)?.eas?.projectId ?? (Constants as any).easConfig?.projectId;

export async function getPushState(): Promise<PushState> {
  if (!projectId) return 'unsupported';
  const { status } = await Notifications.getPermissionsAsync();
  if (status === 'denied') return 'denied';
  if (status !== 'granted') return 'off';
  const { data } = await supabase.from('push_tokens').select('id').eq('kind', 'expo').limit(1);
  return data && data.length > 0 ? 'on' : 'off';
}

export async function enablePush(lang: string): Promise<PushState> {
  if (!projectId) return 'unsupported';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('orders', {
      name: 'Orders',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') return status === 'denied' ? 'denied' : 'off';
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  const { error } = await supabase.rpc('save_push_token', { p_kind: 'expo', p_token: token, p_subscription: null, p_lang: lang });
  return error ? 'off' : 'on';
}

export async function disablePush(): Promise<PushState> {
  if (!projectId) return 'unsupported';
  try {
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await supabase.from('push_tokens').delete().eq('token', token);
  } catch {
    /* nothing saved */
  }
  return 'off';
}

/** Tapping a notification opens the order it is about. */
export function onPushOpened(open: (url: string) => void): () => void {
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const url = (r.notification.request.content.data as any)?.url;
    if (typeof url === 'string') open(url);
  });
  return () => sub.remove();
}
