import React from 'react';
import { View, Text, StyleSheet, Switch, Platform } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { usePush } from '@/hooks/usePush';
import { haptics } from '@/lib/haptics';
import { radius, space, type } from '@/constants/theme';

/** On/off switch for push notifications on this device. */
export function PushSettingRow({ label, hideWhenOn }: { label?: string; hideWhenOn?: boolean }) {
  const colors = useColors();
  const { t } = usePreferences();
  const { state, busy, enable, disable } = usePush();
  if (state === null || (hideWhenOn && (state === 'on' || state === 'unsupported'))) return null;

  const on = state === 'on';
  const sub =
    state === 'on' ? t('push.settingOn') : state === 'denied' ? t('push.settingDenied') : state === 'unsupported' ? t('push.settingUnsupported') : t('push.settingOff');

  return (
    <View style={[styles.row, { backgroundColor: colors.surfaceAlt }]}>
      <View style={[styles.icon, { backgroundColor: on ? colors.primary : colors.card }]}>
        <Ionicons name={on ? 'notifications' : 'notifications-off-outline'} size={18} color={on ? '#fff' : colors.mutedForeground} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[type.bodyBold, { color: colors.foreground }]}>{label ?? t('push.setting')}</Text>
        <Text style={[type.small, { color: colors.mutedForeground }]}>{sub}</Text>
        {state === 'unsupported' && Platform.OS === 'web' ? (
          <Text style={[type.caption, { color: colors.mutedForeground, marginTop: 2 }]}>{t('push.unsupportedHint')}</Text>
        ) : null}
      </View>
      <Switch
        value={on}
        disabled={busy || state === 'unsupported' || state === 'denied'}
        onValueChange={(v) => {
          haptics.selection();
          v ? enable() : disable();
        }}
        thumbColor="#fff"
        trackColor={{ true: colors.primary, false: colors.border }}
        accessibilityLabel={label ?? t('push.setting')}
        {...(Platform.OS === 'web' ? ({ activeThumbColor: '#fff' } as any) : {})}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.lg, marginTop: space.md },
  icon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
