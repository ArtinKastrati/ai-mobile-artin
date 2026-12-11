import React, { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Platform, Pressable, ScrollView } from 'react-native';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, interpolate, Extrapolation, runOnJS } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, router } from 'expo-router';
import { createGroupOrder } from '@/lib/groupOrders';
import { sizedImage } from '@/lib/image';
import { useColors } from '@/hooks/useColors';
import { FoodItemCard } from '@/components/FoodItemCard';
import { CartButton } from '@/components/CartButton';
import { CartSheet } from '@/components/CartSheet';
import { IconButton } from '@/components/ui/IconButton';
import { usePreferences } from '@/context/PreferencesContext';
import { formatDateTime, priceRangeLabel } from '@/lib/format';
import { useData } from '@/context/DataContext';
import { haptics } from '@/lib/haptics';
import { useAuth } from '@/context/AuthContext';
import { Alert } from '@/lib/alert';
import { goBack } from '@/lib/navigation';
import { useOpenStatus } from '@/hooks/useOpenStatus';
import { kosovoTime } from '@/lib/hours';
import { font, radius, space, type } from '@/constants/theme';

const HERO_HEIGHT = 260;
const REVIEWS_KEY = '__reviews';

export default function RestaurantScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, language } = usePreferences();
  const { restaurants, menuItems, favorites, toggleFavorite, reviews, deleteReview } = useData();
  const { session, role, profile } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [cartVisible, setCartVisible] = useState(false);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [stickyVisible, setStickyVisible] = useState(false);
  const [hoursOpen, setHoursOpen] = useState(false);
  const chipsYJs = useRef(9999);

  const scrollRef = useRef<Animated.ScrollView>(null);
  const chipsRef = useRef<ScrollView>(null);
  const stickyChipsRef = useRef<ScrollView>(null);
  const sectionY = useRef<Record<string, number>>({});
  const menuTop = useRef(0);
  const chipsY = useSharedValue(9999);
  const scrollY = useSharedValue(0);

  const restaurant = restaurants.find((r) => r.id === id);
  const openNow = useOpenStatus(restaurant?.openingHours);
  const items = useMemo(() => menuItems.filter((m) => m.restaurantId === id), [menuItems, id]);
  const restaurantReviews = reviews.filter((r) => r.restaurantId === id);
  const canDeleteReviews = !!session && role === 'admin';
  const isFavorite = restaurant ? favorites.includes(restaurant.id) : false;

  const sections = useMemo(() => {
    const cats = [...new Set(items.map((i) => i.category))];
    return cats.map((cat) => {
      const translated = t('home.categories.' + cat.toLowerCase());
      return { key: cat, title: translated.startsWith('home.categories.') ? cat : translated, data: items.filter((i) => i.category === cat) };
    });
  }, [items, t]);
  const popular = items.filter((i) => i.popular);

  const topInset = Platform.OS === 'web' ? 12 : insets.top;
  const barHeight = topInset + 52;
  const chipsHeight = 52;

  // Scroll-spy: highlight the section currently under the sticky header.
  const updateActive = (y: number) => {
    const probe = y + barHeight + chipsHeight + 8;
    let current: string | null = null;
    for (const s of [...sections.map((x) => x.key), REVIEWS_KEY]) {
      const top = sectionY.current[s];
      if (top !== undefined && menuTop.current + top <= probe) current = s;
    }
    if (current !== activeSection) setActiveSection(current);
    const sticky = y + barHeight >= chipsYJs.current;
    if (sticky !== stickyVisible) setStickyVisible(sticky);
  };

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
    runOnJS(updateActive)(e.contentOffset.y);
  });

  // Compact header fades in once the restaurant name scrolls away.
  const barStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [HERO_HEIGHT - barHeight - 40, HERO_HEIGHT - barHeight + 10], [0, 1], Extrapolation.CLAMP),
  }));
  const stickyChipsStyle = useAnimatedStyle(() => {
    const show = scrollY.value + barHeight >= chipsY.value;
    return { opacity: show ? 1 : 0, transform: [{ translateY: show ? 0 : -8 }] };
  });
  const heroStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(scrollY.value, [-200, 0, HERO_HEIGHT], [-100, 0, HERO_HEIGHT * 0.35], Extrapolation.CLAMP) },
      { scale: interpolate(scrollY.value, [-200, 0], [1.6, 1], Extrapolation.CLAMP) },
    ],
  }));

  const jumpTo = (key: string) => {
    haptics.selection();
    const top = sectionY.current[key];
    if (top === undefined) return;
    scrollRef.current?.scrollTo({ y: menuTop.current + top - barHeight - chipsHeight + 1, animated: true });
  };

  // Start a group order and open its live basket
  const [startingGroup, setStartingGroup] = useState(false);
  const startGroup = async () => {
    if (!restaurant) return;
    if (!session) {
      Alert.alert(t('common.signInRequired'), t('group.signIn'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('auth.signIn'), onPress: () => router.push('/auth') },
      ]);
      return;
    }
    haptics.medium();
    setStartingGroup(true);
    const name = profile?.full_name || session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'Host';
    const { data: code, error } = await createGroupOrder(restaurant.id, name);
    setStartingGroup(false);
    if (error || !code) {
      Alert.alert(t('common.error'), error ?? '');
      return;
    }
    router.push({ pathname: '/group/[code]', params: { code } });
  };

  const confirmDeleteReview = (review: { id: string; userName: string }) => {
    haptics.medium();
    Alert.alert(t('common.deleteReviewTitle'), t('common.deleteReviewMessage', { name: review.userName }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => { deleteReview(review.id); } },
    ]);
  };

  if (!restaurant) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: colors.background }]}>
        <Ionicons name="restaurant-outline" size={40} color={colors.muted} />
        <Text style={[type.body, { color: colors.mutedForeground, marginTop: space.sm }]}>{t('restaurant.notFound')}</Text>
      </View>
    );
  }

  const hasRating = restaurant.reviewCount > 0;
  const free = restaurant.deliveryFee === 0;
  const chipKeys = [...sections.map((s) => ({ key: s.key, label: s.title })), { key: REVIEWS_KEY, label: `${t('restaurant.reviews')} (${restaurantReviews.length})` }];

  const renderChips = (ref: React.RefObject<ScrollView | null>) => (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chips}
    >
      {chipKeys.map((c) => {
        const active = activeSection === c.key;
        return (
          <Pressable
            key={c.key}
            onPress={() => jumpTo(c.key)}
            style={[styles.chip, { backgroundColor: active ? colors.foreground : colors.surfaceAlt }]}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <Text style={[type.smallBold, { color: active ? colors.background : colors.foreground }]}>{c.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Animated.ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 }}
      >
        {/* Hero photo with parallax */}
        <View style={{ height: HERO_HEIGHT, overflow: 'hidden', backgroundColor: colors.surfaceAlt }}>
          <Animated.View style={[StyleSheet.absoluteFill, heroStyle]}>
            <Image source={{ uri: sizedImage(restaurant.imageUrl, 480) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
          </Animated.View>
          <LinearGradient colors={['rgba(0,0,0,0.35)', 'transparent']} style={[StyleSheet.absoluteFill, { height: 110 }]} />
        </View>

        {/* Info sheet overlapping the photo */}
        <View style={[styles.info, { backgroundColor: colors.background }]}>
          <Text style={[type.display, { color: colors.foreground }]}>{restaurant.name}</Text>
          <Text style={[type.body, { color: colors.mutedForeground, marginTop: 4 }]}>
            {restaurant.cuisine}  ·  {priceRangeLabel(restaurant.priceRange)}
          </Text>

          <View style={[styles.stats, { backgroundColor: colors.surfaceAlt }]}>
            <Pressable style={styles.stat} onPress={() => jumpTo(REVIEWS_KEY)} accessibilityRole="button">
              <View style={styles.statValueRow}>
                <Ionicons name="star" size={15} color={colors.accent} />
                <Text style={[type.bodyBold, { color: colors.foreground }]}>
                  {hasRating ? restaurant.rating.toFixed(1) : t('restaurant.newRating')}
                </Text>
              </View>
              <Text style={[type.caption, { color: colors.mutedForeground }]} numberOfLines={1}>
                {hasRating
                  ? restaurant.reviewCount === 1
                    ? t('restaurant.reviewsCountOne')
                    : t('restaurant.reviewsCount', { count: String(restaurant.reviewCount) })
                  : t('restaurant.ratingLabel')}
              </Text>
            </Pressable>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.stat}>
              <View style={styles.statValueRow}>
                <Ionicons name="time-outline" size={15} color={colors.foreground} />
                <Text style={[type.bodyBold, { color: colors.foreground }]}>{restaurant.deliveryTime}</Text>
              </View>
              <Text style={[type.caption, { color: colors.mutedForeground }]} numberOfLines={1}>{t('restaurant.timeLabel')}</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.stat}>
              <View style={styles.statValueRow}>
                <Ionicons name="bicycle-outline" size={15} color={free ? colors.success : colors.foreground} />
                <Text style={[type.bodyBold, { color: free ? colors.success : colors.foreground }]}>
                  {free ? '€0' : '€' + restaurant.deliveryFee.toFixed(2)}
                </Text>
              </View>
              <Text style={[type.caption, { color: colors.mutedForeground }]} numberOfLines={1}>{t('restaurant.deliveryLabel')}</Text>
            </View>
          </View>

          {restaurant.openingHours ? (
            <Pressable
              onPress={() => setHoursOpen((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: hoursOpen }}
              style={[
                styles.hoursRow,
                !openNow.open && { backgroundColor: colors.primaryLight, paddingHorizontal: space.sm, paddingVertical: 10, borderRadius: radius.md },
              ]}
            >
              <View style={[styles.hoursDot, { backgroundColor: openNow.open ? (openNow.closingSoon ? colors.warning : colors.success) : colors.primary }]} />
              <View style={{ flex: 1 }}>
                <Text style={[type.smallBold, { color: openNow.open ? colors.foreground : colors.primary }]}>
                  {openNow.open ? openNow.label : `${t('hours.closedNow')} · ${openNow.label}`}
                </Text>
                {!openNow.open && (
                  <Text style={[type.caption, { color: colors.mutedForeground }]}>{t('hours.scheduleHint')}</Text>
                )}
              </View>
              <Ionicons name={hoursOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.mutedForeground} />
            </Pressable>
          ) : null}
          {restaurant.openingHours && hoursOpen ? (
            <View style={[styles.hoursTable, { borderColor: colors.border }]}>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const h = restaurant.openingHours?.[String(d) as '0'];
                const isToday = kosovoTime(new Date()).dow === d;
                return (
                  <View key={d} style={styles.hoursLine}>
                    <Text style={[isToday ? type.smallBold : type.small, { color: colors.foreground }]}>{t(`hours.dayLong${d}`)}</Text>
                    <Text style={[isToday ? type.smallBold : type.small, { color: h ? colors.foreground : colors.mutedForeground }]}>
                      {h ? `${h.open} – ${h.close}` : t('hours.closedDay')}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}

          <View style={styles.metaRow}>
            <Ionicons name="bag-handle-outline" size={15} color={colors.mutedForeground} />
            <Text style={[type.small, { color: colors.mutedForeground }]}>
              {t('restaurant.minOrder', { min: '€' + restaurant.minOrder.toFixed(2) })}
            </Text>
          </View>

          {restaurant.description ? (
            <Text style={[type.body, { color: colors.mutedForeground, marginTop: space.sm }]}>{restaurant.description}</Text>
          ) : null}

          {/* Order together: live shared basket */}
          <Pressable
            onPress={startGroup}
            disabled={startingGroup}
            style={[styles.groupBtn, { backgroundColor: colors.foreground, opacity: startingGroup ? 0.7 : 1 }]}
            accessibilityRole="button"
          >
            <View style={[styles.groupIcon, { backgroundColor: colors.primary }]}>
              <Ionicons name="people" size={18} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[type.bodyBold, { color: colors.background }]}>{t('group.start')}</Text>
              <Text style={[type.caption, { color: colors.background, opacity: 0.7 }]} numberOfLines={1}>{t('group.startSub')}</Text>
            </View>
            <Ionicons name="arrow-forward" size={18} color={colors.background} />
          </Pressable>
        </View>

        {/* Category chips (in place) */}
        <View
          onLayout={(e) => {
            chipsY.value = e.nativeEvent.layout.y;
            chipsYJs.current = e.nativeEvent.layout.y;
          }}
          style={{ height: chipsHeight }}
        >
          {renderChips(chipsRef)}
        </View>

        {/* Menu */}
        <View onLayout={(e) => { menuTop.current = e.nativeEvent.layout.y; }}>
          {popular.length > 0 && (
            <View style={styles.popularBlock}>
              <Text style={[type.h2, styles.sectionTitle, { color: colors.foreground }]}>{t('restaurant.popularItems')}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.md, gap: space.sm }}>
                {popular.map((p) => (
                  <PopularTile key={p.id} name={p.name} price={p.price} image={p.imageUrl} onPress={() => jumpTo(p.category)} />
                ))}
              </ScrollView>
            </View>
          )}

          {sections.map((section) => (
            <View
              key={section.key}
              onLayout={(e) => { sectionY.current[section.key] = e.nativeEvent.layout.y; }}
              style={styles.section}
            >
              <Text style={[type.h2, styles.sectionTitle, { color: colors.foreground }]}>{section.title}</Text>
              <View style={{ paddingHorizontal: space.md }}>
                {section.data.map((item, i) => (
                  <FoodItemCard key={item.id} item={item} restaurant={restaurant} last={i === section.data.length - 1} />
                ))}
              </View>
            </View>
          ))}

          {/* Reviews */}
          <View onLayout={(e) => { sectionY.current[REVIEWS_KEY] = e.nativeEvent.layout.y; }} style={styles.section}>
            <Text style={[type.h2, styles.sectionTitle, { color: colors.foreground }]}>{t('restaurant.reviews')}</Text>
            <View style={{ paddingHorizontal: space.md, gap: space.sm }}>
              {hasRating && (
                <View style={[styles.ratingSummary, { backgroundColor: colors.surfaceAlt }]}>
                  <Text style={[styles.bigRating, { color: colors.foreground }]}>{restaurant.rating.toFixed(1)}</Text>
                  <View style={{ gap: 4 }}>
                    <View style={{ flexDirection: 'row', gap: 2 }}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Ionicons
                          key={n}
                          name={restaurant.rating >= n - 0.25 ? 'star' : restaurant.rating >= n - 0.75 ? 'star-half' : 'star-outline'}
                          size={16}
                          color={colors.accent}
                        />
                      ))}
                    </View>
                    <Text style={[type.small, { color: colors.mutedForeground }]}>
                      {restaurant.reviewCount === 1 ? t('restaurant.reviewsCountOne') : t('restaurant.reviewsCount', { count: String(restaurant.reviewCount) })}
                    </Text>
                  </View>
                </View>
              )}
              {restaurantReviews.length === 0 ? (
                <Text style={[type.body, { color: colors.mutedForeground }]}>{t('restaurant.noReviews')}</Text>
              ) : (
                restaurantReviews.map((review) => (
                  <View key={review.id} style={[styles.review, { borderColor: colors.border }]}>
                    <View style={styles.reviewHeader}>
                      <View style={[styles.avatar, { backgroundColor: colors.primaryLight }]}>
                        <Text style={[styles.avatarText, { color: colors.primary }]}>{(review.userName || '?').charAt(0).toUpperCase()}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[type.smallBold, { color: colors.foreground }]}>{review.userName}</Text>
                        <Text style={[type.caption, { color: colors.muted }]}>{formatDateTime(review.createdAt, review.date, t, language, false)}</Text>
                      </View>
                      <View style={[styles.reviewStars, { backgroundColor: colors.surfaceAlt }]}>
                        <Ionicons name="star" size={12} color={colors.accent} />
                        <Text style={[type.smallBold, { color: colors.foreground }]}>{review.rating}</Text>
                      </View>
                      {canDeleteReviews && (
                        <Pressable onPress={() => confirmDeleteReview(review)} hitSlop={8} accessibilityLabel={t('common.deleteReviewTitle')}>
                          <Ionicons name="trash-outline" size={18} color={colors.error} />
                        </Pressable>
                      )}
                    </View>
                    {review.comment ? <Text style={[type.body, { color: colors.foreground, marginTop: space.xs }]}>{review.comment}</Text> : null}
                  </View>
                ))
              )}
            </View>
          </View>
        </View>
      </Animated.ScrollView>

      {/* Compact header + sticky chips, shown after scrolling */}
      <Animated.View
        style={[styles.bar, { pointerEvents: 'box-none', paddingTop: topInset, height: barHeight, backgroundColor: colors.background, borderBottomColor: colors.border }, barStyle]}
      >
        <Text style={[type.h3, { color: colors.foreground, flex: 1, textAlign: 'center', marginHorizontal: 64 }]} numberOfLines={1}>
          {restaurant.name}
        </Text>
      </Animated.View>
      <Animated.View
        style={[styles.stickyChips, { pointerEvents: stickyVisible ? 'auto' : 'none', top: barHeight, height: chipsHeight, backgroundColor: colors.background, borderBottomColor: colors.border }, stickyChipsStyle]}
      >
        {renderChips(stickyChipsRef)}
      </Animated.View>

      {/* Floating buttons (always visible) */}
      <View style={[styles.floating, { top: topInset + 6, pointerEvents: 'box-none' }]}>
        <IconButton icon="arrow-back" variant="floating" size={40} onPress={() => { haptics.light(); goBack('/'); }} accessibilityLabel={t('common.back')} />
        <IconButton
          icon={isFavorite ? 'heart' : 'heart-outline'}
          iconColor={isFavorite ? colors.primary : colors.foreground}
          variant="floating"
          size={40}
          onPress={() => {
            haptics.medium();
            toggleFavorite(restaurant.id);
          }}
          accessibilityLabel={t('home.categories.favorites')}
        />
      </View>

      <CartButton onPress={() => setCartVisible(true)} />
      <CartSheet visible={cartVisible} onClose={() => setCartVisible(false)} />
    </View>
  );
}

function PopularTile({ name, price, image, onPress }: { name: string; price: number; image: string; onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable onPress={onPress} style={styles.tile} accessibilityLabel={name}>
      <View style={[styles.tileImage, { backgroundColor: colors.surfaceAlt }]}>
        <Image source={{ uri: sizedImage(image, 160) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
      </View>
      <Text style={[type.smallBold, { color: colors.foreground, marginTop: 6 }]} numberOfLines={1}>{name}</Text>
      <Text style={[type.small, { color: colors.mutedForeground }]}>€{price.toFixed(2)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  info: {
    marginTop: -24,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: space.md,
    paddingTop: space.lg,
    paddingBottom: space.sm,
  },
  stats: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, paddingVertical: space.sm, marginTop: space.md },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: 4 },
  statValueRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statDivider: { width: 1, height: 28 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.sm },
  hoursRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: space.sm },
  hoursDot: { width: 8, height: 8, borderRadius: 4 },
  hoursTable: { marginTop: space.xs, paddingVertical: 6, paddingHorizontal: space.sm, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, gap: 4 },
  hoursLine: { flexDirection: 'row', justifyContent: 'space-between' },
  groupBtn: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.lg, marginTop: space.md },
  groupIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  chips: { paddingHorizontal: space.md, gap: space.xs, alignItems: 'center', height: 52 },
  chip: { paddingHorizontal: 14, height: 36, borderRadius: radius.pill, justifyContent: 'center' },
  popularBlock: { marginTop: space.sm },
  tile: { width: 132 },
  tileImage: { width: 132, height: 100, borderRadius: radius.md, overflow: 'hidden' },
  section: { marginTop: space.lg },
  sectionTitle: { paddingHorizontal: space.md, marginBottom: 2 },
  ratingSummary: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.lg },
  bigRating: { fontSize: 40, fontFamily: font.extrabold, letterSpacing: -1 },
  review: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space.md },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 15, fontFamily: font.bold },
  reviewStars: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stickyChips: { position: 'absolute', left: 0, right: 0, borderBottomWidth: StyleSheet.hairlineWidth },
  floating: { position: 'absolute', left: space.md, right: space.md, flexDirection: 'row', justifyContent: 'space-between' },
});
