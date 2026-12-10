import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TextInput, ScrollView, Pressable, Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { sizedImage } from '@/lib/image';
import { useColors } from '@/hooks/useColors';
import { RestaurantCard } from '@/components/RestaurantCard';
import { usePreferences } from '@/context/PreferencesContext';
import { useData } from '@/context/DataContext';
import { haptics } from '@/lib/haptics';
import { search, normalize, NO_FILTERS, SearchFilters } from '@/lib/search';
import { LinearGradient } from 'expo-linear-gradient';
import { PressableScale } from '@/components/ui/PressableScale';
import { font, radius, space, type } from '@/constants/theme';

const CATEGORY_KEYS = [
  'burger', 'pizza', 'chicken', 'kebab', 'pasta', 'traditional', 'sushi', 'salad', 'dessert', 'coffee',
];
const RECENT_KEY = 'recent_searches';
const MAX_RECENT = 6;
const MAX_DISHES = 30;

export default function SearchScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = usePreferences();
  const { restaurants, menuItems } = useData();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [filters, setFilters] = useState<SearchFilters>(NO_FILTERS);
  const [recent, setRecent] = useState<string[]>([]);
  const [isFocused, setIsFocused] = useState(false);
  const topPadding = Platform.OS === 'web' ? 20 : insets.top + 8;
  const { width: windowWidth } = useWindowDimensions();
  const screenWidth = Platform.OS === 'web' ? Math.min(windowWidth, 480) : windowWidth;
  const tileWidth = (screenWidth - space.md * 2 - space.sm) / 2;

  const categoryLabel = useCallback((id: string) => t(('home.categories.' + id) as any), [t]);

  // ── Recent searches (stored on this device) ───────────────────────────────
  useEffect(() => {
    AsyncStorage.getItem(RECENT_KEY)
      .then((v) => { if (v) setRecent(JSON.parse(v)); })
      .catch(() => {});
  }, []);

  const rememberSearch = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setRecent((prev) => {
      const next = [clean, ...prev.filter((r) => normalize(r) !== normalize(clean))].slice(0, MAX_RECENT);
      AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const clearRecent = () => {
    haptics.light();
    setRecent([]);
    AsyncStorage.removeItem(RECENT_KEY).catch(() => {});
  };

  // ── Results ───────────────────────────────────────────────────────────────
  const isSearching = query.trim().length > 0 || category !== null;

  const results = useMemo(
    () => search(restaurants, menuItems, query, category, filters, categoryLabel),
    [restaurants, menuItems, query, category, filters, categoryLabel]
  );

  const hasResults = results.restaurants.length > 0 || results.dishes.length > 0;
  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  const toggleFilter = (key: keyof SearchFilters) => {
    haptics.selection();
    setFilters((f) => ({ ...f, [key]: !f[key] }));
  };

  const openRestaurant = (id: string) => {
    haptics.medium();
    rememberSearch(query);
    router.push(`/restaurant/${id}`);
  };

  const resetAll = () => {
    haptics.light();
    setQuery('');
    setCategory(null);
    setFilters(NO_FILTERS);
  };

  // Photo for each category tile: a restaurant from that category
  const categoryImage = (key: string) => restaurants.find((r) => r.categories.includes(key))?.imageUrl;

  // ── Pieces ────────────────────────────────────────────────────────────────
  const chip = (label: string, active: boolean, onPress: () => void, icon?: keyof typeof Ionicons.glyphMap, removable?: boolean) => (
    <Pressable
      key={label}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, { backgroundColor: active ? colors.foreground : colors.surfaceAlt }]}
    >
      {icon ? <Ionicons name={icon} size={14} color={active ? colors.background : colors.foreground} /> : null}
      <Text style={[type.smallBold, { color: active ? colors.background : colors.foreground }]}>{label}</Text>
      {removable ? <Ionicons name="close" size={14} color={colors.background} /> : null}
    </Pressable>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPadding }]}>
        <Text style={[type.display, { color: colors.foreground, marginBottom: space.sm }]}>{t('search.title')}</Text>
        <View style={[styles.searchBar, { backgroundColor: colors.surfaceAlt, borderColor: isFocused ? colors.primary : 'transparent' }]}>
          <Ionicons name="search" size={19} color={colors.foreground} />
          <TextInput
            style={[styles.input, { color: colors.foreground }]}
            placeholder={t('search.placeholderFull')}
            placeholderTextColor={colors.muted}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => rememberSearch(query)}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            accessibilityLabel={t('search.title')}
          />
          {query.length > 0 && (
            <Pressable onPress={() => { haptics.light(); setQuery(''); }} accessibilityLabel={t('search.clear')} hitSlop={8}>
              <Ionicons name="close-circle" size={19} color={colors.muted} />
            </Pressable>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {category ? chip(categoryLabel(category), true, () => { haptics.light(); setCategory(null); }, undefined, true) : null}
          {chip(t('search.filterFreeDelivery'), filters.freeDelivery, () => toggleFilter('freeDelivery'), 'bicycle')}
          {chip(t('search.filterFast'), filters.fast, () => toggleFilter('fast'), 'flash')}
          {chip(t('search.filterTopRated'), filters.topRated, () => toggleFilter('topRated'), 'star')}
        </ScrollView>
      </View>

      {!isSearching ? (
        <ScrollView contentContainerStyle={styles.start} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {recent.length > 0 && (
            <View>
              <View style={styles.titleRow}>
                <Text style={[type.h2, { color: colors.foreground }]}>{t('search.recent')}</Text>
                <Pressable onPress={clearRecent} hitSlop={8}>
                  <Text style={[type.smallBold, { color: colors.primary }]}>{t('search.clearRecent')}</Text>
                </Pressable>
              </View>
              <View style={styles.recentWrap}>
                {recent.map((r) => (
                  <Pressable
                    key={r}
                    onPress={() => { haptics.light(); setQuery(r); }}
                    style={[styles.recentChip, { borderColor: colors.border }]}
                  >
                    <Ionicons name="time-outline" size={15} color={colors.mutedForeground} />
                    <Text style={[type.small, { color: colors.foreground }]} numberOfLines={1}>{r}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          <View>
            <Text style={[type.h2, { color: colors.foreground, marginBottom: space.sm }]}>{t('search.categories')}</Text>
            <View style={styles.grid}>
              {CATEGORY_KEYS.map((key) => {
                const img = categoryImage(key);
                return (
                  <PressableScale
                    key={key}
                    scaleTo={0.96}
                    onPress={() => { haptics.light(); setCategory(key); }}
                    style={[styles.tile, { width: tileWidth, backgroundColor: colors.surfaceAlt }]}
                    accessibilityLabel={categoryLabel(key)}
                  >
                    {img ? <Image source={{ uri: sizedImage(img, 200) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} /> : null}
                    <LinearGradient colors={['transparent', 'rgba(0,0,0,0.65)']} style={StyleSheet.absoluteFill} />
                    <Text style={styles.tileText} numberOfLines={1}>{categoryLabel(key)}</Text>
                  </PressableScale>
                );
              })}
            </View>
          </View>
        </ScrollView>
      ) : !hasResults ? (
        <View style={styles.empty}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceAlt }]}>
            <Ionicons name="search-outline" size={30} color={colors.muted} />
          </View>
          <Text style={[type.h2, { color: colors.foreground }]}>{t('search.noResults')}</Text>
          <Text style={[type.body, { color: colors.mutedForeground, textAlign: 'center' }]}>
            {activeFilterCount > 0 || category ? t('search.tryFewerFilters') : t('search.trySearchingElse')}
          </Text>
          {(activeFilterCount > 0 || category) && (
            <PressableScale onPress={resetAll} style={[styles.resetBtn, { backgroundColor: colors.foreground }]} accessibilityRole="button">
              <Text style={[type.bodyBold, { color: colors.background }]}>{t('search.resetFilters')}</Text>
            </PressableScale>
          )}
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {results.restaurants.length > 0 && (
            <>
              <Text style={[type.label, styles.resultsLabel, { color: colors.mutedForeground }]}>
                {t('search.restaurantsHeader')} · {results.restaurants.length}
              </Text>
              {results.restaurants.map((r) => (
                <RestaurantCard key={r.id} restaurant={r} onPress={() => openRestaurant(r.id)} />
              ))}
            </>
          )}
          {results.dishes.length > 0 && (
            <>
              <Text style={[type.label, styles.resultsLabel, { color: colors.mutedForeground }]}>
                {t('search.dishesHeader')} · {results.dishes.length}
              </Text>
              {results.dishes.slice(0, MAX_DISHES).map((dish, i, arr) => {
                const rest = restaurants.find((r) => r.id === dish.restaurantId);
                return (
                  <Pressable
                    key={dish.id}
                    onPress={() => openRestaurant(dish.restaurantId)}
                    style={[styles.dish, i < arr.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}
                  >
                    <View style={[styles.dishImg, { backgroundColor: colors.surfaceAlt }]}>
                      <Image source={{ uri: sizedImage(dish.imageUrl, 64) }} style={StyleSheet.absoluteFill} contentFit="cover" />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={1}>{dish.name}</Text>
                      <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={1}>
                        {rest?.name ?? ''}{rest ? `  ·  ${rest.deliveryTime}` : ''}
                      </Text>
                    </View>
                    <Text style={[type.bodyBold, { color: colors.foreground }]}>€{dish.price.toFixed(2)}</Text>
                  </Pressable>
                );
              })}
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: space.md, paddingBottom: space.xs },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: radius.pill, paddingHorizontal: space.md, borderWidth: 1.5 },
  input: { flex: 1, fontSize: 15, fontFamily: font.medium, padding: 0, outlineStyle: 'none' } as any,
  chipRow: { gap: space.xs, paddingVertical: space.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 36, borderRadius: radius.pill },
  start: { padding: space.md, paddingBottom: 100, gap: space.xl },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.sm },
  recentWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  recentChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 36, borderRadius: radius.pill, borderWidth: 1, maxWidth: '100%' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: { height: 96, borderRadius: radius.lg, overflow: 'hidden', justifyContent: 'flex-end', padding: space.sm },
  tileText: { color: '#fff', fontSize: 16, fontFamily: font.bold },
  list: { padding: space.md, paddingBottom: 100 },
  resultsLabel: { marginBottom: space.sm, marginTop: space.xs },
  dish: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
  dishImg: { width: 56, height: 56, borderRadius: 12, overflow: 'hidden' },
  empty: { alignItems: 'center', paddingTop: 64, gap: space.xs, paddingHorizontal: space.xxl },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: space.xs },
  resetBtn: { marginTop: space.sm, paddingHorizontal: space.lg, height: 46, borderRadius: radius.pill, justifyContent: 'center' },
});
