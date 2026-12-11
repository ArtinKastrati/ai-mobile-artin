import React, { useState, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  Platform,
  RefreshControl,
  Pressable,
  useWindowDimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { RestaurantCard } from '@/components/RestaurantCard';
import { CartButton } from '@/components/CartButton';
import { CartSheet } from '@/components/CartSheet';
import { RushRoulette } from '@/components/RushRoulette';
import { RouletteMark } from '@/components/RouletteMark';
import { useNow } from '@/hooks/useNow';
import { RatePrompt } from '@/components/RatePrompt';
import { UsualCard } from '@/components/UsualCard';
import { isOpenAt } from '@/lib/hours';

/** Open restaurants first, closed ones after; otherwise keeps the order. */
function openFirst(list: Restaurant[], now: Date): Restaurant[] {
  return [...list].sort((a, b) => Number(!isOpenAt(a.openingHours, now)) - Number(!isOpenAt(b.openingHours, now)));
}
import { PressableScale } from '@/components/ui/PressableScale';
import { IconButton } from '@/components/ui/IconButton';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { CATEGORIES, Restaurant } from '@/data/mockData';
import { usePreferences } from '@/context/PreferencesContext';
import { useData } from '@/context/DataContext';
import { useAuth } from '@/context/AuthContext';
import { haptics } from '@/lib/haptics';
import { sizedImage } from '@/lib/image';
import { maxDeliveryMinutes } from '@/lib/search';
import { useNotification } from '@/context/NotificationContext';
import { useCart } from '@/context/CartContext';
import { radius, space, type, font } from '@/constants/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const MAX_WIDTH = 480; // the web build shows the app in a 480px column

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { t } = usePreferences();
  const { restaurants, favorites, orders, addresses, isLoading, refreshData } = useData();
  const { isGuestMode } = useAuth();
  const { unreadCount, showNotification } = useNotification();
  const { itemCount } = useCart();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [cartVisible, setCartVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [promoIndex, setPromoIndex] = useState(0);
  const [rouletteVisible, setRouletteVisible] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const allRestaurantsY = useRef(0);

  const screenWidth = Platform.OS === 'web' ? Math.min(windowWidth, MAX_WIDTH) : windowWidth;
  const promoWidth = screenWidth - space.md * 2;
  const topPadding = Platform.OS === 'web' ? 20 : insets.top + 8;

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshData();
    setRefreshing(false);
    haptics.light();
  }, [refreshData]);

  const openRestaurant = (id: string) => {
    haptics.light();
    router.push(`/restaurant/${id}`);
  };

  // ── Categories: round photo tiles, each using a restaurant photo from that category
  const categoryTiles = useMemo(() => {
    const tiles: { id: string; label: string; image?: string; icon?: IconName }[] = [
      { id: 'all', label: t('home.categories.all'), icon: 'grid' },
      { id: 'favorites', label: t('home.categories.favorites'), icon: 'heart' },
    ];
    for (const c of CATEGORIES) {
      if (c.id === 'all') continue;
      const sample = restaurants.find((r) => r.categories.includes(c.id));
      if (!sample) continue;
      tiles.push({ id: c.id, label: t('home.categories.' + c.id), image: sample.imageUrl });
    }
    return tiles;
  }, [restaurants, t]);

  const now = useNow();

  // ── Rails (only shown when they have at least 2 places)
  const rails = useMemo(() => {
    const byRating = (a: Restaurant, b: Restaurant) => b.rating - a.rating;
    const list = [
      { key: 'featured', title: t('home.railFeatured'), sub: t('home.railFeaturedSub'), items: restaurants.filter((r) => r.featured) },
      {
        key: 'fast',
        title: t('home.railFast'),
        sub: t('home.railFastSub'),
        items: restaurants
          .filter((r) => maxDeliveryMinutes(r.deliveryTime) <= 20)
          .sort((a, b) => maxDeliveryMinutes(a.deliveryTime) - maxDeliveryMinutes(b.deliveryTime)),
      },
      { key: 'free', title: t('home.railFree'), sub: t('home.railFreeSub'), items: restaurants.filter((r) => r.deliveryFee === 0) },
      {
        key: 'top',
        title: t('home.railTop'),
        sub: t('home.railTopSub'),
        items: restaurants.filter((r) => r.reviewCount > 0 && r.rating >= 4.5).sort(byRating),
      },
    ];
    // open places first; the sort keeps each rail's own order otherwise
    return list
      .filter((r) => r.items.length >= 2)
      .map((r) => ({ ...r, items: openFirst(r.items, now) }));
  }, [restaurants, t, now]);

  const filtered = openFirst(
    selectedCategory === 'all'
      ? restaurants
      : selectedCategory === 'favorites'
      ? restaurants.filter((r) => favorites.includes(r.id))
      : restaurants.filter((r) => r.categories.includes(selectedCategory)),
    now
  );

  const PROMOS: { id: string; code: 'FAST20' | 'FREE' | null; title: string; desc: string; colors: [string, string]; icon: IconName }[] = [
    { id: '1', code: 'FAST20', title: t('home.promos.fast20Title'), desc: t('home.promos.fast20Desc'), colors: ['#F4511E', '#FF8A3D'], icon: 'pricetag' },
    { id: '2', code: 'FREE', title: t('home.promos.freeTitle'), desc: t('home.promos.freeDesc'), colors: ['#3A1C71', '#7B3FE4'], icon: 'bicycle' },
    { id: '3', code: null, title: t('home.promos.safeTitle'), desc: t('home.promos.safeDesc'), colors: ['#0F766E', '#22C55E'], icon: 'shield-checkmark' },
  ];

  const handlePromoPress = (code: 'FAST20' | 'FREE' | null) => {
    haptics.medium();
    if (!code) return;
    if (itemCount > 0) {
      showNotification(t('home.promoCopied', { code }), t('checkout.promoCode'));
      router.push({ pathname: '/checkout', params: { promoCode: code } });
    } else {
      showNotification(t('home.promoBrowse', { code }), t('home.searchPlaceholder'));
    }
  };

  const onPromoScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / (promoWidth + space.sm));
    if (i !== promoIndex) setPromoIndex(i);
  };

  // Active order (never for guests)
  const activeOrder = isGuestMode
    ? null
    : orders.find((o) => o.status === 'pending' || o.status === 'preparing' || o.status === 'on_the_way');
  const activeRest = activeOrder ? restaurants.find((r) => r.id === activeOrder.restaurantId) : null;
  const activeStep = activeOrder ? ['pending', 'preparing', 'on_the_way'].indexOf(activeOrder.status) : -1;
  const statusText = (status: string) =>
    status === 'pending' ? t('orders.statusPending') : status === 'preparing' ? t('orders.statusPreparing') : t('orders.statusDelivering');

  const address = addresses[0];

  // ── Header ────────────────────────────────────────────────────────────────
  const header = (
    <View style={[styles.header, { paddingTop: topPadding }]}>
      <View style={styles.headerTop}>
        <Pressable
          style={styles.addressBtn}
          onPress={() => {
            haptics.light();
            router.push('/profile/addresses');
          }}
          accessibilityRole="button"
        >
          <View style={[styles.pin, { backgroundColor: colors.primaryLight }]}>
            <Ionicons name="location" size={18} color={colors.primary} />
          </View>
          <View style={{ flexShrink: 1 }}>
            <Text style={[type.caption, { color: colors.mutedForeground }]}>{t('home.deliverTo')}</Text>
            <View style={styles.addressRow}>
              <Text style={[type.bodyBold, { color: colors.foreground, flexShrink: 1 }]} numberOfLines={1}>
                {address ? address.label : t('home.setAddress')}
              </Text>
              <Ionicons name="chevron-down" size={16} color={colors.foreground} />
            </View>
          </View>
        </Pressable>
        <IconButton
          icon="notifications-outline"
          badge={unreadCount > 0}
          accessibilityLabel={t('notificationsHistory.title')}
          onPress={() => {
            haptics.light();
            router.push('/notifications');
          }}
        />
      </View>

      <PressableScale
        scaleTo={0.985}
        onPress={() => {
          haptics.light();
          router.push('/search');
        }}
        style={[styles.searchBar, { backgroundColor: colors.surfaceAlt }]}
        accessibilityRole="search"
      >
        <Ionicons name="search" size={19} color={colors.foreground} />
        <Text style={[type.body, { color: colors.muted }]} numberOfLines={1}>
          {t('home.searchPlaceholder')}
        </Text>
      </PressableScale>
    </View>
  );

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {header}
        <View style={{ paddingHorizontal: space.md, gap: space.lg }}>
          <Skeleton height={136} radius={radius.xl} />
          <View style={{ flexDirection: 'row', gap: space.md }}>
            {[0, 1, 2, 3, 4].map((i) => (
              <View key={i} style={{ alignItems: 'center', gap: 6 }}>
                <Skeleton width={64} height={64} radius={32} />
                <Skeleton width={48} height={10} />
              </View>
            ))}
          </View>
          <Skeleton width={180} height={20} />
          <Skeleton height={190} radius={radius.lg} />
          <Skeleton width={220} height={14} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} colors={[colors.primary]} />
        }
      >
        {header}

        {/* Active order */}
        {activeOrder && activeRest && (
          <PressableScale
            onPress={() => {
              haptics.medium();
              router.push({ pathname: '/orders/[id]', params: { id: activeOrder.id } });
            }}
            style={[styles.activeOrder, { backgroundColor: colors.foreground }]}
          >
            <Image source={{ uri: sizedImage(activeRest.imageUrl, 48) }} style={styles.activeImage} contentFit="cover" />
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={[type.smallBold, { color: colors.background }]} numberOfLines={1}>
                {activeRest.name} · {statusText(activeOrder.status)}
              </Text>
              <View style={styles.progressRow}>
                {[0, 1, 2].map((i) => (
                  <View
                    key={i}
                    style={[styles.progressSeg, { backgroundColor: i <= activeStep ? colors.primary : 'rgba(127,127,127,0.35)' }]}
                  />
                ))}
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.background} />
          </PressableScale>
        )}

        {/* Promo carousel */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={promoWidth + space.sm}
          decelerationRate="fast"
          onScroll={onPromoScroll}
          scrollEventThrottle={32}
          contentContainerStyle={{ paddingHorizontal: space.md, gap: space.sm }}
        >
          {PROMOS.map((p) => (
            <PressableScale key={p.id} scaleTo={0.98} onPress={() => handlePromoPress(p.code)} style={{ width: promoWidth }}>
              <LinearGradient colors={p.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.promo}>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={[type.h2, { color: '#fff' }]} numberOfLines={2}>{p.title}</Text>
                  <Text style={[type.small, { color: 'rgba(255,255,255,0.85)' }]} numberOfLines={2}>{p.desc}</Text>
                  {p.code && (
                    <View style={styles.codePill}>
                      <Text style={styles.codeText}>{t('home.useCode', { code: p.code })}</Text>
                    </View>
                  )}
                </View>
                <View style={styles.promoIconWrap}>
                  <Ionicons name={p.icon} size={46} color="#fff" />
                </View>
              </LinearGradient>
            </PressableScale>
          ))}
        </ScrollView>
        <View style={styles.dots}>
          {PROMOS.map((p, i) => (
            <View
              key={p.id}
              style={[styles.dot, { backgroundColor: i === promoIndex ? colors.foreground : colors.border, width: i === promoIndex ? 18 : 6 }]}
            />
          ))}
        </View>

        {/* Categories */}
        <FlatList
          horizontal
          data={categoryTiles}
          keyExtractor={(c) => c.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: space.md, gap: space.md }}
          style={{ marginTop: space.lg }}
          renderItem={({ item }) => {
            const selected = selectedCategory === item.id;
            return (
              <PressableScale
                scaleTo={0.92}
                onPress={() => {
                  haptics.selection();
                  setSelectedCategory(selected && item.id !== 'all' ? 'all' : item.id);
                }}
                style={styles.catTile}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <View style={[styles.catRing, { borderColor: selected ? colors.primary : 'transparent' }]}>
                  {item.image ? (
                    <Image source={{ uri: sizedImage(item.image, 64) }} style={styles.catImage} contentFit="cover" />
                  ) : (
                    <View style={[styles.catImage, styles.catIcon, { backgroundColor: selected ? colors.primary : colors.primaryLight }]}>
                      <Ionicons name={item.icon!} size={24} color={selected ? '#fff' : colors.primary} />
                    </View>
                  )}
                </View>
                <Text
                  style={[type.caption, { color: selected ? colors.foreground : colors.mutedForeground, fontFamily: selected ? font.bold : font.medium }]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              </PressableScale>
            );
          }}
        />

        {/* One tap to the order they always get */}
        {selectedCategory === 'all' && <UsualCard />}

        {/* After a delivery: ask for stars */}
        {selectedCategory === 'all' && <RatePrompt />}

        {/* Rush Roulette */}
        {selectedCategory === 'all' && (
          <PressableScale
            scaleTo={0.98}
            onPress={() => {
              haptics.medium();
              setRouletteVisible(true);
            }}
            style={[styles.roulette, { backgroundColor: '#1C1512' }]}
            accessibilityRole="button"
          >
            <LinearGradient
              colors={['rgba(244,81,30,0.55)', 'rgba(244,81,30,0)']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 0.75, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
            <RouletteMark size={58} spinning />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.rouletteTag, { color: '#FFB199' }]}>{t('roulette.title').toUpperCase()}</Text>
              <Text style={[type.h3, { color: '#fff' }]}>{t('roulette.bannerTitle')}</Text>
              <Text style={[type.small, { color: 'rgba(255,255,255,0.72)' }]} numberOfLines={2}>{t('roulette.bannerSub')}</Text>
            </View>
            <View style={[styles.rouletteGo, { backgroundColor: colors.primary }]}>
              <Text style={[type.smallBold, { color: '#fff' }]}>{t('roulette.spin')}</Text>
            </View>
          </PressableScale>
        )}

        {/* Rails */}
        {selectedCategory === 'all' &&
          rails.map((rail) => (
            <View key={rail.key} style={styles.section}>
              <SectionHeader
                title={rail.title}
                subtitle={rail.sub}
                actionLabel={t('home.seeAll')}
                onAction={() => {
                  haptics.light();
                  scrollRef.current?.scrollTo({ y: allRestaurantsY.current, animated: true });
                }}
              />
              <FlatList
                horizontal
                data={rail.items}
                keyExtractor={(r) => rail.key + r.id}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: space.md }}
                renderItem={({ item }) => <RestaurantCard restaurant={item} featured onPress={() => openRestaurant(item.id)} />}
              />
            </View>
          ))}

        {/* All / filtered list */}
        <View style={styles.section} onLayout={(e) => { allRestaurantsY.current = e.nativeEvent.layout.y; }}>
          <SectionHeader
            title={
              selectedCategory === 'all'
                ? t('home.allTitle')
                : selectedCategory === 'favorites'
                ? t('home.favoriteRestaurants')
                : t('home.categories.' + selectedCategory)
            }
            subtitle={filtered.length === 1 ? t('home.placesCountOne') : t('home.placesCount', { count: String(filtered.length) })}
          />
          <View style={{ paddingHorizontal: space.md }}>
            {filtered.map((r) => (
              <RestaurantCard key={r.id} restaurant={r} onPress={() => openRestaurant(r.id)} />
            ))}
            {filtered.length === 0 && (
              <View style={styles.empty}>
                <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceAlt }]}>
                  <Ionicons name={selectedCategory === 'favorites' ? 'heart-outline' : 'restaurant-outline'} size={28} color={colors.muted} />
                </View>
                <Text style={[type.body, { color: colors.mutedForeground, textAlign: 'center' }]}>{t('home.noRestaurants')}</Text>
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      <CartButton onPress={() => setCartVisible(true)} />
      <CartSheet visible={cartVisible} onClose={() => setCartVisible(false)} />
      <RushRoulette visible={rouletteVisible} onClose={() => setRouletteVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: space.md, paddingBottom: space.md, gap: space.md },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  addressBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  pin: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 50,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
  },
  activeOrder: {
    marginHorizontal: space.md,
    marginBottom: space.md,
    padding: space.sm,
    borderRadius: radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  activeImage: { width: 44, height: 44, borderRadius: 12 },
  progressRow: { flexDirection: 'row', gap: 4 },
  progressSeg: { flex: 1, height: 4, borderRadius: 2 },
  promo: {
    height: 140,
    borderRadius: radius.xl,
    padding: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    overflow: 'hidden',
  },
  codePill: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.22)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, marginTop: 2 },
  codeText: { color: '#fff', fontSize: 12, fontFamily: font.bold },
  promoIconWrap: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-12deg' }],
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: space.sm },
  dot: { height: 6, borderRadius: 3 },
  catTile: { alignItems: 'center', gap: 6, width: 68 },
  catRing: { padding: 2, borderRadius: 36, borderWidth: 2 },
  catImage: { width: 60, height: 60, borderRadius: 30 },
  catIcon: { alignItems: 'center', justifyContent: 'center' },
  section: { marginTop: space.xl },
  roulette: {
    marginHorizontal: space.md,
    marginTop: space.lg,
    padding: space.md,
    borderRadius: radius.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    overflow: 'hidden',
  },
  rouletteTag: { fontFamily: font.bold, fontSize: 10, letterSpacing: 1.2 },
  rouletteGo: { paddingHorizontal: 14, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingVertical: space.xxl, gap: space.sm },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});

