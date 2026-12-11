import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Platform, Pressable } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming, withSpring, Easing, cancelAnimation } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useLocalSearchParams, router } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { formatDateTime } from '@/lib/format';
import { orderStatusLook, isActiveOrder } from '@/lib/orderStatus';
import { sizedImage } from '@/lib/image';
import { useData } from '@/context/DataContext';
import { haptics } from '@/lib/haptics';
import { formatWhen } from '@/hooks/useOpenStatus';
import { ReviewModal } from '@/components/ReviewModal';
import { useAuth } from '@/context/AuthContext';
import { goBack } from '@/lib/navigation';
import { IconButton } from '@/components/ui/IconButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { font, radius, space, type } from '@/constants/theme';
import { LiveMap } from '@/components/LiveMap';
import { useDriverLocation } from '@/hooks/useDriverLocation';
import { toLatLng } from '@/lib/geo';
import { arrivalMinutes } from '@/lib/delivery';
import { fetchHandoverCode } from '@/lib/drivers';
import { QuickMessages } from '@/components/QuickMessages';
import { useNow } from '@/hooks/useNow';

const STEPS = [
  { titleKey: 'orders.placedTitle', descKey: 'orders.placedDesc', icon: 'receipt-outline' },
  { titleKey: 'orders.statusPreparing', descKey: 'orders.preparingDesc', icon: 'restaurant-outline' },
  { titleKey: 'orders.statusDelivering', descKey: 'orders.deliveringDesc', icon: 'bicycle-outline' },
  { titleKey: 'orders.statusCompleted', descKey: 'orders.deliveredDesc', icon: 'checkmark-done-outline' },
] as const;

export default function OrderTrackingScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, language } = usePreferences();
  const { orders, restaurants } = useData();
  const { isGuestMode } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [reviewVisible, setReviewVisible] = useState(false);

  // Guests cannot track orders
  useEffect(() => {
    if (isGuestMode) router.replace('/auth');
  }, [isGuestMode]);

  const order = orders.find((o) => o.id === id);
  const restaurant = order ? restaurants.find((r) => r.id === order.restaurantId) : null;
  const look = order ? orderStatusLook(order.status, colors) : null;
  const active = order ? isActiveOrder(order) : false;
  const hasDriver = !!order?.driverId && active;
  const driverFix = useDriverLocation(hasDriver ? order?.id : null);
  const restaurantPin = restaurant ? toLatLng(restaurant.lat, restaurant.lng) : null;
  const homePin = order ? toLatLng(order.addressLat, order.addressLng) : null;
  // best arrival guess from the kitchen's time, the driver's position and the route
  const now = useNow();
  const liveEta = order && active ? arrivalMinutes(order, { driver: driverFix, restaurant: restaurantPin, home: homePin }, now.getTime()) : null;

  // the 4-digit code the customer gives the driver
  const [handoverCode, setHandoverCode] = useState<string | null>(null);
  useEffect(() => {
    if (!hasDriver || !order?.id) return;
    let alive = true;
    fetchHandoverCode(order.id).then((c) => alive && setHandoverCode(c));
    return () => {
      alive = false;
    };
  }, [hasDriver, order?.id]);

  // Pulsing ring behind the status icon while the order is active
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (active) {
      pulse.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1, false);
    } else {
      cancelAnimation(pulse);
      pulse.value = 0;
    }
  }, [active, pulse]);
  const pulseStyle = useAnimatedStyle(() => ({
    opacity: active ? 0.45 * (1 - pulse.value) : 0,
    transform: [{ scale: 1 + pulse.value * 0.6 }],
  }));

  // Rider position on the route strip, by status
  const riderPos = useSharedValue(0);
  useEffect(() => {
    const step = look?.step ?? 0;
    riderPos.value = withSpring(step <= 1 ? 0.15 : step === 2 ? 0.5 : 0.85, { damping: 18 });
  }, [look?.step, riderPos]);
  const riderStyle = useAnimatedStyle(() => ({ left: `${8 + riderPos.value * 76}%` as any }));

  const topPadding = Platform.OS === 'web' ? 12 : insets.top;

  if (!order || !look) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: colors.background }]}>
        <Ionicons name="receipt-outline" size={40} color={colors.muted} />
        <Text style={[type.body, { color: colors.mutedForeground, marginTop: space.sm }]}>{t('orders.notFound')}</Text>
      </View>
    );
  }

  const cancelled = order.status === 'cancelled';
  const fee = order.promoCodeUsed === 'FREE' ? 0 : restaurant?.deliveryFee ?? 0;
  const subtotal = order.total - fee + (order.discountApplied || 0);
  const statusDesc = cancelled ? t('orders.cancelledDesc') : t(STEPS[Math.max(0, look.step)].descKey);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPadding + 8, borderBottomColor: colors.border }]}>
        <IconButton icon="arrow-back" size={38} onPress={() => { haptics.light(); goBack('/orders'); }} accessibilityLabel={t('common.back')} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={[type.h3, { color: colors.foreground }]}>{t('orders.details')}</Text>
          <Text style={[type.caption, { color: colors.mutedForeground }]}>{formatDateTime(order.createdAt, order.date, t, language)}</Text>
        </View>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
        {/* Status hero */}
        <View style={styles.hero}>
          {/* with a driver on the way the live map leads, so the big icon steps aside */}
          {!hasDriver ? (
            <View style={styles.iconStack}>
              <Animated.View style={[styles.pulse, { backgroundColor: look.color }, pulseStyle]} />
              <View style={[styles.statusIcon, { backgroundColor: look.bg }]}>
                <Ionicons name={look.icon} size={34} color={look.color} />
              </View>
            </View>
          ) : null}
          <Text style={[hasDriver ? type.h1 : type.display, { color: colors.foreground, textAlign: 'center' }]}>{t(look.labelKey)}</Text>
          <Text style={[type.body, { color: colors.mutedForeground, textAlign: 'center' }]}>{statusDesc}</Text>
          {active && restaurant ? (
            <View style={[styles.eta, { backgroundColor: colors.surfaceAlt }]}>
              <Ionicons name={order.scheduledFor ? 'calendar-outline' : 'time-outline'} size={15} color={colors.foreground} />
              <Text style={[type.smallBold, { color: colors.foreground }]}>
                {liveEta !== null
                  ? t('driver.customerEta', { min: liveEta })
                  : order.scheduledFor
                  ? t('hours.scheduledFor', { when: formatWhen(order.scheduledFor, t) })
                  : t('orders.eta', { time: restaurant.deliveryTime })}
              </Text>
            </View>
          ) : null}

          {!cancelled && (
            <View style={styles.progress}>
              {STEPS.map((_, i) => (
                <View key={i} style={[styles.progressSeg, { backgroundColor: i <= look.step ? look.color : colors.surfaceAlt }]} />
              ))}
            </View>
          )}
        </View>

        {/* Live delivery: the real driver on a map */}
        {hasDriver && order ? (
          <View style={[styles.card, { gap: space.sm, paddingHorizontal: 0, paddingVertical: 0, backgroundColor: 'transparent' }]}>
            <LiveMap restaurant={restaurantPin} home={homePin} driver={driverFix} height={230} />
            <View style={[styles.driverCard, { backgroundColor: colors.surfaceAlt }]}>
              <View style={[styles.driverAvatar, { backgroundColor: colors.primary }]}>
                <Text style={styles.driverInitial}>{(order.driverName ?? '?').charAt(0).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[type.bodyBold, { color: colors.foreground }]}>
                  {order.status === 'on_the_way'
                    ? t('driver.customerOnTheWay', { name: order.driverName ?? '' })
                    : t('driver.customerToRestaurant', { name: order.driverName ?? '' })}
                </Text>
                <Text style={[type.small, { color: colors.mutedForeground }]}>
                  {(() => {
                    if (!driverFix) return t('driver.customerWaitingGps');
                    return liveEta !== null ? t('driver.customerEta', { min: liveEta }) : t('driver.customerLive');
                  })()}
                </Text>
              </View>
              <View style={[styles.liveBadge, { backgroundColor: driverFix ? colors.successLight : colors.background }]}>
                <View style={[styles.liveDot, { backgroundColor: driverFix ? colors.success : colors.muted }]} />
                <Text style={[styles.liveText, { color: driverFix ? colors.success : colors.muted }]}>{t('driver.live')}</Text>
              </View>
            </View>

            {handoverCode ? (
              <View style={[styles.codeCard, { borderColor: colors.primary, backgroundColor: colors.primaryLight }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.codeKicker, { color: colors.primary }]}>{t('handover.customerTitle')}</Text>
                  <Text style={[type.small, { color: colors.foreground }]}>{t('handover.customerBody')}</Text>
                </View>
                <Text style={[styles.codeDigits, { color: colors.foreground }]} accessibilityLabel={handoverCode.split('').join(' ')}>
                  {handoverCode}
                </Text>
              </View>
            ) : null}

            <QuickMessages orderId={order.id} me="customer" otherName={order.driverName} />
          </View>
        ) : null}

        {/* Route strip (before a driver takes the order) */}
        {active && !hasDriver && (
          <View style={[styles.card, { backgroundColor: colors.surfaceAlt }]}>
            <View style={styles.route}>
              <View style={[styles.routeLine, { borderColor: colors.border }]} />
              <View style={[styles.node, { left: '4%', backgroundColor: colors.card }]}>
                <Ionicons name="restaurant" size={16} color={colors.primary} />
              </View>
              <Animated.View style={[styles.rider, { backgroundColor: colors.primary }, riderStyle]}>
                <Ionicons name="bicycle" size={16} color="#fff" />
              </Animated.View>
              <View style={[styles.node, { right: '4%', backgroundColor: colors.card }]}>
                <Ionicons name="home" size={16} color={colors.primary} />
              </View>
            </View>
            <View style={styles.routeLabels}>
              <Text style={[type.caption, { color: colors.mutedForeground }]} numberOfLines={1}>{restaurant?.name}</Text>
              <Text style={[type.caption, { color: colors.mutedForeground }]} numberOfLines={1}>{order.addressLabel}</Text>
            </View>
            <Text style={[type.caption, { color: colors.muted, marginTop: space.xs }]}>
              {active && !order.scheduledFor ? t('driver.customerLooking') : t('orders.trackingNote')}
            </Text>
          </View>
        )}

        {/* Timeline */}
        {!cancelled && (
          <View style={styles.timeline}>
            {STEPS.map((step, i) => {
              const done = i <= look.step;
              const last = i === STEPS.length - 1;
              return (
                <View key={step.titleKey} style={styles.tlRow}>
                  <View style={styles.tlRail}>
                    <View style={[styles.tlDot, { backgroundColor: done ? look.color : colors.background, borderColor: done ? look.color : colors.border }]}>
                      {done && <Ionicons name="checkmark" size={12} color="#fff" />}
                    </View>
                    {!last && <View style={[styles.tlLine, { backgroundColor: i < look.step ? look.color : colors.border }]} />}
                  </View>
                  <View style={{ flex: 1, paddingBottom: last ? 0 : space.md }}>
                    <Text style={[type.bodyBold, { color: done ? colors.foreground : colors.muted }]}>{t(step.titleKey)}</Text>
                    <Text style={[type.small, { color: colors.mutedForeground }]}>{t(step.descKey)}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* Review prompt */}
        {order.status === 'delivered' && !order.reviewed && restaurant ? (
          <View style={[styles.card, styles.reviewCard, { backgroundColor: colors.primaryLight }]}>
            <View style={{ flex: 1 }}>
              <Text style={[type.h3, { color: colors.foreground }]}>{t('orders.howWasIt')}</Text>
              <Text style={[type.small, { color: colors.mutedForeground, marginTop: 2 }]}>{t('orders.shareReview', { name: restaurant.name })}</Text>
            </View>
            <PressableScale
              onPress={() => {
                haptics.medium();
                setReviewVisible(true);
              }}
              style={[styles.reviewBtn, { backgroundColor: colors.primary }]}
              accessibilityRole="button"
            >
              <Ionicons name="star" size={14} color="#fff" />
              <Text style={styles.reviewBtnText}>{t('orders.writeReview')}</Text>
            </PressableScale>
          </View>
        ) : null}

        {/* Restaurant */}
        {restaurant && (
          <Pressable
            onPress={() => {
              haptics.light();
              router.push(`/restaurant/${restaurant.id}`);
            }}
            style={[styles.card, styles.restRow, { borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth }]}
            accessibilityRole="button"
          >
            <Image source={{ uri: sizedImage(restaurant.imageUrl, 48) }} style={styles.restImage} contentFit="cover" />
            <View style={{ flex: 1 }}>
              <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={1}>{restaurant.name}</Text>
              <Text style={[type.small, { color: colors.mutedForeground }]}>{t('orders.viewRestaurant')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        )}

        {/* Receipt */}
        <View style={[styles.card, { borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth }]}>
          <Text style={[type.h3, { color: colors.foreground, marginBottom: space.xs }]}>{t('checkout.orderSummary')}</Text>
          {order.items.map((item, idx) => (
            <Text key={idx} style={[type.body, { color: colors.foreground, paddingVertical: 3 }]}>{item}</Text>
          ))}

          <View style={[styles.block, { borderColor: colors.border }]}>
            <Ionicons name="location-outline" size={18} color={colors.primary} style={{ marginTop: 2 }} />
            <View style={{ flex: 1 }}>
              <Text style={[type.smallBold, { color: colors.foreground }]}>{order.addressLabel || t('orders.deliveryAddress')}</Text>
              <Text style={[type.small, { color: colors.mutedForeground }]}>{order.addressDetails || '—'}</Text>
            </View>
          </View>
          {order.paymentMethod ? (
            <View style={[styles.block, { borderColor: colors.border, borderTopWidth: 0, paddingTop: 0 }]}>
              <Ionicons name="cash-outline" size={18} color={colors.primary} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={[type.smallBold, { color: colors.foreground }]}>{t('orders.paidWith')}</Text>
                <Text style={[type.small, { color: colors.mutedForeground }]}>{order.paymentMethod}</Text>
              </View>
            </View>
          ) : null}

          <View style={styles.totalRow}>
            <Text style={[type.body, { color: colors.mutedForeground }]}>{t('checkout.subtotal')}</Text>
            <Text style={[type.body, { color: colors.foreground }]}>€{subtotal.toFixed(2)}</Text>
          </View>
          {order.discountApplied ? (
            <View style={styles.totalRow}>
              <Text style={[type.body, { color: colors.success }]}>{t('checkout.discount')} ({order.promoCodeUsed})</Text>
              <Text style={[type.bodyBold, { color: colors.success }]}>−€{order.discountApplied.toFixed(2)}</Text>
            </View>
          ) : null}
          <View style={styles.totalRow}>
            <Text style={[type.body, { color: colors.mutedForeground }]}>{t('checkout.deliveryFee')}</Text>
            <Text style={[type.body, { color: fee === 0 ? colors.success : colors.foreground }]}>{fee === 0 ? t('checkout.free') : `€${fee.toFixed(2)}`}</Text>
          </View>
          <View style={[styles.totalRow, { marginTop: space.xs }]}>
            <Text style={[type.h3, { color: colors.foreground }]}>{t('checkout.total')}</Text>
            <Text style={[type.h2, { color: colors.foreground }]}>€{order.total.toFixed(2)}</Text>
          </View>
          <Text style={[type.caption, { color: colors.muted, marginTop: space.sm }]}>{t('orders.order')} #{order.id}</Text>
        </View>
      </ScrollView>

      {restaurant && (
        <ReviewModal
          visible={reviewVisible}
          onClose={() => setReviewVisible(false)}
          orderId={order.id}
          restaurantId={restaurant.id}
          restaurantName={restaurant.name}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingBottom: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  hero: { alignItems: 'center', paddingHorizontal: space.lg, paddingTop: space.xl, paddingBottom: space.lg, gap: space.xs },
  iconStack: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  pulse: { position: 'absolute', width: 84, height: 84, borderRadius: 42 },
  statusIcon: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  driverCard: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.lg },
  codeCard: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: 'dashed' },
  codeKicker: { fontSize: 11, fontFamily: font.bold, letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 2 },
  codeDigits: { fontSize: 32, fontFamily: font.extrabold, letterSpacing: 6 },
  driverAvatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  driverInitial: { color: '#fff', fontSize: 18, fontFamily: font.bold },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, height: 26, borderRadius: radius.pill },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  liveText: { fontSize: 11, fontFamily: font.bold, textTransform: 'uppercase', letterSpacing: 0.4 },
  eta: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, marginTop: space.xs },
  progress: { flexDirection: 'row', gap: 5, alignSelf: 'stretch', marginTop: space.md },
  progressSeg: { flex: 1, height: 6, borderRadius: 3 },
  card: { marginHorizontal: space.md, marginBottom: space.sm, padding: space.md, borderRadius: radius.xl },
  route: { height: 44, justifyContent: 'center' },
  routeLine: { position: 'absolute', left: '8%', right: '8%', borderTopWidth: 2, borderStyle: 'dashed' },
  node: { position: 'absolute', width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  rider: { position: 'absolute', width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginLeft: -18 },
  routeLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6, gap: space.sm },
  timeline: { paddingHorizontal: space.lg, paddingVertical: space.md },
  tlRow: { flexDirection: 'row', gap: space.sm },
  tlRail: { alignItems: 'center', width: 22 },
  tlDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tlLine: { flex: 1, width: 2, marginVertical: 2 },
  reviewCard: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  reviewBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 40, borderRadius: radius.pill },
  reviewBtnText: { color: '#fff', fontSize: 14, fontFamily: font.bold },
  restRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm },
  restImage: { width: 48, height: 48, borderRadius: 12 },
  block: { flexDirection: 'row', gap: space.sm, paddingVertical: space.sm, marginVertical: space.xs, borderTopWidth: StyleSheet.hairlineWidth },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 2 },
});
