import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, RefreshControl, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { haptics } from '@/lib/haptics';
import type { Order } from '@/context/DataContext';
import type { Restaurant, MenuItem } from '@/data/mockData';
import { computeStats, StatsDay } from '@/lib/stats';
import { font, radius, space, type } from '@/constants/theme';

type Props = {
  orders: Order[];
  menuItems: MenuItem[];
  restaurants: Restaurant[];
  /** Super admins can look at every restaurant or pick one. */
  canPickRestaurant: boolean;
  /** The restaurant a manager runs (their stats only). */
  restaurantId: string | null;
  refreshing: boolean;
  onRefresh: () => void;
};

const PERIODS = [7, 30] as const;
const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const CHART_HEIGHT = 120;

const euro = (n: number) => `€${n.toFixed(2)}`;
const pad = (n: number) => String(n).padStart(2, '0');

type Colors = ReturnType<typeof useColors>;

function Chip({ on, label, onPress, colors }: { on: boolean; label: string; onPress: () => void; colors: Colors }) {
  return (
    <Pressable
      onPress={() => { haptics.selection(); onPress(); }}
      style={[styles.chip, { backgroundColor: on ? colors.foreground : colors.surfaceAlt }]}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
    >
      <Text style={[type.smallBold, { color: on ? colors.background : colors.foreground }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

function Trend({ value, colors, newLabel }: { value: number | null; colors: Colors; newLabel: string }) {
  if (value === null) return <Text style={[type.caption, { color: colors.muted }]}>{newLabel}</Text>;
  const up = value >= 0;
  const tone = up ? colors.success : colors.error;
  return (
    <View style={[styles.trend, { backgroundColor: up ? colors.successLight : colors.errorLight }]}>
      <Ionicons name={up ? 'trending-up' : 'trending-down'} size={12} color={tone} />
      <Text style={[styles.trendText, { color: tone }]}>{`${up ? '+' : ''}${Math.round(value * 100)}%`}</Text>
    </View>
  );
}

function Kpi({ icon, label, value, trend, hero, colors }: { icon: any; label: string; value: string; trend?: React.ReactNode; hero?: boolean; colors: Colors }) {
  return (
    <View style={[styles.kpi, { backgroundColor: hero ? colors.foreground : colors.card, borderColor: hero ? colors.foreground : colors.border }]}>
      <View style={styles.kpiTop}>
        <View style={[styles.kpiIcon, { backgroundColor: hero ? 'rgba(255,255,255,0.12)' : colors.primaryLight }]}>
          <Ionicons name={icon} size={15} color={hero ? colors.background : colors.primary} />
        </View>
        {trend}
      </View>
      <Text style={[type.h2, { color: hero ? colors.background : colors.foreground }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={[type.caption, { color: hero ? colors.background : colors.mutedForeground, opacity: hero ? 0.75 : 1 }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

function Section({ title, hint, children, colors }: { title: string; hint?: string; children: React.ReactNode; colors: Colors }) {
  return (
    <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={{ gap: 2 }}>
        <Text style={[type.h3, { color: colors.foreground }]}>{title}</Text>
        {hint ? <Text style={[type.caption, { color: colors.mutedForeground }]}>{hint}</Text> : null}
      </View>
      {children}
    </View>
  );
}

export function StatsView({ orders, menuItems, restaurants, canPickRestaurant, restaurantId, refreshing, onRefresh }: Props) {
  const colors = useColors();
  const { t } = usePreferences();
  const [days, setDays] = useState<(typeof PERIODS)[number]>(7);
  const [picked, setPicked] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const focusId = canPickRestaurant ? picked : restaurantId;
  const scoped = useMemo(
    () => (focusId ? orders.filter((o) => o.restaurantId === focusId) : orders),
    [orders, focusId]
  );
  const stats = useMemo(() => computeStats(scoped, menuItems, days), [scoped, menuItems, days]);
  const restaurant = focusId ? restaurants.find((r) => r.id === focusId) : undefined;

  // Start on today whenever the period or restaurant changes
  useEffect(() => setSelectedDay(null), [days, focusId]);

  const dayIdx = selectedDay ?? stats.daily.length - 1;
  const day: StatsDay | undefined = stats.daily[dayIdx];
  const maxSales = Math.max(...stats.daily.map((d) => d.sales), 1);
  const maxHeat = Math.max(...stats.heat.flat(), 1);
  const topQty = Math.max(...stats.topDishes.map((d) => d.quantity), 1);
  const topRest = Math.max(...stats.byRestaurant.map((r) => r.sales), 1);

  const dayLabel = (d: StatsDay) => {
    const [, m, dd] = d.key.split('-');
    return `${t(`hours.dayShort${d.dow}`)} ${Number(dd)}.${Number(m)}`;
  };

  const empty = stats.orders === 0;

  return (
    <ScrollView
      contentContainerStyle={styles.wrap}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
      {/* Period and restaurant */}
      <View style={styles.chipRow}>
        {PERIODS.map((p) => (
          <Chip colors={colors} key={p} on={days === p} label={t('stats.lastDays', { n: p })} onPress={() => setDays(p)} />
        ))}
      </View>
      {canPickRestaurant ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <Chip colors={colors} on={!picked} label={t('stats.allRestaurants')} onPress={() => setPicked(null)} />
          {restaurants.map((r) => (
            <Chip colors={colors} key={r.id} on={picked === r.id} label={r.name} onPress={() => setPicked(r.id)} />
          ))}
        </ScrollView>
      ) : null}

      {/* Headline numbers */}
      <View style={styles.kpiGrid}>
        <Kpi colors={colors} hero icon="cash-outline" label={t('stats.sales')} value={euro(stats.sales)} trend={<Trend value={stats.salesChange} colors={colors} newLabel={t('stats.noCompare')} />} />
        <Kpi colors={colors} icon="receipt-outline" label={t('stats.orders')} value={String(stats.orders)} trend={<Trend value={stats.ordersChange} colors={colors} newLabel={t('stats.noCompare')} />} />
        <Kpi colors={colors} icon="pricetag-outline" label={t('stats.avgOrder')} value={euro(stats.avgOrder)} />
        <Kpi colors={colors}
          icon={restaurant ? 'star-outline' : 'close-circle-outline'}
          label={restaurant ? t('stats.reviews', { n: restaurant.reviewCount }) : t('stats.cancelled')}
          value={restaurant ? (restaurant.reviewCount ? restaurant.rating.toFixed(1) : '—') : `${Math.round(stats.cancelRate * 100)}%`}
        />
      </View>
      <Text style={[type.caption, styles.note, { color: colors.muted }]}>
        {t('stats.note', { n: days })}
        {restaurant && stats.cancelled ? `  ·  ${t('stats.cancelledCount', { n: stats.cancelled })}` : ''}
      </Text>

      {empty ? (
        <View style={[styles.section, styles.empty, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceAlt }]}>
            <Ionicons name="bar-chart-outline" size={26} color={colors.muted} />
          </View>
          <Text style={[type.body, { color: colors.mutedForeground, textAlign: 'center' }]}>{t('stats.empty')}</Text>
        </View>
      ) : (
        <>
          {/* Sales per day */}
          <Section colors={colors} title={t('stats.salesPerDay')} hint={t('stats.tapBar')}>
            {day ? (
              <View style={styles.dayInfo}>
                <Text style={[type.smallBold, { color: colors.foreground }]}>{dayLabel(day)}</Text>
                <Text style={[type.small, { color: colors.mutedForeground }]}>
                  {euro(day.sales)}  ·  {t('stats.ordersCount', { n: day.orders })}
                </Text>
              </View>
            ) : null}
            <View style={[styles.chart, { gap: days > 7 ? 3 : 8 }]}>
              {stats.daily.map((d, i) => {
                const on = i === dayIdx;
                const h = d.sales > 0 ? Math.max(4, (d.sales / maxSales) * CHART_HEIGHT) : 2;
                return (
                  <Pressable
                    key={d.key}
                    onPress={() => { haptics.selection(); setSelectedDay(i); }}
                    style={styles.barSlot}
                    accessibilityRole="button"
                    accessibilityLabel={`${dayLabel(d)}: ${euro(d.sales)}, ${t('stats.ordersCount', { n: d.orders })}`}
                  >
                    <View style={[styles.bar, { height: h, backgroundColor: on ? colors.primary : d.sales > 0 ? colors.primary + '55' : colors.border }]} />
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.axis}>
              {days === 7
                ? stats.daily.map((d, i) => (
                    <Text key={d.key} style={[styles.axisText, { color: i === dayIdx ? colors.foreground : colors.muted, flex: 1 }]}>
                      {t(`hours.dayShort${d.dow}`)}
                    </Text>
                  ))
                : [stats.daily[0], stats.daily[Math.floor(days / 2)], stats.daily[days - 1]].map((d, i) => (
                    <Text key={d.key} style={[styles.axisText, { color: colors.muted, flex: 1, textAlign: i === 0 ? 'left' : i === 1 ? 'center' : 'right' }]}>
                      {dayLabel(d)}
                    </Text>
                  ))}
            </View>
          </Section>

          {/* Busy hours */}
          <Section colors={colors}
            title={t('stats.busyHours')}
            hint={stats.peak
              ? t('stats.peak', { day: t(`hours.dayLong${stats.peak.dow}`), from: `${pad(stats.peak.hour)}:00`, to: `${pad((stats.peak.hour + 1) % 24)}:00` })
              : undefined}
          >
            <View style={{ gap: 3 }}>
              {WEEK.map((dow) => (
                <View key={dow} style={styles.heatRow}>
                  <Text style={[styles.heatDay, { color: colors.mutedForeground }]}>{t(`hours.dayShort${dow}`)}</Text>
                  {stats.heat[dow].map((n, hour) => {
                    const isPeak = stats.peak?.dow === dow && stats.peak?.hour === hour;
                    return (
                      <View
                        key={hour}
                        style={[
                          styles.heatCell,
                          {
                            backgroundColor: n > 0 ? colors.primary : colors.surfaceAlt,
                            opacity: n > 0 ? 0.25 + 0.75 * (n / maxHeat) : 1,
                          },
                          isPeak && { borderWidth: 1.5, borderColor: colors.foreground },
                        ]}
                      />
                    );
                  })}
                </View>
              ))}
              <View style={styles.heatRow}>
                <View style={styles.heatDay} />
                {[0, 6, 12, 18].map((h) => (
                  <Text key={h} style={[styles.axisText, { color: colors.muted, flex: 6, textAlign: 'left' }]}>{pad(h)}</Text>
                ))}
              </View>
            </View>
          </Section>

          {/* Best sellers */}
          <Section colors={colors} title={t('stats.bestSellers')}>
            {stats.topDishes.map((d, i) => (
              <View key={d.id} style={styles.rankRow}>
                <View style={[styles.rank, { backgroundColor: i === 0 ? colors.primary : colors.surfaceAlt }]}>
                  <Text style={[styles.rankText, { color: i === 0 ? '#fff' : colors.foreground }]}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.rankTop}>
                    <Text style={[type.bodyBold, { color: colors.foreground, flex: 1 }]} numberOfLines={1}>{d.name}</Text>
                    <Text style={[type.small, { color: colors.mutedForeground }]}>
                      {t('stats.sold', { n: d.quantity })}{d.revenue > 0 ? `  ·  ${euro(d.revenue)}` : ''}
                    </Text>
                  </View>
                  <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
                    <View style={[styles.fill, { width: `${(d.quantity / topQty) * 100}%`, backgroundColor: i === 0 ? colors.primary : colors.primary + '66' }]} />
                  </View>
                </View>
              </View>
            ))}
          </Section>

          {/* Restaurants compared (super admin, all restaurants) */}
          {canPickRestaurant && !picked && stats.byRestaurant.length > 1 ? (
            <Section colors={colors} title={t('stats.topRestaurants')}>
              {stats.byRestaurant.slice(0, 8).map((r) => (
                <Pressable key={r.restaurantId} onPress={() => { haptics.selection(); setPicked(r.restaurantId); }} style={{ gap: 4 }} accessibilityRole="button">
                  <View style={styles.rankTop}>
                    <Text style={[type.bodyBold, { color: colors.foreground, flex: 1 }]} numberOfLines={1}>
                      {restaurants.find((x) => x.id === r.restaurantId)?.name ?? t('admin.unknown')}
                    </Text>
                    <Text style={[type.small, { color: colors.mutedForeground }]}>
                      {euro(r.sales)}  ·  {t('stats.ordersCount', { n: r.orders })}
                    </Text>
                  </View>
                  <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
                    <View style={[styles.fill, { width: `${(r.sales / topRest) * 100}%`, backgroundColor: colors.foreground }]} />
                  </View>
                </Pressable>
              ))}
            </Section>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.md, paddingBottom: 60, paddingTop: space.xs, gap: space.sm },
  chipRow: { flexDirection: 'row', gap: space.xs },
  chip: { paddingHorizontal: 14, height: 34, borderRadius: radius.pill, justifyContent: 'center' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: 4 },
  kpi: { flexBasis: '48%', flexGrow: 1, borderWidth: 1, borderRadius: radius.lg, padding: space.sm, gap: 4 },
  kpiTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  kpiIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  trend: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill },
  trendText: { fontSize: 11, fontFamily: font.bold },
  note: { marginTop: -2, paddingHorizontal: 2 },
  section: { borderWidth: 1, borderRadius: radius.xl, padding: space.md, gap: space.sm },
  dayInfo: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  chart: { height: CHART_HEIGHT, flexDirection: 'row', alignItems: 'flex-end' },
  barSlot: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 4 },
  axis: { flexDirection: 'row', marginTop: -4 },
  axisText: { fontSize: 10, fontFamily: font.semibold, textAlign: 'center' },
  heatRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  heatDay: { width: 30, fontSize: 10, fontFamily: font.semibold },
  heatCell: { flex: 1, aspectRatio: 1, borderRadius: 3, maxHeight: 18 },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rank: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  rankText: { fontSize: 12, fontFamily: font.bold },
  rankTop: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  empty: { alignItems: 'center', paddingVertical: space.xl },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
