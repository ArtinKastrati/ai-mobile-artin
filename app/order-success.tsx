import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Platform, ScrollView } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { formatWhen } from '@/hooks/useOpenStatus';
import { formatKosovoTime } from '@/lib/hours';
import { PushPrompt } from '@/components/PushPrompt';
import { useData } from '@/context/DataContext';
import { haptics } from '@/lib/haptics';
import { sizedImage } from '@/lib/image';
import { maxDeliveryMinutes } from '@/lib/search';
import { Confetti } from '@/components/ui/Confetti';
import { PressableScale } from '@/components/ui/PressableScale';
import { font, radius, space, type } from '@/constants/theme';

const pad = (n: number) => String(n).padStart(2, '0');

/** Full-screen "order confirmed" moment: confetti, a ticket and a live countdown. */
export default function OrderSuccessScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, language } = usePreferences();
  const { orders, restaurants } = useData();
  const { id } = useLocalSearchParams<{ id: string }>();

  const order = orders.find((o) => o.id === id);
  const restaurant = order ? restaurants.find((r) => r.id === order.restaurantId) : undefined;

  // Arrival window from the restaurant's delivery time ("15-25 min")
  const nums = (restaurant?.deliveryTime ?? '20-30').match(/\d+/g)?.map(Number) ?? [20, 30];
  const minMin = nums[0];
  const maxMin = maxDeliveryMinutes(restaurant?.deliveryTime) || nums[nums.length - 1];
  const placedAt = order?.createdAt ? new Date(order.createdAt).getTime() : Date.now();
  const arriveAt = new Date(placedAt + maxMin * 60_000);

  // Live countdown to the latest arrival time
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, arriveAt.getTime() - now);
  const countdown = `${pad(Math.floor(left / 60_000))}:${pad(Math.floor((left % 60_000) / 1000))}`;

  // Entrance animations
  const check = useSharedValue(0);
  const ring = useSharedValue(0);
  const ticket = useSharedValue(0);
  useEffect(() => {
    haptics.notificationSuccess();
    check.value = withSpring(1, { damping: 9, stiffness: 140 });
    ring.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1, false);
    ticket.value = withDelay(350, withSpring(1, { damping: 16, stiffness: 120 }));
  }, [check, ring, ticket]);

  const checkStyle = useAnimatedStyle(() => ({ transform: [{ scale: check.value }, { rotate: `${(1 - check.value) * -45}deg` }] }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: 0.5 * (1 - ring.value), transform: [{ scale: 1 + ring.value * 0.9 }] }));
  const ticketStyle = useAnimatedStyle(() => ({ opacity: ticket.value, transform: [{ translateY: (1 - ticket.value) * 80 }] }));

  const time = arriveAt.toLocaleTimeString(language === 'sq' ? 'sq-AL' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  const shortId = (order?.id ?? '').slice(-6).toUpperCase();
  const lines = order?.items ?? [];

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#F4511E', '#FF7A2F', '#FFA24C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Confetti count={70} />

      <ScrollView contentContainerStyle={[styles.content, { paddingTop: (Platform.OS === 'web' ? 32 : insets.top + 24), paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        {/* Animated check */}
        <View style={styles.checkWrap}>
          <Animated.View style={[styles.ring, ringStyle]} />
          <Animated.View style={[styles.check, checkStyle]}>
            <Ionicons name="checkmark" size={54} color="#F4511E" />
          </Animated.View>
        </View>

        <Text style={styles.title}>{t('celebrate.title')}</Text>
        <Text style={styles.subtitle}>{t('celebrate.subtitle', { name: restaurant?.name ?? 'FoodRush' })}</Text>

        {/* Ticket */}
        <Animated.View style={[styles.ticket, { backgroundColor: colors.card }, ticketStyle]}>
          <View style={styles.ticketTop}>
            <View style={[styles.restImg, { backgroundColor: colors.surfaceAlt }]}>
              {restaurant && <Image source={{ uri: sizedImage(restaurant.imageUrl, 52) }} style={StyleSheet.absoluteFill} contentFit="cover" />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[type.h3, { color: colors.foreground }]} numberOfLines={1}>{restaurant?.name ?? t('celebrate.ticket')}</Text>
              {shortId ? <Text style={[type.caption, { color: colors.mutedForeground }]}>{t('celebrate.orderNo', { id: shortId })}</Text> : null}
            </View>
          </View>

          <View style={styles.arrival}>
            <Text style={[type.label, { color: colors.mutedForeground }]}>{t('celebrate.arriving')}</Text>
            {order?.scheduledFor ? (
              <>
                <Text style={[styles.time, { color: colors.foreground }]}>{formatKosovoTime(new Date(order.scheduledFor))}</Text>
                <View style={[styles.countdown, { backgroundColor: colors.primaryLight }]}>
                  <Ionicons name="calendar-outline" size={15} color={colors.primary} />
                  <Text style={[type.smallBold, { color: colors.primary }]}>
                    {t('hours.scheduledFor', { when: formatWhen(order.scheduledFor, t) })}
                  </Text>
                </View>
              </>
            ) : (
              <>
                <Text style={[styles.time, { color: colors.foreground }]}>{time}</Text>
                <View style={[styles.countdown, { backgroundColor: colors.primaryLight }]}>
                  <Ionicons name="timer-outline" size={15} color={colors.primary} />
                  <Text style={[styles.countdownText, { color: colors.primary }]}>{countdown}</Text>
                  <Text style={[type.caption, { color: colors.primary }]}>· {t('celebrate.inMinutes', { min: String(minMin), max: String(maxMin) })}</Text>
                </View>
              </>
            )}
          </View>

          {/* Perforated tear line */}
          <View style={styles.tear}>
            <View style={[styles.notch, styles.notchLeft]} />
            <View style={[styles.dashes, { borderColor: colors.border }]} />
            <View style={[styles.notch, styles.notchRight]} />
          </View>

          <View style={{ gap: 4 }}>
            {lines.slice(0, 4).map((l, i) => (
              <Text key={i} style={[type.body, { color: colors.foreground }]} numberOfLines={1}>{l}</Text>
            ))}
            {lines.length > 4 ? <Text style={[type.small, { color: colors.mutedForeground }]}>+{lines.length - 4}</Text> : null}
          </View>
          {order ? (
            <View style={styles.totalRow}>
              <Text style={[type.bodyBold, { color: colors.mutedForeground }]}>{t('checkout.total')}</Text>
              <Text style={[type.h2, { color: colors.foreground }]}>€{order.total.toFixed(2)}</Text>
            </View>
          ) : null}
        </Animated.View>

        <View style={styles.pushWrap}>
          <PushPrompt />
        </View>
        <PressableScale
          onPress={() => {
            haptics.medium();
            if (order) router.replace({ pathname: '/orders/[id]', params: { id: order.id } });
            else router.replace('/(tabs)/orders');
          }}
          style={styles.trackBtn}
          accessibilityRole="button"
        >
          <Ionicons name="navigate" size={18} color="#F4511E" />
          <Text style={styles.trackText}>{t('celebrate.track')}</Text>
        </PressableScale>
        <PressableScale
          onPress={() => {
            haptics.light();
            router.replace('/(tabs)');
          }}
          style={styles.homeBtn}
          accessibilityRole="button"
        >
          <Text style={styles.homeText}>{t('celebrate.home')}</Text>
        </PressableScale>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  pushWrap: { alignSelf: 'stretch', marginBottom: space.sm },
  content: { alignItems: 'center', paddingHorizontal: space.lg },
  checkWrap: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center', marginBottom: space.md },
  ring: { position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: '#fff' },
  check: { width: 104, height: 104, borderRadius: 52, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 10px 30px rgba(120,30,0,0.35)' } as any,
  title: { color: '#fff', fontSize: 32, lineHeight: 38, fontFamily: font.extrabold, letterSpacing: -0.8, textAlign: 'center' },
  subtitle: { color: 'rgba(255,255,255,0.92)', fontSize: 15, lineHeight: 21, fontFamily: font.medium, textAlign: 'center', marginTop: 6, maxWidth: 320 },
  ticket: { alignSelf: 'stretch', borderRadius: radius.xl, padding: space.lg, marginTop: space.xl, gap: space.md, boxShadow: '0px 18px 40px rgba(120,30,0,0.30)' } as any,
  ticketTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  restImg: { width: 52, height: 52, borderRadius: 14, overflow: 'hidden' },
  arrival: { alignItems: 'center', gap: 2 },
  time: { fontSize: 44, lineHeight: 50, fontFamily: font.extrabold, letterSpacing: -1.5 },
  countdown: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, marginTop: 4 },
  countdownText: { fontSize: 14, fontFamily: font.extrabold, fontVariant: ['tabular-nums'] },
  tear: { flexDirection: 'row', alignItems: 'center', marginHorizontal: -space.lg },
  notch: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FF8A3D' },
  notchLeft: { marginLeft: -11 },
  notchRight: { marginRight: -11 },
  dashes: { flex: 1, borderTopWidth: 2, borderStyle: 'dashed', marginHorizontal: 6 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  trackBtn: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 56, borderRadius: radius.pill, backgroundColor: '#fff', marginTop: space.xl },
  trackText: { color: '#F4511E', fontSize: 16, fontFamily: font.bold },
  homeBtn: { alignSelf: 'stretch', height: 50, alignItems: 'center', justifyContent: 'center', marginTop: space.xs },
  homeText: { color: '#fff', fontSize: 15, fontFamily: font.bold },
});
