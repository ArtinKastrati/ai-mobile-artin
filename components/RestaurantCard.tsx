import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { sizedImage } from '@/lib/image';
import { priceRangeLabel } from '@/lib/format';
import { useColors } from '@/hooks/useColors';
import { Restaurant } from '@/data/mockData';
import { usePreferences } from '@/context/PreferencesContext';
import { useData } from '@/context/DataContext';
import { haptics } from '@/lib/haptics';
import { useOpenStatus } from '@/hooks/useOpenStatus';
import { PressableScale } from '@/components/ui/PressableScale';
import { radius, space, type, font } from '@/constants/theme';

type Props = {
  restaurant: Restaurant;
  onPress: () => void;
  /** Narrow card for horizontal rails. */
  featured?: boolean;
};

/**
 * Restaurant card: a large photo with the delivery time and a favourite
 * button on it, then the name, rating and delivery details underneath.
 */
export function RestaurantCard({ restaurant, onPress, featured }: Props) {
  const colors = useColors();
  const { t } = usePreferences();
  const { favorites, toggleFavorite } = useData();
  const isFavorite = favorites.includes(restaurant.id);
  const free = restaurant.deliveryFee === 0;
  const hasRating = restaurant.reviewCount > 0;
  const openNow = useOpenStatus(restaurant.openingHours);

  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      // No button role here: the favourite button inside would nest a <button> on web.
      accessibilityLabel={openNow.open ? restaurant.name : `${restaurant.name}, ${openNow.label}`}
      style={[styles.card, featured ? styles.rail : styles.full]}
    >
      <View style={[styles.imageWrap, { backgroundColor: colors.surfaceAlt }, featured ? styles.railImage : styles.fullImage]}>
        <Image
          source={{ uri: sizedImage(restaurant.imageUrl, featured ? 280 : 440) }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={250}
        />
        {!openNow.open && <View style={[StyleSheet.absoluteFill, styles.closedShade]} />}

        {free && openNow.open && (
          <View style={[styles.badge, { backgroundColor: colors.success }]}>
            <Ionicons name="bicycle" size={12} color="#fff" />
            <Text style={styles.badgeText}>{t('restaurant.freeDelivery')}</Text>
          </View>
        )}

        <Pressable
          onPress={(e) => {
            e.stopPropagation?.();
            haptics.light();
            toggleFavorite(restaurant.id);
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('home.categories.favorites')}
          style={[styles.heart, { backgroundColor: colors.card }]}
        >
          <Ionicons name={isFavorite ? 'heart' : 'heart-outline'} size={17} color={isFavorite ? colors.primary : colors.foreground} />
        </Pressable>

        {openNow.open ? (
          <View style={[styles.timeChip, { backgroundColor: colors.card }]}>
            <Text style={[styles.timeText, { color: colors.foreground }]}>{restaurant.deliveryTime}</Text>
          </View>
        ) : (
          <View style={[styles.timeChip, styles.closedChip]}>
            <Ionicons name="moon" size={12} color="#fff" />
            <Text style={[styles.timeText, { color: '#fff' }]} numberOfLines={1}>{openNow.label}</Text>
          </View>
        )}
      </View>

      <View style={styles.info}>
        <View style={styles.titleRow}>
          <Text style={[type.h3, styles.name, { color: colors.foreground }]} numberOfLines={1}>
            {restaurant.name}
          </Text>
          <View style={[styles.rating, { backgroundColor: hasRating ? colors.surfaceAlt : colors.primaryLight }]}>
            <Ionicons name="star" size={11} color={hasRating ? colors.accent : colors.primary} />
            <Text style={[styles.ratingText, { color: hasRating ? colors.foreground : colors.primary }]}>
              {hasRating ? restaurant.rating.toFixed(1) : t('restaurant.newRating')}
            </Text>
          </View>
        </View>
        <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={1}>
          {free ? (
            <Text style={{ color: colors.success, fontFamily: font.semibold }}>{t('restaurant.freeDelivery')}</Text>
          ) : (
            t('restaurant.delivery', { fee: '€' + restaurant.deliveryFee.toFixed(2) })
          )}
          {'  ·  '}
          {priceRangeLabel(restaurant.priceRange)}
          {'  ·  '}
          {restaurant.cuisine}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: space.lg },
  rail: { width: 264, marginRight: space.sm, marginBottom: 0 },
  full: { width: '100%' },
  imageWrap: { borderRadius: radius.lg, overflow: 'hidden' },
  fullImage: { aspectRatio: 16 / 9 },
  railImage: { aspectRatio: 16 / 10 },
  badge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  badgeText: { color: '#fff', fontSize: 11, fontFamily: font.bold },
  heart: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeChip: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  timeText: { fontSize: 12, fontFamily: font.bold },
  closedShade: { backgroundColor: 'rgba(0,0,0,0.42)' },
  closedChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(20,14,12,0.82)', maxWidth: '80%' },
  info: { paddingTop: 10, paddingHorizontal: 2, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  name: { flex: 1 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 3, borderRadius: radius.pill },
  ratingText: { fontSize: 12, fontFamily: font.bold },
});
