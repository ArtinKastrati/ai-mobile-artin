import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Alert } from '@/lib/alert';
import { sizedImage } from '@/lib/image';
import { useColors } from '@/hooks/useColors';
import { MenuItem, Restaurant } from '@/data/mockData';
import { useCart } from '@/context/CartContext';
import { haptics } from '@/lib/haptics';
import { usePreferences } from '@/context/PreferencesContext';
import { CustomizationSheet } from './CustomizationSheet';
import { PressableScale } from '@/components/ui/PressableScale';
import { font, radius, space, type } from '@/constants/theme';

type Props = {
  item: MenuItem;
  restaurant: Restaurant;
  /** Hide the divider under the last row of a section. */
  last?: boolean;
};

/**
 * One dish on a restaurant menu. Tapping the row opens the dish sheet;
 * the + button adds dishes without options straight to the basket.
 */
export function FoodItemCard({ item, restaurant, last }: Props) {
  const colors = useColors();
  const { t } = usePreferences();
  const { addItem, items, restaurant: cartRestaurant, clearAndAddItem } = useCart();
  const [sheetVisible, setSheetVisible] = useState(false);

  const hasModifiers = !!item.modifierGroups && item.modifierGroups.length > 0;
  const soldOut = item.isAvailable === false;
  const inBasket = items.filter((i) => i.menuItem.id === item.id).reduce((sum, i) => sum + i.quantity, 0);

  const openSheet = () => {
    if (soldOut) return;
    haptics.light();
    setSheetVisible(true);
  };

  const quickAdd = () => {
    if (hasModifiers) return openSheet();
    haptics.light();
    if (cartRestaurant && cartRestaurant.id !== restaurant.id) {
      Alert.alert(
        t('cart.conflictTitle'),
        t('cart.conflictBody').replace('{newRest}', restaurant.name).replace('{oldRest}', cartRestaurant.name),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('cart.conflictConfirm'),
            style: 'destructive',
            onPress: () => {
              haptics.heavy();
              clearAndAddItem(item, restaurant);
            },
          },
        ]
      );
    } else {
      addItem(item, restaurant);
    }
  };

  return (
    <>
      <PressableScale
        onPress={openSheet}
        disabled={soldOut}
        scaleTo={0.985}
        accessibilityLabel={`${item.name}, €${item.price.toFixed(2)}${soldOut ? `, ${t('restaurant.soldOut')}` : ''}`}
        style={[styles.row, !last && { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth }]}
      >
        <View style={[styles.text, soldOut && styles.faded]}>
          {inBasket > 0 && (
            <View style={[styles.countTag, { backgroundColor: colors.primary }]}>
              <Text style={styles.countText}>{inBasket}×</Text>
            </View>
          )}
          <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={2}>
            {item.name}
          </Text>
          {item.description ? (
            <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={2}>
              {item.description}
            </Text>
          ) : null}
          <View style={styles.priceRow}>
            <Text style={[type.bodyBold, { color: colors.foreground }]}>€{item.price.toFixed(2)}</Text>
            {soldOut ? (
              <View style={[styles.popular, { backgroundColor: colors.surfaceAlt }]}>
                <Text style={[styles.popularText, { color: colors.mutedForeground }]}>{t('restaurant.soldOut')}</Text>
              </View>
            ) : item.popular && (
              <View style={[styles.popular, { backgroundColor: colors.primaryLight }]}>
                <Ionicons name="flame" size={11} color={colors.primary} />
                <Text style={[styles.popularText, { color: colors.primary }]}>{t('restaurant.popular')}</Text>
              </View>
            )}
          </View>
        </View>

        <View>
          <View style={[styles.imageWrap, { backgroundColor: colors.surfaceAlt }, soldOut && styles.faded]}>
            <Image source={{ uri: sizedImage(item.imageUrl, 100) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
          </View>
          {!soldOut && (
          <Pressable
            onPress={(e) => {
              e.stopPropagation?.();
              quickAdd();
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`${t('customize.addToBasketShort')} ${item.name}`}
            style={[styles.add, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Ionicons name="add" size={20} color={colors.primary} />
          </Pressable>
          )}
        </View>
      </PressableScale>

      <CustomizationSheet visible={sheetVisible} onClose={() => setSheetVisible(false)} item={item} restaurant={restaurant} />
    </>
  );
}

const styles = StyleSheet.create({
  faded: { opacity: 0.45 },
  row: { flexDirection: 'row', gap: space.md, paddingVertical: space.md },
  text: { flex: 1, gap: 4, justifyContent: 'center' },
  countTag: { alignSelf: 'flex-start', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, marginBottom: 2 },
  countText: { color: '#fff', fontSize: 11, fontFamily: font.extrabold },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: 2 },
  popular: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill },
  popularText: { fontSize: 11, fontFamily: font.bold },
  imageWrap: { width: 104, height: 104, borderRadius: radius.md, overflow: 'hidden' },
  add: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
