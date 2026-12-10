import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { haptics } from '@/lib/haptics';
import { goBack } from '@/lib/navigation';
import { ScreenHeader } from '@/components/ui/ScreenHeader';

/**
 * Card payments need a payment provider (and server-side prices) first.
 * Until then this screen says so, and Cash on Delivery is the way to pay.
 */
export default function PaymentMethodsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = usePreferences();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader title={t('payment.title')} fallback="/profile" />

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}>
        {/* Cash: available now */}
        <View style={[styles.option, { backgroundColor: colors.card, borderColor: colors.primary }]}>
          <View style={[styles.iconWrap, { backgroundColor: colors.primary + '22' }]}>
            <Ionicons name="cash-outline" size={22} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.optionTitle, { color: colors.foreground }]}>{t('checkout.cashOnDelivery')}</Text>
            <Text style={[styles.optionDesc, { color: colors.mutedForeground }]}>{t('payment.cashActive')}</Text>
          </View>
          <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
        </View>

        {/* Card: coming soon */}
        <View style={[styles.option, { backgroundColor: colors.card, borderColor: colors.border, opacity: 0.85 }]}>
          <View style={[styles.iconWrap, { backgroundColor: colors.muted + '22' }]}>
            <Ionicons name="card-outline" size={22} color={colors.muted} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.optionTitle, { color: colors.foreground }]}>{t('payment.cardSoon')}</Text>
            <Text style={[styles.optionDesc, { color: colors.mutedForeground }]}>Visa · Mastercard</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: colors.primary + '22' }]}>
            <Text style={[styles.badgeText, { color: colors.primary }]}>{t('payment.soon')}</Text>
          </View>
        </View>

        <View style={styles.notice}>
          <Ionicons name="lock-closed-outline" size={40} color={colors.muted} />
          <Text style={[styles.noticeTitle, { color: colors.foreground }]}>{t('payment.comingSoonTitle')}</Text>
          <Text style={[styles.noticeText, { color: colors.muted }]}>{t('payment.comingSoonDesc')}</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  backBtn: { padding: 4 },
  title: { fontSize: 20, fontFamily: 'App-ExtraBold' },
  content: { padding: 20, gap: 12 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  iconWrap: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  optionTitle: { fontSize: 16, fontFamily: 'App-ExtraBold' },
  optionDesc: { fontSize: 13, fontFamily: 'App-Regular', marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontFamily: 'App-ExtraBold', textTransform: 'uppercase', letterSpacing: 0.5 },
  notice: { alignItems: 'center', gap: 10, paddingTop: 40, paddingHorizontal: 24 },
  noticeTitle: { fontSize: 18, fontFamily: 'App-ExtraBold', textAlign: 'center' },
  noticeText: { fontSize: 14, fontFamily: 'App-Regular', textAlign: 'center', lineHeight: 20 },
});
