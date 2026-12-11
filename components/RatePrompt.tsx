import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { useData } from '@/context/DataContext';
import { sizedImage } from '@/lib/image';
import { haptics } from '@/lib/haptics';
import { ReviewModal } from '@/components/ReviewModal';
import { radius, space, type, shadow } from '@/constants/theme';

const DISMISSED_KEY = 'rate_prompt_dismissed';
const RECENT_MS = 3 * 24 * 60 * 60_000;

/**
 * "How was Smoke & Fire?" — after a delivery, asks for stars right on the
 * home page. Tapping a star opens the review sheet with it filled in.
 */
export function RatePrompt() {
  const colors = useColors();
  const { t } = usePreferences();
  const { orders, restaurants } = useData();
  const [dismissed, setDismissed] = useState<string[] | null>(null);
  const [stars, setStars] = useState(0);
  const [reviewing, setReviewing] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(DISMISSED_KEY)
      .then((v) => setDismissed(v ? JSON.parse(v) : []))
      .catch(() => setDismissed([]));
  }, []);

  const order = dismissed
    ? orders.find(
        (o) =>
          o.status === 'delivered' &&
          !o.reviewed &&
          !dismissed.includes(o.id) &&
          (!o.createdAt || Date.now() - new Date(o.createdAt).getTime() < RECENT_MS)
      )
    : undefined;
  const restaurant = order ? restaurants.find((r) => r.id === order.restaurantId) : undefined;

  // a new order to ask about starts with empty stars
  useEffect(() => setStars(0), [order?.id]);

  if (!order || !restaurant) return null;

  const dismiss = () => {
    haptics.light();
    const next = [...(dismissed ?? []), order.id].slice(-30);
    setDismissed(next);
    AsyncStorage.setItem(DISMISSED_KEY, JSON.stringify(next)).catch(() => {});
  };

  const pick = (n: number) => {
    haptics.selection();
    setStars(n);
    setTimeout(() => setReviewing(true), 180);
  };

  return (
    <Animated.View entering={FadeInDown.springify().damping(16)} exiting={FadeOutUp} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, shadow(colors.shadow, 2)]}>
      <View style={styles.top}>
        <View style={[styles.thumb, { backgroundColor: colors.surfaceAlt }]}>
          <Image source={{ uri: sizedImage(restaurant.imageUrl, 48) }} style={StyleSheet.absoluteFill} contentFit="cover" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={1}>
            {t('rate.title', { name: restaurant.name })}
          </Text>
          <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={1}>{t('rate.subtitle')}</Text>
        </View>
        <Pressable onPress={dismiss} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('rate.notNow')}>
          <Ionicons name="close" size={20} color={colors.mutedForeground} />
        </Pressable>
      </View>
      <View style={styles.stars} accessibilityRole="radiogroup">
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            onPress={() => pick(n)}
            hitSlop={4}
            accessibilityRole="radio"
            accessibilityState={{ checked: stars === n }}
            accessibilityLabel={t('rate.stars', { count: n })}
          >
            <Ionicons name={n <= stars ? 'star' : 'star-outline'} size={32} color={n <= stars ? colors.accent : colors.muted} />
          </Pressable>
        ))}
      </View>

      <ReviewModal
        visible={reviewing}
        onClose={() => setReviewing(false)}
        orderId={order.id}
        restaurantId={restaurant.id}
        restaurantName={restaurant.name}
        initialRating={stars || 5}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: space.md, marginTop: space.lg, padding: space.md, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, gap: space.sm },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  thumb: { width: 44, height: 44, borderRadius: 12, overflow: 'hidden' },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
});
