import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  TouchableOpacity,
  Platform,
} from 'react-native';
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
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;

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

  // ── Pieces ────────────────────────────────────────────────────────────────
  const chip = (label: string, active: boolean, onPress: () => void, icon?: keyof typeof Ionicons.glyphMap) => (
    <TouchableOpacity
      key={label}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[
        styles.filterChip,
        active
          ? { backgroundColor: colors.primary, borderColor: colors.primary }
          : { backgroundColor: colors.background, borderColor: colors.border },
      ]}
    >
      {icon ? <Ionicons name={icon} size={14} color={active ? '#fff' : colors.mutedForeground} /> : null}
      <Text style={[styles.filterChipText, { color: active ? '#fff' : colors.foreground }]}>{label}</Text>
      {active && category && label === categoryLabel(category) ? (
        <Ionicons name="close" size={14} color="#fff" />
      ) : null}
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPadding + 12, backgroundColor: colors.card }]}>
        <Text style={[styles.title, { color: colors.foreground }]}>{t('search.title')}</Text>
        <View
          style={[
            styles.searchBar,
            {
              backgroundColor: colors.background,
              borderColor: isFocused ? colors.primary : colors.border,
              borderWidth: 1.5,
            },
          ]}
        >
          <Ionicons name="search" size={18} color={isFocused ? colors.primary : colors.muted} />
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
            <TouchableOpacity onPress={() => { haptics.light(); setQuery(''); }} accessibilityLabel={t('search.clear')}>
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </TouchableOpacity>
          )}
        </View>

        {/* Filters (and the selected category) */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {category ? chip(categoryLabel(category), true, () => { haptics.light(); setCategory(null); }, 'pricetag') : null}
          {chip(t('search.filterFreeDelivery'), filters.freeDelivery, () => toggleFilter('freeDelivery'), 'bicycle')}
          {chip(t('search.filterFast'), filters.fast, () => toggleFilter('fast'), 'flash')}
          {chip(t('search.filterTopRated'), filters.topRated, () => toggleFilter('topRated'), 'star')}
        </ScrollView>
      </View>

      {!isSearching ? (
        /* Start screen: recent searches + categories */
        <ScrollView contentContainerStyle={styles.start} keyboardShouldPersistTaps="handled">
          {recent.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionTitleRow}>
                <Text style={[styles.sectionTitle, { color: colors.foreground }]}>{t('search.recent')}</Text>
                <TouchableOpacity onPress={clearRecent}>
                  <Text style={[styles.clearText, { color: colors.primary }]}>{t('search.clearRecent')}</Text>
                </TouchableOpacity>
              </View>
              {recent.map((r) => (
                <TouchableOpacity
                  key={r}
                  onPress={() => { haptics.light(); setQuery(r); }}
                  style={[styles.recentRow, { borderBottomColor: colors.border }]}
                >
                  <Ionicons name="time-outline" size={18} color={colors.muted} />
                  <Text style={[styles.recentText, { color: colors.foreground }]} numberOfLines={1}>{r}</Text>
                  <Ionicons name="arrow-up-outline" size={16} color={colors.muted} style={styles.recentArrow} />
                </TouchableOpacity>
              ))}
            </View>
          )}

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>{t('search.categories')}</Text>
            <View style={styles.trendingTags}>
              {CATEGORY_KEYS.map((key) => (
                <TouchableOpacity
                  key={key}
                  onPress={() => { haptics.light(); setCategory(key); }}
                  style={[styles.tag, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]}
                >
                  <Text style={[styles.tagText, { color: colors.primary }]}>{categoryLabel(key)}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </ScrollView>
      ) : !hasResults ? (
        <View style={styles.empty}>
          <Ionicons name="search-outline" size={44} color={colors.muted} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>{t('search.noResults')}</Text>
          <Text style={[styles.emptyText, { color: colors.muted }]}>
            {activeFilterCount > 0 || category ? t('search.tryFewerFilters') : t('search.trySearchingElse')}
          </Text>
          {(activeFilterCount > 0 || category) && (
            <TouchableOpacity onPress={resetAll} style={[styles.resetBtn, { borderColor: colors.primary }]}>
              <Text style={[styles.resetText, { color: colors.primary }]}>{t('search.resetFilters')}</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {results.restaurants.length > 0 && (
            <>
              <Text style={[styles.sectionHeader, { color: colors.mutedForeground }]}>
                {t('search.restaurantsHeader')} · {results.restaurants.length}
              </Text>
              {results.restaurants.map((r) => (
                <RestaurantCard key={r.id} restaurant={r} onPress={() => openRestaurant(r.id)} />
              ))}
            </>
          )}
          {results.dishes.length > 0 && (
            <>
              <Text style={[styles.sectionHeader, { color: colors.mutedForeground, marginTop: results.restaurants.length > 0 ? 16 : 0 }]}>
                {t('search.dishesHeader')} · {results.dishes.length}
              </Text>
              {results.dishes.slice(0, MAX_DISHES).map((dish) => {
                const rest = restaurants.find((r) => r.id === dish.restaurantId);
                return (
                  <TouchableOpacity
                    key={dish.id}
                    onPress={() => openRestaurant(dish.restaurantId)}
                    activeOpacity={0.88}
                    style={[styles.dishCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                  >
                    <Image source={{ uri: sizedImage(dish.imageUrl, 76) }} style={styles.dishImg} contentFit="cover" />
                    <View style={styles.dishInfo}>
                      <Text style={[styles.dishName, { color: colors.foreground }]} numberOfLines={1}>{dish.name}</Text>
                      <Text style={[styles.dishRest, { color: colors.muted }]} numberOfLines={1}>
                        {rest?.name ?? ''}{rest ? ` · ${rest.deliveryTime}` : ''}
                      </Text>
                      <Text style={[styles.dishDesc, { color: colors.mutedForeground }]} numberOfLines={1}>{dish.description}</Text>
                    </View>
                    <Text style={[styles.dishPrice, { color: colors.primary }]}>€{dish.price.toFixed(2)}</Text>
                  </TouchableOpacity>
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
  header: { paddingHorizontal: 20, paddingBottom: 12 },
  title: { fontSize: 28, fontFamily: 'Nunito_800ExtraBold', marginBottom: 14 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  input: { flex: 1, fontSize: 15, fontFamily: 'Nunito_400Regular' },
  filterRow: { gap: 8, paddingTop: 12 },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterChipText: { fontSize: 13, fontFamily: 'Nunito_600SemiBold' },
  start: { padding: 20, paddingBottom: 100, gap: 24 },
  section: { gap: 4 },
  sectionTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 18, fontFamily: 'Nunito_800ExtraBold', marginBottom: 10 },
  clearText: { fontSize: 13, fontFamily: 'Nunito_700Bold', marginBottom: 10 },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  recentText: { flex: 1, fontSize: 15, fontFamily: 'Nunito_600SemiBold' },
  recentArrow: { transform: [{ rotate: '-45deg' }] },
  list: { padding: 16, paddingBottom: 100 },
  trendingTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tag: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 24, borderWidth: 1 },
  tagText: { fontSize: 14, fontFamily: 'Nunito_700Bold' },
  sectionHeader: {
    fontSize: 11,
    fontFamily: 'Nunito_700Bold',
    letterSpacing: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  empty: { alignItems: 'center', paddingTop: 60, gap: 10, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 20, fontFamily: 'Nunito_800ExtraBold' },
  emptyText: { fontSize: 14, fontFamily: 'Nunito_400Regular', textAlign: 'center' },
  resetBtn: { marginTop: 8, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20, borderWidth: 1.5 },
  resetText: { fontSize: 14, fontFamily: 'Nunito_700Bold' },
  dishCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 10,
    overflow: 'hidden',
  },
  dishImg: { width: 76, height: 76 },
  dishInfo: { flex: 1, paddingHorizontal: 12, gap: 2 },
  dishName: { fontSize: 15, fontFamily: 'Nunito_700Bold' },
  dishRest: { fontSize: 12, fontFamily: 'Nunito_600SemiBold' },
  dishDesc: { fontSize: 12, fontFamily: 'Nunito_400Regular' },
  dishPrice: { fontSize: 15, fontFamily: 'Nunito_800ExtraBold', paddingRight: 14 },
});
