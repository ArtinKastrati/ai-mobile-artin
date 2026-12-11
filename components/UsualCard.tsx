import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { useData } from '@/context/DataContext';
import { useCart } from '@/context/CartContext';
import { useOpenStatus } from '@/hooks/useOpenStatus';
import { findUsual } from '@/lib/usual';
import { sizedImage } from '@/lib/image';
import { haptics } from '@/lib/haptics';
import { PressableScale } from '@/components/ui/PressableScale';
import { font, radius, space, type, shadow } from '@/constants/theme';

/** "Your usual" — the order this customer repeats, one tap from checkout. */
export function UsualCard() {
  const colors = useColors();
  const { t } = usePreferences();
  const { orders, restaurants, menuItems } = useData();
  const { reorderItems } = useCart();

  const usual = useMemo(() => findUsual(orders), [orders]);
  const restaurant = usual ? restaurants.find((r) => r.id === usual.order.restaurantId) : undefined;
  const openNow = useOpenStatus(restaurant?.openingHours);

  // today's menu: dishes still on it and not sold out, at today's prices
  const rebuilt = useMemo(() => {
    if (!usual) return [];
    return (usual.order.itemsRaw ?? [])
      .map((raw) => {
        const menuItem = menuItems.find((m) => m.id === raw.menuItemId);
        if (!menuItem || menuItem.isAvailable === false) return null;
        return { menuItem, quantity: raw.quantity, selectedModifiers: raw.selectedModifiers, specialInstructions: raw.specialInstructions };
      })
      .filter((x): x is NonNullable<typeof x> => !!x);
  }, [usual, menuItems]);

  if (!usual || !restaurant || rebuilt.length === 0) return null;

  const price = rebuilt.reduce(
    (sum, i) => sum + (i.menuItem.price + (i.selectedModifiers ?? []).reduce((m, x) => m + (x.price ?? 0), 0)) * i.quantity,
    0
  );
  const names = rebuilt.map((i) => (i.quantity > 1 ? `${i.quantity}× ${i.menuItem.name}` : i.menuItem.name)).join(', ');

  const go = () => {
    haptics.medium();
    reorderItems(rebuilt, restaurant);
    router.push('/checkout');
  };

  return (
    <PressableScale onPress={go} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`${t('usual.title')}: ${names}, ${restaurant.name}`} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, shadow(colors.shadow, 2)]}>
      <View style={styles.photo}>
        <Image source={{ uri: sizedImage(restaurant.imageUrl, 120) }} style={StyleSheet.absoluteFill} contentFit="cover" />
        <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)']} style={StyleSheet.absoluteFill} />
        {usual.times > 1 && (
          <View style={[styles.times, { backgroundColor: colors.primary }]}>
            <Text style={styles.timesText}>{usual.times}×</Text>
          </View>
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.label, { color: colors.primary }]}>{usual.times > 1 ? t('usual.title') : t('usual.again')}</Text>
        <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={1}>{names}</Text>
        <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={1}>
          {restaurant.name}  ·  €{price.toFixed(2)}
        </Text>
        <View style={[styles.cta, { backgroundColor: openNow.open ? colors.foreground : colors.primaryLight }]}>
          <Ionicons name={openNow.open ? 'refresh' : 'calendar-outline'} size={14} color={openNow.open ? colors.background : colors.primary} />
          <Text style={[type.smallBold, { color: openNow.open ? colors.background : colors.primary }]} numberOfLines={1}>
            {openNow.open ? t('usual.orderAgain') : openNow.label}
          </Text>
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: space.md, marginTop: space.lg, padding: space.sm, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  photo: { width: 92, height: 92, borderRadius: radius.lg, overflow: 'hidden' },
  times: { position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill },
  timesText: { color: '#fff', fontSize: 11, fontFamily: font.extrabold },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 12, height: 30, borderRadius: radius.pill, marginTop: 6, maxWidth: '100%' },
});
