import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, Platform, ActivityIndicator } from 'react-native';
import { Alert } from '@/lib/alert';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { useCart } from '@/context/CartContext';
import { Image } from 'expo-image';
import { sizedImage } from '@/lib/image';
import { haptics } from '@/lib/haptics';
import { usePreferences } from '@/context/PreferencesContext';
import { useData } from '@/context/DataContext';
import { useAuth } from '@/context/AuthContext';
import { orderErrorKey } from '@/lib/orderErrors';
import { isOpenAt } from '@/lib/hours';
import { WhenPicker } from '@/components/WhenPicker';
import { fetchCreditCount } from '@/lib/referral';
import { quoteOrder, type Quote } from '@/lib/pricing';

const CREDIT_CODE = 'FREE_DELIVERY_CREDIT';
import { goBack } from '@/lib/navigation';
import { markGroupOrdered } from '@/lib/groupOrders';
import { IconButton } from '@/components/ui/IconButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { font, radius, space, type } from '@/constants/theme';

export default function CheckoutScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = usePreferences();
  const { promoCode: promoParam, group: groupCode } = useLocalSearchParams<{ promoCode?: string; group?: string }>();
  const { session } = useAuth();
  const { addresses, addOrder, menuItems, refreshData } = useData();
  const { items, restaurant, total, clearCart, removeItem } = useCart();

  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [scheduledFor, setScheduledFor] = useState<string | null>(null);
  const [isNoteFocused, setIsNoteFocused] = useState(false);

  // Promo states
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [isPromoFocused, setIsPromoFocused] = useState(false);

  useEffect(() => {
    if (addresses.length > 0) {
      setSelectedAddressId(addresses[0].id);
    }
  }, [addresses]);

  // What the database says the promo is worth (it decides prices)
  const [promoQuote, setPromoQuote] = useState<Quote | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);

  const quoteLines = () =>
    items.map((i) => ({
      menuItemId: i.menuItem.id,
      quantity: i.quantity,
      selectedModifiers: i.selectedModifiers,
      specialInstructions: i.specialInstructions,
    }));

  const applyCode = async (raw: string) => {
    const code = raw.trim().toUpperCase();
    if (!code || !restaurant) return;
    if (!session) {
      setPromoError(t('common.signInRequired'));
      return;
    }
    setCheckingPromo(true);
    const res = await quoteOrder(restaurant.id, quoteLines(), code);
    setCheckingPromo(false);
    if ('quote' in res) {
      setAppliedPromo(code);
      setPromoQuote(res.quote);
      setPromoError(null);
    } else {
      setAppliedPromo(null);
      setPromoQuote(null);
      setPromoError(t(res.errorKey));
    }
  };

  // a code from a home-screen banner is checked straight away
  useEffect(() => {
    const code = typeof promoParam === 'string' ? promoParam.trim().toUpperCase() : '';
    if (code && restaurant && session) {
      setPromoCode(code);
      applyCode(code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promoParam, restaurant?.id, session]);

  // the basket changed (e.g. a sold-out dish was removed): check the code again
  const basketKey = items.map((i) => `${i.id}x${i.quantity}`).join('|');
  useEffect(() => {
    if (appliedPromo && appliedPromo !== CREDIT_CODE) applyCode(appliedPromo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basketKey]);

  // Free-delivery credits from invites (checked and used up by the database)
  const [credits, setCredits] = useState(0);
  const userId = session?.user?.id;
  useEffect(() => {
    if (userId) fetchCreditCount(userId).then(setCredits).catch(() => {});
  }, [userId]);
  const usingCredit = appliedPromo === CREDIT_CODE;
  const toggleCredit = () => {
    haptics.selection();
    setPromoError(null);
    setPromoQuote(null);
    setAppliedPromo(usingCredit ? null : CREDIT_CODE);
    if (!usingCredit) setPromoCode('');
  };

  const deliveryFee = restaurant?.deliveryFee ?? 0;
  const deliveryFeeFinal = usingCredit ? 0 : promoQuote ? promoQuote.delivery : deliveryFee;
  const discountValue = promoQuote?.discount ?? 0;
  const grandTotal = Math.max(0, Math.round((total + deliveryFeeFinal - discountValue) * 100) / 100);

  const handleApplyPromo = () => {
    haptics.medium();
    applyCode(promoCode);
  };

  const handlePlaceOrder = async () => {
    if (!session) {
      Alert.alert(
        t('common.signInRequired'),
        t('checkout.signInToOrder'),
        [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('auth.signIn'), onPress: () => router.push('/auth') },
        ]
      );
      return;
    }

    const selectedAddress = addresses.find((a) => a.id === selectedAddressId);
    if (!selectedAddress) {
      Alert.alert(t('checkout.addressRequired'), t('checkout.pleaseEnterAddress'));
      return;
    }

    // Closed now: the order has to be scheduled for when it's open
    if (restaurant && !scheduledFor && !isOpenAt(restaurant.openingHours, new Date())) {
      Alert.alert(t('hours.closedNow'), t('hours.pickTime'));
      return;
    }

    // Dishes the restaurant marked sold out after they went into the basket
    const soldOut = items.filter((i) => menuItems.find((m) => m.id === i.menuItem.id)?.isAvailable === false);
    if (soldOut.length > 0) {
      soldOut.forEach((i) => removeItem(i.id));
      Alert.alert(
        t('checkout.soldOutTitle'),
        t('checkout.soldOutBody', { items: [...new Set(soldOut.map((i) => i.menuItem.name))].join(', ') })
      );
      return;
    }

    if (restaurant && total < restaurant.minOrder) {
      Alert.alert(
        t('checkout.minOrderTitle'),
        t('checkout.minOrderMessage', { min: '€' + restaurant.minOrder.toFixed(2) })
      );
      return;
    }

    // Cash on Delivery is the only way to pay until card payments launch.
    const paymentLabel = t('checkout.cashOnDelivery');

    haptics.heavy();
    setLoading(true);

    const orderItems = items.map((item) => {
      const mods = item.selectedModifiers && item.selectedModifiers.length > 0
        ? ` (${item.selectedModifiers.map(m => m.choiceName).join(', ')})`
        : '';
      const notes = item.specialInstructions ? ` [Notes: ${item.specialInstructions}]` : '';
      return `${item.menuItem.name}${mods}${notes} x${item.quantity}`;
    });
    
    const itemsRaw = items.map((item) => ({
      menuItemId: item.menuItem.id,
      quantity: item.quantity,
      selectedModifiers: item.selectedModifiers,
      specialInstructions: item.specialInstructions,
    }));

    if (!restaurant) {
      setLoading(false);
      return;
    }

    // The driver sees the address details, so the address's saved notes and the
    // note typed at checkout travel with them.
    const extraNotes = [selectedAddress.notes, note]
      .map((n) => n?.trim())
      .filter(Boolean)
      .join(' · ');
    const addressDetails = extraNotes
      ? `${selectedAddress.details}\n${t('checkout.driverNote')}: ${extraNotes}`
      : selectedAddress.details;

    const { error, orderId } = await addOrder(
      restaurant.id,
      orderItems,
      grandTotal,
      selectedAddress.label,
      addressDetails,
      discountValue > 0 ? discountValue : undefined,
      appliedPromo || undefined,
      paymentLabel,
      itemsRaw,
      scheduledFor ?? undefined,
      selectedAddress.lat != null && selectedAddress.lng != null ? { lat: selectedAddress.lat, lng: selectedAddress.lng } : undefined
    );

    setLoading(false);
    if (error) {
      const key = orderErrorKey(error);
      // prices moved under us: reload the menu (the basket follows it) and re-check the code
      if (key === 'checkout.errorPriceChanged') {
        await refreshData();
        if (appliedPromo && appliedPromo !== CREDIT_CODE) applyCode(appliedPromo);
      }
      Alert.alert(t('common.error'), key ? t(key) : t('checkout.orderFailed', { error }));
      return;
    }
    // Go to the orders list first, so the emptied cart never shows a €0.00 checkout.
    clearCart();
    // A group order: tell everyone in the group it has been placed.
    if (groupCode && orderId) {
      await markGroupOrdered(String(groupCode), orderId);
    }
    // Celebrate: full-screen confirmation with confetti and the order ticket.
    router.replace({ pathname: '/order-success', params: { id: orderId ?? '' } });
  };

  const topPadding = Platform.OS === 'web' ? 12 : insets.top;
  const itemCount = items.reduce((n, i) => n + i.quantity, 0);

  const addressIcon = (label: string) =>
    label.toLowerCase().includes('home') || label.toLowerCase().includes('shtëpi')
      ? 'home'
      : label.toLowerCase().includes('work') || label.toLowerCase().includes('pun')
      ? 'briefcase'
      : 'location';

  const Divider = () => <View style={[styles.divider, { backgroundColor: colors.surfaceAlt }]} />;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPadding + 8, borderBottomColor: colors.border }]}>
        <IconButton
          icon="close"
          size={38}
          onPress={() => {
            haptics.light();
            goBack('/');
          }}
          accessibilityLabel={t('common.back')}
        />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={[type.h3, { color: colors.foreground }]}>{t('checkout.title')}</Text>
          {restaurant ? (
            <Text style={[type.caption, { color: colors.mutedForeground }]} numberOfLines={1}>{restaurant.name}</Text>
          ) : null}
        </View>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 130 }} showsVerticalScrollIndicator={false}>
        {/* Delivery */}
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={[type.h2, { color: colors.foreground }]}>{t('checkout.deliverySection')}</Text>
            {restaurant ? (
              <View style={[styles.etaPill, { backgroundColor: colors.surfaceAlt }]}>
                <Ionicons name="time-outline" size={14} color={colors.foreground} />
                <Text style={[type.smallBold, { color: colors.foreground }]}>{restaurant.deliveryTime}</Text>
              </View>
            ) : null}
          </View>

          {addresses.map((addr) => {
            const selected = selectedAddressId === addr.id;
            return (
              <Pressable
                key={addr.id}
                onPress={() => {
                  haptics.selection();
                  setSelectedAddressId(addr.id);
                }}
                style={[styles.option, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primaryLight : colors.background }]}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
              >
                <View style={[styles.optionIcon, { backgroundColor: selected ? colors.primary : colors.surfaceAlt }]}>
                  <Ionicons name={addressIcon(addr.label)} size={18} color={selected ? '#fff' : colors.foreground} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={1}>{addr.label}</Text>
                  <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={2}>{addr.details}</Text>
                </View>
                <View style={[styles.radio, { borderColor: selected ? colors.primary : colors.border }]}>
                  {selected && <View style={[styles.radioDot, { backgroundColor: colors.primary }]} />}
                </View>
              </Pressable>
            );
          })}

          <Pressable
            onPress={() => {
              haptics.light();
              router.push('/profile/addresses');
            }}
            style={[styles.option, styles.dashed, { borderColor: colors.border }]}
            accessibilityRole="button"
          >
            <View style={[styles.optionIcon, { backgroundColor: colors.primaryLight }]}>
              <Ionicons name={addresses.length > 0 ? 'create-outline' : 'add'} size={18} color={colors.primary} />
            </View>
            <Text style={[type.bodyBold, { color: colors.primary, flex: 1 }]}>
              {addresses.length > 0 ? t('common.manage') : t('addresses.addNew')}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>

          <View style={[styles.inputBox, { backgroundColor: colors.surfaceAlt, borderColor: isNoteFocused ? colors.primary : 'transparent' }]}>
            <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.mutedForeground} style={{ marginTop: 2 }} />
            <TextInput
              style={[styles.input, { color: colors.foreground }]}
              placeholder={`${t('checkout.driverNote')} · ${t('checkout.driverNotePlaceholder')}`}
              placeholderTextColor={colors.muted}
              value={note}
              onChangeText={setNote}
              multiline
              maxLength={200}
              onFocus={() => setIsNoteFocused(true)}
              onBlur={() => setIsNoteFocused(false)}
            />
          </View>
        </View>

        <Divider />

        {/* When */}
        {restaurant && (
          <View style={styles.section}>
            <Text style={[type.h2, styles.sectionTitle, { color: colors.foreground }]}>{t('hours.when')}</Text>
            <WhenPicker hours={restaurant.openingHours} deliveryTime={restaurant.deliveryTime} value={scheduledFor} onChange={setScheduledFor} />
          </View>
        )}

        <Divider />

        {/* Payment */}
        <View style={styles.section}>
          <Text style={[type.h2, styles.sectionTitle, { color: colors.foreground }]}>{t('checkout.payment')}</Text>
          <View style={[styles.option, { borderColor: colors.primary, backgroundColor: colors.primaryLight }]} accessibilityRole="radio" accessibilityState={{ checked: true }}>
            <View style={[styles.optionIcon, { backgroundColor: colors.primary }]}>
              <Ionicons name="cash-outline" size={18} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[type.bodyBold, { color: colors.foreground }]}>{t('checkout.cashOnDelivery')}</Text>
              <Text style={[type.small, { color: colors.mutedForeground }]}>{t('checkout.payWithCash')}</Text>
            </View>
            <View style={[styles.radio, { borderColor: colors.primary }]}>
              <View style={[styles.radioDot, { backgroundColor: colors.primary }]} />
            </View>
          </View>
          <Pressable
            onPress={() => {
              haptics.light();
              router.push('/profile/payment');
            }}
            style={[styles.option, { borderColor: colors.border, opacity: 0.7 }]}
            accessibilityRole="button"
          >
            <View style={[styles.optionIcon, { backgroundColor: colors.surfaceAlt }]}>
              <Ionicons name="card-outline" size={18} color={colors.mutedForeground} />
            </View>
            <Text style={[type.bodyBold, { color: colors.foreground, flex: 1 }]}>{t('payment.cardSoon')}</Text>
            <View style={[styles.tag, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[styles.tagText, { color: colors.mutedForeground }]}>{t('payment.soon')}</Text>
            </View>
          </Pressable>
        </View>

        <Divider />

        {/* Promo code */}
        <View style={styles.section}>
          <Text style={[type.h2, styles.sectionTitle, { color: colors.foreground }]}>{t('checkout.promoCode')}</Text>
          {credits > 0 && deliveryFee > 0 && (
            <Pressable
              onPress={toggleCredit}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: usingCredit }}
              style={[styles.option, { borderColor: usingCredit ? colors.success : colors.border, backgroundColor: usingCredit ? colors.successLight : colors.background }]}
            >
              <View style={[styles.optionIcon, { backgroundColor: usingCredit ? colors.success : colors.successLight }]}>
                <Ionicons name="gift" size={18} color={usingCredit ? '#fff' : colors.success} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[type.bodyBold, { color: colors.foreground }]}>{t('invite.useCredit')}</Text>
                <Text style={[type.small, { color: colors.mutedForeground }]}>
                  {credits === 1 ? t('invite.useCreditSubOne') : t('invite.useCreditSub', { count: credits })}
                </Text>
              </View>
              <Ionicons name={usingCredit ? 'checkbox' : 'square-outline'} size={22} color={usingCredit ? colors.success : colors.muted} />
            </Pressable>
          )}
          <View style={styles.promoRow}>
            <View style={[styles.inputBox, styles.promoInput, { backgroundColor: colors.surfaceAlt, borderColor: isPromoFocused ? colors.primary : 'transparent' }]}>
              <Ionicons name="pricetag-outline" size={18} color={colors.mutedForeground} />
              <TextInput
                style={[styles.input, { color: colors.foreground }]}
                placeholder={t('checkout.promoPlaceholder')}
                placeholderTextColor={colors.muted}
                value={promoCode}
                onChangeText={(val) => {
                  setPromoCode(val);
                  setPromoError(null);
                }}
                autoCapitalize="characters"
                autoCorrect={false}
                onFocus={() => setIsPromoFocused(true)}
                onBlur={() => setIsPromoFocused(false)}
                onSubmitEditing={handleApplyPromo}
              />
            </View>
            <PressableScale onPress={handleApplyPromo} style={[styles.applyBtn, { backgroundColor: colors.foreground }]} accessibilityRole="button">
              <Text style={[styles.applyText, { color: colors.background }]}>{checkingPromo ? t('checkout.checkingPromo') : t('common.apply')}</Text>
            </PressableScale>
          </View>
          {appliedPromo ? (
            <View style={[styles.feedback, { backgroundColor: colors.successLight }]}>
              <Ionicons name="checkmark-circle" size={16} color={colors.success} />
              <Text style={[type.smallBold, { color: colors.success }]}>
                {usingCredit
                  ? t('invite.using')
                  : discountValue > 0
                  ? t('checkout.promoDiscount', { code: appliedPromo, amount: discountValue.toFixed(2) })
                  : t('checkout.promoFreeDelivery', { code: appliedPromo })}
              </Text>
            </View>
          ) : null}
          {promoError ? (
            <View style={[styles.feedback, { backgroundColor: colors.errorLight }]}>
              <Ionicons name="alert-circle" size={16} color={colors.error} />
              <Text style={[type.smallBold, { color: colors.error }]}>{promoError}</Text>
            </View>
          ) : null}
        </View>

        <Divider />

        {/* Order summary */}
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={[type.h2, { color: colors.foreground }]}>{t('checkout.orderSummary')}</Text>
            <Text style={[type.small, { color: colors.mutedForeground }]}>{itemCount === 1 ? t('checkout.itemsCountOne') : t('checkout.itemsCount', { count: String(itemCount) })}</Text>
          </View>
          {items.map((item) => {
            const unit = item.menuItem.price + (item.selectedModifiers?.reduce((sum, m) => sum + m.price, 0) || 0);
            return (
              <View key={item.id} style={styles.line}>
                <View style={[styles.qtyBox, { backgroundColor: colors.surfaceAlt }]}>
                  <Text style={[type.smallBold, { color: colors.foreground }]}>{item.quantity}×</Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={2}>{item.menuItem.name}</Text>
                  {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                    <Text style={[type.small, { color: colors.mutedForeground }]}>{item.selectedModifiers.map((m) => m.choiceName).join(' · ')}</Text>
                  )}
                  {item.specialInstructions ? (
                    <Text style={[type.small, { color: colors.mutedForeground, fontStyle: 'italic' }]} numberOfLines={1}>“{item.specialInstructions}”</Text>
                  ) : null}
                </View>
                <Text style={[type.bodyBold, { color: colors.foreground }]}>€{(unit * item.quantity).toFixed(2)}</Text>
              </View>
            );
          })}

          <View style={[styles.totals, { borderTopColor: colors.border }]}>
            <View style={styles.totalRow}>
              <Text style={[type.body, { color: colors.mutedForeground }]}>{t('checkout.subtotal')}</Text>
              <Text style={[type.body, { color: colors.foreground }]}>€{total.toFixed(2)}</Text>
            </View>
            {discountValue > 0 ? (
              <View style={styles.totalRow}>
                <Text style={[type.body, { color: colors.success }]}>{t('checkout.discount')} ({appliedPromo})</Text>
                <Text style={[type.bodyBold, { color: colors.success }]}>−€{discountValue.toFixed(2)}</Text>
              </View>
            ) : null}
            <View style={styles.totalRow}>
              <Text style={[type.body, { color: colors.mutedForeground }]}>{t('checkout.deliveryFee')}</Text>
              <Text style={[type.body, { color: deliveryFeeFinal === 0 ? colors.success : colors.foreground }]}>
                {deliveryFeeFinal === 0 ? t('checkout.free') : `€${deliveryFeeFinal.toFixed(2)}`}
              </Text>
            </View>
            <View style={[styles.totalRow, { marginTop: space.xs }]}>
              <Text style={[type.h3, { color: colors.foreground }]}>{t('checkout.total')}</Text>
              <Text style={[type.h2, { color: colors.foreground }]}>€{grandTotal.toFixed(2)}</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md, backgroundColor: colors.background, borderTopColor: colors.border }]}>
        <PressableScale
          onPress={handlePlaceOrder}
          disabled={loading}
          accessibilityRole="button"
          style={[styles.orderBtn, { backgroundColor: colors.primary, opacity: loading ? 0.7 : 1 }]}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Text style={styles.orderText}>{t('checkout.placeOrderTitle')}</Text>
              <Text style={styles.orderText}>€{grandTotal.toFixed(2)}</Text>
            </>
          )}
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingBottom: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  section: { paddingHorizontal: space.md, paddingVertical: space.lg, gap: space.sm },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  sectionTitle: { marginBottom: 2 },
  divider: { height: 8 },
  etaPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.sm,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  dashed: { borderStyle: 'dashed' },
  optionIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  tagText: { fontSize: 11, fontFamily: font.bold },
  inputBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.md, borderWidth: 1.5 },
  input: { flex: 1, fontSize: 15, fontFamily: font.medium, minHeight: 22, padding: 0, outlineStyle: 'none' } as any,
  promoRow: { flexDirection: 'row', gap: space.xs },
  promoInput: { flex: 1, alignItems: 'center' },
  applyBtn: { paddingHorizontal: space.lg, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  applyText: { fontSize: 15, fontFamily: font.bold },
  feedback: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.sm, paddingVertical: 8, borderRadius: radius.sm },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingVertical: 6 },
  qtyBox: { minWidth: 34, height: 28, paddingHorizontal: 6, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  totals: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.sm, marginTop: space.xs, gap: 6 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.md, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth },
  orderBtn: {
    height: 56,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
  },
  orderText: { color: '#fff', fontSize: 16, fontFamily: font.bold },
});
