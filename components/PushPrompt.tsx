import React, { useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { usePush } from '@/hooks/usePush';
import { haptics } from '@/lib/haptics';
import { PressableScale } from '@/components/ui/PressableScale';
import { radius, space, type } from '@/constants/theme';

/**
 * "Get a ping when it's on the way" — asks for notifications at the moment
 * they're clearly useful (right after ordering), never on first launch.
 */
export function PushPrompt() {
  const colors = useColors();
  const { t } = usePreferences();
  const { state, busy, enable } = usePush();
  const [result, setResult] = useState<string | null>(null);

  if (state !== 'off' && !result) return null;

  const turnOn = async () => {
    haptics.medium();
    const s = await enable();
    setResult(s === 'on' ? t('push.enabled') : s === 'denied' ? t('push.denied') : t('push.failed'));
    if (s === 'on') haptics.notificationSuccess();
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.icon, { backgroundColor: colors.primaryLight }]}>
        <Ionicons name={result && state === 'on' ? 'notifications' : 'notifications-outline'} size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[type.bodyBold, { color: colors.foreground }]}>{result ?? t('push.promptTitle')}</Text>
        {!result && <Text style={[type.small, { color: colors.mutedForeground }]}>{t('push.promptBody')}</Text>}
      </View>
      {!result && (
        <PressableScale onPress={turnOn} disabled={busy} style={[styles.btn, { backgroundColor: colors.primary }]} accessibilityRole="button">
          {busy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={[type.smallBold, { color: '#fff' }]}>{t('push.turnOn')}</Text>}
        </PressableScale>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  btn: { paddingHorizontal: 14, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
