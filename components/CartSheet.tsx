import React from 'react';
import { View, Text, StyleSheet, Modal, ScrollView, Platform, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { sizedImage } from '@/lib/image';
import { useColors } from '@/hooks/useColors';
import { useCart } from '@/context/CartContext';
import { haptics } from '@/lib/haptics';
import { usePreferences } from '@/context/PreferencesContext';
import { IconButton } from '@/components/ui/IconButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { font, radius, space, type } from '@/constants/theme';

type Props = {
  visible: boolean;
  onClose: () => void;
};

/** The basket: items with quantity steppers, totals and the checkout button. */
export function CartSheet({ visible, onClose }: Props) {
  const colors = useColors();
  const { t } = usePreferences();
  const insets = useSafeAreaInsets();
  const { items, restaurant, updateQuantity, total } = useCart();

  const deliveryFee = restaurant?.deliveryFee ?? 0;
  const grandTotal = total + deliveryFee;
  const minOrder = restaurant?.minOrder ?? 0;
  const missing = Math.max(0, minOrder - total);
  const belowMinimum = missing > 0.0001;

  const goToCheckout = () => {
    haptics.medium();
    onClose();
    router.push('/checkout');
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { paddingTop: Platform.OS === 'web' ? space.lg : space.md }]}>
          <Text style={[type.h1, { color: colors.foreground }]}>{t('cart.title')}</Text>
          <IconButton
            icon="close"
            size={38}
            onPress={() => {
              haptics.light();
              onClose();
            }}
            accessibilityLabel={t('common.cancel')}
          />
        </View>

        {items.length === 0 ? (
          <View style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceAlt }]}>
              <Ionicons name="bag-handle-outline" size={30} color={colors.muted} />
            </View>
            <Text style={[type.h3, { color: colors.foreground }]}>{t('cart.empty')}</Text>
            <Text style={[type.body, { color: colors.mutedForeground }]}>{t('cart.emptyDesc')}</Text>
          </View>
        ) : (
          <>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: space.lg }}>
              {restaurant && (
                <View style={[styles.restaurant, { backgroundColor: colors.surfaceAlt }]}>
                  <Image source={{ uri: sizedImage(restaurant.imageUrl, 44) }} style={styles.restImage} contentFit="cover" />
                  <View style={{ flex: 1 }}>
                    <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={1}>{restaurant.name}</Text>
                    <Text style={[type.small, { color: colors.mutedForeground }]}>{restaurant.deliveryTime}</Text>
                  </View>
                </View>
              )}

              <View style={{ paddingHorizontal: space.md }}>
                {items.map((item, index) => {
                  const unit = item.menuItem.price + (item.selectedModifiers?.reduce((s, m) => s + m.price, 0) || 0);
                  return (
                    <View
                      key={item.id}
                      style={[styles.item, index < items.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}
                    >
                      <View style={[styles.itemImage, { backgroundColor: colors.surfaceAlt }]}>
                        <Image source={{ uri: sizedImage(item.menuItem.imageUrl, 60) }} style={StyleSheet.absoluteFill} contentFit="cover" />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={2}>{item.menuItem.name}</Text>
                        {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                          <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={2}>
                            {item.selectedModifiers.map((m) => m.choiceName).join(' · ')}
                          </Text>
                        )}
                        {item.specialInstructions ? (
                          <Text style={[type.small, { color: colors.mutedForeground, fontStyle: 'italic' }]} numberOfLines={1}>
                            “{item.specialInstructions}”
                          </Text>
                        ) : null}
                        <Text style={[type.bodyBold, { color: colors.foreground, marginTop: 4 }]}>€{(unit * item.quantity).toFixed(2)}</Text>
                      </View>
                      <View style={[styles.stepper, { backgroundColor: colors.surfaceAlt }]}>
                        <Pressable
                          onPress={() => {
                            haptics.light();
                            updateQuantity(item.id, item.quantity - 1);
                          }}
                          style={styles.stepBtn}
                          accessibilityLabel={item.quantity === 1 ? t('cart.remove') : '−'}
                        >
                          <Ionicons name={item.quantity === 1 ? 'trash-outline' : 'remove'} size={17} color={colors.foreground} />
                        </Pressable>
                        <Text style={[styles.qty, { color: colors.foreground }]}>{item.quantity}</Text>
                        <Pressable
                          onPress={() => {
                            haptics.light();
                            updateQuantity(item.id, item.quantity + 1);
                          }}
                          style={styles.stepBtn}
                          accessibilityLabel="+"
                        >
                          <Ionicons name="add" size={17} color={colors.foreground} />
                        </Pressable>
                      </View>
                    </View>
                  );
                })}

                <Pressable
                  onPress={() => {
                    haptics.light();
                    onClose();
                  }}
                  style={styles.addMore}
                  accessibilityRole="button"
                >
                  <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
                  <Text style={[type.bodyBold, { color: colors.primary }]}>{t('cart.addMore')}</Text>
                </Pressable>
              </View>
            </ScrollView>

            <View style={[styles.footer, { paddingBottom: insets.bottom + space.md, borderTopColor: colors.border, backgroundColor: colors.background }]}>
              {belowMinimum && (
                <View style={[styles.minNotice, { backgroundColor: colors.primaryLight }]}>
                  <Ionicons name="information-circle" size={18} color={colors.primary} />
                  <Text style={[type.small, { color: colors.foreground, flex: 1 }]}>
                    {t('cart.minOrderNotice', { min: '€' + minOrder.toFixed(2), missing: '€' + missing.toFixed(2) })}
                  </Text>
                </View>
              )}
              <View style={styles.totalRow}>
                <Text style={[type.body, { color: colors.mutedForeground }]}>{t('checkout.subtotal')}</Text>
                <Text style={[type.body, { color: colors.foreground }]}>€{total.toFixed(2)}</Text>
              </View>
              <View style={styles.totalRow}>
                <Text style={[type.body, { color: colors.mutedForeground }]}>{t('checkout.deliveryFee')}</Text>
                <Text style={[type.body, { color: deliveryFee === 0 ? colors.success : colors.foreground }]}>
                  {deliveryFee === 0 ? t('checkout.free') : `€${deliveryFee.toFixed(2)}`}
                </Text>
              </View>
              <PressableScale
                onPress={goToCheckout}
                disabled={belowMinimum}
                accessibilityRole="button"
                style={[styles.checkout, { backgroundColor: colors.primary, opacity: belowMinimum ? 0.45 : 1 }]}
              >
                <Text style={styles.checkoutText}>{t('cart.checkout', { total: '€' + grandTotal.toFixed(2) })}</Text>
              </PressableScale>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.md, paddingBottom: space.md },
  restaurant: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginHorizontal: space.md, padding: space.sm, borderRadius: radius.lg, marginBottom: space.xs },
  restImage: { width: 44, height: 44, borderRadius: 12 },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.md },
  itemImage: { width: 60, height: 60, borderRadius: 12, overflow: 'hidden' },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, height: 38 },
  stepBtn: { width: 34, height: 38, alignItems: 'center', justifyContent: 'center' },
  qty: { minWidth: 18, textAlign: 'center', fontSize: 15, fontFamily: font.bold },
  addMore: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: space.md },
  footer: { paddingHorizontal: space.md, paddingTop: space.md, gap: space.xs, borderTopWidth: StyleSheet.hairlineWidth },
  minNotice: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: space.sm, borderRadius: radius.md, marginBottom: space.xs },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between' },
  checkout: { height: 56, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginTop: space.sm },
  checkoutText: { color: '#fff', fontSize: 16, fontFamily: font.bold },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xs, padding: space.xl },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: space.xs },
});
