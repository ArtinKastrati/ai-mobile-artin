import React, { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, withSpring, withSequence, useSharedValue } from 'react-native-reanimated';
import { useColors } from '@/hooks/useColors';
import { useCart } from '@/context/CartContext';
import { usePreferences } from '@/context/PreferencesContext';
import { PressableScale } from '@/components/ui/PressableScale';
import { font, radius, space, shadow } from '@/constants/theme';

type Props = {
  onPress: () => void;
};

/** Floating "View basket" bar shown while the cart has items. */
export function CartButton({ onPress }: Props) {
  const colors = useColors();
  const { itemCount, total } = useCart();
  const { t } = usePreferences();
  const scale = useSharedValue(1);

  useEffect(() => {
    if (itemCount > 0) {
      scale.value = withSequence(withSpring(1.05, { damping: 12 }), withSpring(1, { damping: 12 }));
    }
  }, [itemCount, scale]);

  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  if (itemCount === 0) return null;

  return (
    <Animated.View style={[styles.wrapper, animStyle]}>
      <PressableScale
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${t('cart.viewCart')}, ${itemCount}, €${total.toFixed(2)}`}
        style={[styles.button, { backgroundColor: colors.primary }, shadow(colors.shadow, 3)]}
      >
        <View style={styles.badge}>
          <Text style={[styles.badgeText, { color: colors.primary }]}>{itemCount}</Text>
        </View>
        <Text style={styles.label}>{t('cart.viewCart')}</Text>
        <Text style={styles.price}>€{total.toFixed(2)}</Text>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'absolute', bottom: space.md, left: space.md, right: space.md },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    gap: space.sm,
  },
  badge: {
    minWidth: 28,
    height: 28,
    paddingHorizontal: 6,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  badgeText: { fontSize: 13, fontFamily: font.extrabold },
  label: { flex: 1, color: '#fff', fontSize: 16, fontFamily: font.bold },
  price: { color: '#fff', fontSize: 16, fontFamily: font.extrabold },
});
