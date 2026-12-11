import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { useNotification } from '@/context/NotificationContext';
import { Alert } from '@/lib/alert';
import { CUSTOMER_MESSAGES, DRIVER_MESSAGES } from '@/lib/drivers';
import { useOrderMessages } from '@/hooks/useOrderMessages';
import { font, radius, space, type } from '@/constants/theme';

type Props = {
  orderId: string;
  me: 'customer' | 'driver';
  /** The other person's first name, for the heading. */
  otherName?: string;
};

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

/** Ready-made messages between customer and driver: the latest few, plus one-tap replies. */
export function QuickMessages({ orderId, me, otherName }: Props) {
  const colors = useColors();
  const { t } = usePreferences();
  const { showNotification } = useNotification();
  const [sending, setSending] = useState<string | null>(null);
  const { messages, send } = useOrderMessages(orderId, me, (m) =>
    showNotification(me === 'customer' ? t('messages.fromDriver') : t('messages.fromCustomer'), t(`messages.${m.kind}`))
  );

  const options = me === 'customer' ? CUSTOMER_MESSAGES : DRIVER_MESSAGES;
  const recent = messages.slice(-3);
  const sentKinds = new Set(messages.filter((m) => m.sender === me).map((m) => m.kind));

  const tap = async (kind: string) => {
    setSending(kind);
    const { errorKey } = await send(kind);
    setSending(null);
    if (errorKey) Alert.alert(t('common.error'), t(errorKey));
  };

  return (
    <View style={[styles.box, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.head}>
        <Ionicons name="chatbubbles-outline" size={16} color={colors.foreground} />
        <Text style={[type.bodyBold, { color: colors.foreground, flex: 1 }]}>
          {me === 'customer' ? t('messages.titleCustomer', { name: otherName ?? '' }) : t('messages.titleDriver')}
        </Text>
      </View>

      {recent.length > 0 ? (
        <View style={{ gap: 6 }}>
          {recent.map((m) => {
            const mine = m.sender === me;
            return (
              <View key={m.id} style={[styles.bubbleRow, mine && { justifyContent: 'flex-end' }]}>
                <View style={[styles.bubble, { backgroundColor: mine ? colors.primary : colors.surfaceAlt }]}>
                  <Text style={[type.small, { color: mine ? '#fff' : colors.foreground, fontFamily: font.semibold }]}>{t(`messages.${m.kind}`)}</Text>
                  <Text style={[styles.time, { color: mine ? 'rgba(255,255,255,0.75)' : colors.muted }]}>{timeOf(m.createdAt)}</Text>
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={[type.small, { color: colors.mutedForeground }]}>{t('messages.empty')}</Text>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {options.map((kind) => {
          const sent = sentKinds.has(kind);
          return (
            <Pressable
              key={kind}
              onPress={() => tap(kind)}
              disabled={sending !== null}
              style={[styles.chip, { borderColor: sent ? colors.primary : colors.border, backgroundColor: sent ? colors.primaryLight : colors.background, opacity: sending === kind ? 0.5 : 1 }]}
              accessibilityRole="button"
              accessibilityLabel={t(`messages.${kind}`)}
            >
              <Text style={[styles.chipText, { color: sent ? colors.primary : colors.foreground }]}>{t(`messages.${kind}`)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radius.xl, padding: space.md, gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bubbleRow: { flexDirection: 'row' },
  bubble: { maxWidth: '82%', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, gap: 1 },
  time: { fontSize: 10, fontFamily: font.medium, alignSelf: 'flex-end' },
  chips: { gap: 6, paddingRight: space.sm },
  chip: { paddingHorizontal: 12, height: 34, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center' },
  chipText: { fontSize: 13, fontFamily: font.semibold },
});
