import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Platform, Linking, RefreshControl, ActivityIndicator, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { useAuth } from '@/context/AuthContext';
import { useData, mapDbOrder, Order } from '@/context/DataContext';
import { useNotification } from '@/context/NotificationContext';
import { supabase } from '@/lib/supabase';
import { Alert } from '@/lib/alert';
import { haptics } from '@/lib/haptics';
import { goBack } from '@/lib/navigation';
import { kosovoDayKey } from '@/lib/hours';
import { acceptDelivery, markDelivered, markPickedUp, setDriverOnline } from '@/lib/drivers';
import { HandoverCodeSheet } from '@/components/HandoverCodeSheet';
import { QuickMessages } from '@/components/QuickMessages';
import { useNow } from '@/hooks/useNow';
import { distanceKm, directionsUrl, etaMinutes, formatDistance, toLatLng, type LatLng } from '@/lib/geo';
import { useShareLocation } from '@/hooks/useShareLocation';
import { minutesUntilReady, portionCount, splitAddress } from '@/lib/delivery';
import { LiveMap } from '@/components/LiveMap';
import { PushSettingRow } from '@/components/PushSettingRow';
import { IconButton } from '@/components/ui/IconButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { formatWhen } from '@/hooks/useOpenStatus';
import { font, radius, space, type } from '@/constants/theme';

const ACTIVE = ['pending', 'preparing', 'on_the_way'];
const REFRESH_MS = 20_000;

const euro = (n: number) => `€${n.toFixed(2)}`;
const isCash = (o: Order) => !o.paymentMethod || /cash|kesh|para/i.test(o.paymentMethod);
const homeOf = (o: Order) => toLatLng(o.addressLat, o.addressLng);

function Chip({ icon, text, tone, colors }: { icon: any; text: string; tone?: 'primary' | 'success'; colors: ReturnType<typeof useColors> }) {
  return (
    <View style={[styles.chip, { backgroundColor: tone === 'success' ? colors.successLight : tone ? colors.primaryLight : colors.surfaceAlt }]}>
      <Ionicons name={icon} size={13} color={tone === 'success' ? colors.success : tone ? colors.primary : colors.mutedForeground} />
      <Text style={[styles.chipText, { color: tone === 'success' ? colors.success : tone ? colors.primary : colors.foreground }]}>{text}</Text>
    </View>
  );
}

export default function DriverScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = usePreferences();
  const { session, profile, loading: authLoading } = useAuth();
  const { restaurants } = useData();
  const { showNotification } = useNotification();

  const [open, setOpen] = useState<Order[]>([]);
  const [job, setJob] = useState<Order | null>(null);
  const [done, setDone] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  // null until known; older databases without the switch count as online
  const [online, setOnline] = useState<boolean | null>(null);
  const [codeFor, setCodeFor] = useState<Order | null>(null);
  const now = useNow();
  const seen = useRef<Set<string> | null>(null);

  const me = session?.user.id;
  const isDriver = profile?.role === 'driver';
  const topPadding = Platform.OS === 'web' ? 12 : insets.top;

  // Only drivers belong here
  useEffect(() => {
    if (authLoading) return;
    if (!session) router.replace('/auth');
    else if (profile && !isDriver) router.replace('/(tabs)/profile');
  }, [authLoading, session, profile, isDriver]);

  const load = useCallback(async () => {
    if (!me) return;
    const since = new Date(Date.now() - 36 * 3600_000).toISOString();
    const [mine, waiting, finished, me_] = await Promise.all([
      supabase.from('orders').select('*').eq('driver_id', me).in('status', ACTIVE).order('accepted_at', { ascending: false }).limit(1),
      supabase.from('orders').select('*').is('driver_id', null).in('status', ['pending', 'preparing']).order('created_at', { ascending: true }),
      supabase.from('orders').select('*').eq('driver_id', me).eq('status', 'delivered').gte('delivered_at', since),
      supabase.from('profiles').select('driver_online').eq('id', me).maybeSingle(),
    ]);
    setOnline(me_.error ? true : Boolean(me_.data?.driver_online));
    const list = (waiting.data ?? []).map(mapDbOrder);
    // a buzz when a new delivery shows up (not on the first load)
    if (seen.current && list.some((o) => !seen.current!.has(o.id))) {
      haptics.notificationSuccess();
      showNotification(t('driver.newJobTitle'), t('driver.newJobBody'));
    }
    seen.current = new Set(list.map((o) => o.id));
    setJob(mine.data?.[0] ? mapDbOrder(mine.data[0]) : null);
    setOpen(list);
    setDone((finished.data ?? []).map(mapDbOrder));
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  // Live: any order change the driver may see, plus a slow refresh as a backup
  useEffect(() => {
    if (!me || !isDriver) return;
    load();
    const channel = supabase
      .channel(`driver-${me}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => load())
      .subscribe();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      supabase.removeChannel(channel);
      clearInterval(timer);
    };
  }, [me, isDriver, load]);

  const { status: shareStatus, position } = useShareLocation(job?.id ?? null);

  const restaurantOf = (o: Order) => restaurants.find((r) => r.id === o.restaurantId);
  const pinOf = (o: Order): LatLng | null => {
    const r = restaurantOf(o);
    return r ? toLatLng(r.lat, r.lng) : null;
  };

  const today = useMemo(() => {
    const key = kosovoDayKey(new Date());
    const list = done.filter((o) => o.deliveredAt && kosovoDayKey(new Date(o.deliveredAt)) === key);
    const fees = list.reduce((s, o) => s + (restaurantOf(o)?.deliveryFee ?? 0), 0);
    return { count: list.length, fees };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, restaurants]);

  const run = async (id: string, action: () => Promise<{ errorKey: string | null }>, okHaptic = true) => {
    setBusy(id);
    const { errorKey } = await action();
    setBusy(null);
    if (errorKey) {
      haptics.notificationError();
      Alert.alert(t('common.error'), t(errorKey));
    } else if (okHaptic) haptics.notificationSuccess();
    load();
  };

  const accept = (o: Order) => run(o.id, () => acceptDelivery(o.id));
  const pickedUp = (o: Order) => run(o.id, () => markPickedUp(o.id));
  const delivered = (o: Order) => {
    haptics.medium();
    setCodeFor(o);
  };
  const submitCode = async (code: string) => {
    if (!codeFor) return null;
    const { result, errorKey } = await markDelivered(codeFor.id, code);
    if (errorKey) {
      setCodeFor(null);
      Alert.alert(t('common.error'), t(errorKey));
      load();
      return null;
    }
    if (result === 'ok') {
      haptics.notificationSuccess();
      setCodeFor(null);
      showNotification(t('handover.doneTitle'), t('handover.doneBody'));
      load();
    }
    return result;
  };

  const toggleOnline = async () => {
    const next = !online;
    haptics.medium();
    setOnline(next);
    const { errorKey } = await setDriverOnline(next);
    if (errorKey) {
      setOnline(!next);
      Alert.alert(t('common.error'), t(errorKey));
    }
    load();
  };

  const readyText = (o: Order) => {
    if (o.status === 'pending') return { text: t('kitchen.notStarted'), tone: 'muted' as const };
    const n = minutesUntilReady(o, now.getTime());
    if (n === null) return { text: t('orders.statusPreparing'), tone: 'primary' as const };
    if (o.foodReadyAt) return { text: t('kitchen.readyDone'), tone: 'success' as const };
    if (n === 0) return { text: t('kitchen.overdue'), tone: 'primary' as const };
    return { text: t('kitchen.readyIn', { n }), tone: 'primary' as const };
  };

  const itemsText = (o: Order) => {
    const n = portionCount(o);
    return t(n === 1 ? 'driver.itemOne' : 'driver.itemMany', { n });
  };

  const openDirections = (to: LatLng) => {
    haptics.light();
    Linking.openURL(directionsUrl(to, Platform.OS));
  };

  if (authLoading || (isDriver && loading)) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  // ── Active delivery ───────────────────────────────────────────────────────
  const renderJob = (o: Order) => {
    const r = restaurantOf(o);
    const rPin = pinOf(o);
    const home = homeOf(o);
    const pickedUpAlready = o.status === 'on_the_way';
    const target = pickedUpAlready ? home : rPin;
    const eta = etaMinutes(position, target);
    const step = pickedUpAlready ? 2 : 1;
    const { address, note } = splitAddress(o.addressDetails);
    const shareTone =
      shareStatus === 'sharing' ? colors.success : shareStatus === 'denied' || shareStatus === 'error' ? colors.error : colors.warning;

    const renderStop = (kind: 'pickup' | 'dropoff', current: boolean, last?: boolean) => {
      const isPickup = kind === 'pickup';
      const pin = isPickup ? rPin : home;
      const done = isPickup && pickedUpAlready;
      return (
        <View style={styles.stopRow}>
          <View style={styles.stopRail}>
            <View
              style={[
                styles.stopIcon,
                { backgroundColor: done ? colors.success : isPickup ? colors.foreground : colors.primary },
              ]}
            >
              <Ionicons name={done ? 'checkmark' : isPickup ? 'storefront' : 'home'} size={15} color={done || !isPickup ? '#fff' : colors.background} />
            </View>
            {!last ? <View style={[styles.stopLine, { borderColor: colors.border }]} /> : null}
          </View>
          <View style={[styles.stopBody, current && { backgroundColor: colors.primaryLight }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.stopKind, { color: current ? colors.primary : colors.muted }]}>
                {isPickup ? t('driver.stopPickup') : t('driver.stopDropoff')}
              </Text>
              <Text style={[type.bodyBold, { color: done ? colors.mutedForeground : colors.foreground }]} numberOfLines={2}>
                {isPickup ? r?.name ?? t('admin.unknown') : o.addressLabel ?? t('driver.customer')}
              </Text>
              <Text style={[type.small, { color: colors.mutedForeground }]}>
                {isPickup
                  ? `${t('driver.orderNo', { id: o.id.slice(-6).toUpperCase() })} · ${itemsText(o)}${!pickedUpAlready ? ` · ${readyText(o).text}` : ''}`
                  : address}
              </Text>
            </View>
            {current && pin ? (
              <PressableScale
                onPress={() => openDirections(pin)}
                style={[styles.navBtn, { backgroundColor: colors.foreground }]}
                accessibilityRole="button"
                accessibilityLabel={t('driver.directions')}
              >
                <Ionicons name="navigate" size={15} color={colors.background} />
                <Text style={[styles.navText, { color: colors.background }]}>{t('driver.go')}</Text>
              </PressableScale>
            ) : null}
          </View>
        </View>
      );
    };

    return (
      <View style={{ gap: space.sm }}>
        <View>
          <LiveMap restaurant={rPin} home={home} driver={position} height={240} />
          <View style={[styles.mapBadge, { backgroundColor: colors.card }]}>
            <View style={[styles.dot, { backgroundColor: shareTone }]} />
            <Text style={[styles.mapBadgeText, { color: colors.foreground }]} numberOfLines={1}>
              {shareStatus === 'sharing' ? t('driver.sharingShort') : t('driver.notSharingShort')}
            </Text>
          </View>
        </View>

        {shareStatus === 'denied' || shareStatus === 'error' || shareStatus === 'asking' ? (
          <View style={[styles.notice, { backgroundColor: shareStatus === 'asking' ? colors.surfaceAlt : colors.errorLight }]}>
            <Ionicons name="location-outline" size={16} color={shareStatus === 'asking' ? colors.foreground : colors.error} />
            <Text style={[type.small, { color: colors.foreground, flex: 1 }]}>{t(`driver.share_${shareStatus}`)}</Text>
          </View>
        ) : null}

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.steps}>
            {[1, 2].map((n) => (
              <View key={n} style={[styles.stepBar, { backgroundColor: n <= step ? colors.primary : colors.surfaceAlt }]} />
            ))}
          </View>
          <View style={styles.stepHead}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.stepKicker, { color: colors.primary }]}>{t('driver.stepOf', { n: step })}</Text>
              <Text style={[type.h2, { color: colors.foreground }]}>
                {pickedUpAlready ? t('driver.deliverTo') : t('driver.pickUpAt')}
              </Text>
            </View>
            {eta !== null ? (
              <View style={[styles.etaPill, { backgroundColor: colors.surfaceAlt }]}>
                <Text style={[type.h3, { color: colors.foreground }]}>{t('driver.minutes', { min: eta })}</Text>
                <Text style={[type.caption, { color: colors.mutedForeground }]}>{formatDistance(distanceKm(position!, target!))}</Text>
              </View>
            ) : null}
          </View>

          <View>
            {renderStop('pickup', !pickedUpAlready)}
            {renderStop('dropoff', pickedUpAlready, true)}
          </View>

          {note ? (
            <View style={[styles.note, { backgroundColor: colors.primaryLight }]}>
              <Ionicons name="chatbubble-ellipses" size={16} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.stopKind, { color: colors.primary }]}>{t('driver.customerNote')}</Text>
                <Text style={[type.bodyBold, { color: colors.foreground }]}>{note}</Text>
              </View>
            </View>
          ) : null}

          {!pickedUpAlready ? (
            <View style={[styles.bag, { borderColor: colors.border }]}>
              <Text style={[styles.stopKind, { color: colors.muted }]}>{t('driver.checkBag')}</Text>
              {o.items.map((line, i) => (
                <Text key={i} style={[type.small, { color: colors.foreground }]}>{line}</Text>
              ))}
            </View>
          ) : null}

          <View style={[styles.money, { backgroundColor: isCash(o) ? colors.successLight : colors.surfaceAlt }]}>
            <Ionicons name={isCash(o) ? 'cash-outline' : 'card-outline'} size={18} color={isCash(o) ? colors.success : colors.foreground} />
            <Text style={[type.bodyBold, { color: colors.foreground, flex: 1 }]}>
              {isCash(o) ? t('driver.collectCash') : t('driver.alreadyPaid')}
            </Text>
            <Text style={[type.h3, { color: colors.foreground }]}>{euro(o.total)}</Text>
          </View>
        </View>

        <QuickMessages orderId={o.id} me="driver" />
      </View>
    );
  };

  // ── Waiting deliveries ────────────────────────────────────────────────────
  const renderOpen = () =>
    open.length === 0 ? (
      <View style={[styles.card, styles.empty, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[styles.emptyIcon, { backgroundColor: colors.primaryLight }]}>
          <Ionicons name="bicycle" size={28} color={colors.primary} />
        </View>
        <Text style={[type.h3, { color: colors.foreground }]}>{t('driver.noJobsTitle')}</Text>
        <Text style={[type.small, { color: colors.mutedForeground, textAlign: 'center' }]}>{t('driver.noJobsBody')}</Text>
      </View>
    ) : (
      open.map((o) => {
        const r = restaurantOf(o);
        const rPin = pinOf(o);
        const home = homeOf(o);
        const tripKm = rPin && home ? distanceKm(rPin, home) : null;
        const tripMin = etaMinutes(rPin, home);
        const { address } = splitAddress(o.addressDetails);
        return (
          <View key={o.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.jobTop}>
              <View style={{ flex: 1 }}>
                <View style={styles.routeRow}>
                  <View style={[styles.routeDot, { backgroundColor: colors.foreground }]} />
                  <Text style={[type.bodyBold, { color: colors.foreground, flex: 1 }]} numberOfLines={1}>{r?.name ?? t('admin.unknown')}</Text>
                </View>
                <View style={[styles.routeLine, { borderColor: colors.muted }]} />
                <View style={styles.routeRow}>
                  <View style={[styles.routeDot, styles.routeDotEnd, { borderColor: colors.primary }]} />
                  <Text style={[type.small, { color: colors.mutedForeground, flex: 1 }]} numberOfLines={1}>
                    {[o.addressLabel, address].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </View>
              <View style={styles.fee}>
                <Text style={[type.h2, { color: colors.foreground }]}>{euro(r?.deliveryFee ?? 0)}</Text>
                <Text style={[type.caption, { color: colors.mutedForeground }]}>{t('driver.feeLabel')}</Text>
              </View>
            </View>
            <View style={styles.chips}>
              {tripKm !== null ? <Chip colors={colors} icon="navigate-outline" text={t('driver.trip', { dist: formatDistance(tripKm) })} /> : null}
              {tripMin !== null ? <Chip colors={colors} icon="time-outline" text={t('driver.minutes', { min: tripMin })} /> : null}
              <Chip colors={colors} icon={isCash(o) ? 'cash-outline' : 'card-outline'} text={isCash(o) ? t('driver.cashAmount', { total: euro(o.total) }) : t('driver.paid')} />
              <Chip colors={colors} icon="bag-outline" text={itemsText(o)} />
              {(() => {
                const r = readyText(o);
                return <Chip colors={colors} icon={r.tone === 'success' ? 'checkmark-circle' : 'timer-outline'} text={r.text} tone={r.tone === 'muted' ? undefined : r.tone} />;
              })()}
              {o.scheduledFor ? <Chip colors={colors} icon="calendar-outline" text={formatWhen(o.scheduledFor, t)} tone="primary" /> : null}
            </View>
            <PressableScale
              onPress={() => accept(o)}
              disabled={busy !== null}
              style={[styles.acceptBtn, { backgroundColor: colors.primary, opacity: busy === o.id ? 0.6 : 1 }]}
              accessibilityRole="button"
              accessibilityLabel={`${t('driver.accept')} · ${r?.name ?? ''}`}
            >
              <Text style={styles.bigBtnText}>{t('driver.accept')}</Text>
              <Ionicons name="arrow-forward" size={18} color="#fff" />
            </PressableScale>
          </View>
        );
      })
    );

  const pickedUpAlready = job?.status === 'on_the_way';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPadding + 8 }]}>
        <IconButton icon="arrow-back" size={38} onPress={() => { haptics.light(); goBack('/profile'); }} accessibilityLabel={t('common.back')} />
        <View style={{ flex: 1 }}>
          <Text style={[type.h2, { color: colors.foreground }]}>{t('driver.title')}</Text>
          <View style={styles.onlineRow}>
            <View style={[styles.dot, { backgroundColor: online === false && !job ? colors.muted : colors.success }]} />
            <Text style={[type.caption, { color: colors.mutedForeground }]} numberOfLines={1}>
              {job
                ? t('driver.onDelivery')
                : online === false
                ? t('driver.offlineShort')
                : open.length === 0
                ? t('driver.onlineNone')
                : t('driver.onlineWaiting', { n: open.length })}
            </Text>
          </View>
        </View>
        {online !== null ? (
          <Pressable
            onPress={toggleOnline}
            style={[styles.toggle, { backgroundColor: online ? colors.successLight : colors.surfaceAlt }]}
            accessibilityRole="switch"
            accessibilityState={{ checked: online }}
            accessibilityLabel={t('driver.onlineSwitch')}
          >
            <View style={[styles.toggleKnob, { backgroundColor: online ? colors.success : colors.muted }]}>
              <Ionicons name="power" size={13} color="#fff" />
            </View>
            <Text style={[styles.toggleText, { color: online ? colors.success : colors.mutedForeground }]}>
              {online ? t('driver.online') : t('driver.offline')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={[styles.body, job && { paddingBottom: 120 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.primary} />}
      >
        {job ? renderJob(job) : (
          <>
            <View style={[styles.today, { backgroundColor: colors.foreground }]}>
              <View style={{ flex: 1 }}>
                <Text style={[type.caption, { color: colors.background, opacity: 0.7 }]}>{t('driver.today')}</Text>
                <Text style={[type.h2, { color: colors.background }]}>{t('driver.deliveriesCount', { n: today.count })}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[type.caption, { color: colors.background, opacity: 0.7 }]}>{t('driver.fees')}</Text>
                <Text style={[type.h2, { color: colors.background }]}>{euro(today.fees)}</Text>
              </View>
            </View>
            {online === false ? (
              <View style={[styles.card, styles.empty, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceAlt }]}>
                  <Ionicons name="moon" size={26} color={colors.mutedForeground} />
                </View>
                <Text style={[type.h3, { color: colors.foreground }]}>{t('driver.offlineTitle')}</Text>
                <Text style={[type.small, { color: colors.mutedForeground, textAlign: 'center' }]}>{t('driver.offlineBody')}</Text>
                <PressableScale onPress={toggleOnline} style={[styles.goOnline, { backgroundColor: colors.success }]} accessibilityRole="button">
                  <Ionicons name="power" size={18} color="#fff" />
                  <Text style={styles.bigBtnText}>{t('driver.goOnline')}</Text>
                </PressableScale>
              </View>
            ) : (
              <>
                <PushSettingRow label={t('driver.pushAlerts')} hideWhenOn />
                <Text style={[type.h3, { color: colors.foreground, marginTop: space.xs }]}>{t('driver.available')}</Text>
                {renderOpen()}
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* The one button the driver needs, always in reach */}
      {job ? (
        <View style={[styles.footer, { backgroundColor: colors.background, borderTopColor: colors.border, paddingBottom: space.sm + insets.bottom }]}>
          <PressableScale
            onPress={() => (pickedUpAlready ? delivered(job) : pickedUp(job))}
            disabled={busy === job.id}
            style={[styles.bigBtn, { backgroundColor: pickedUpAlready ? colors.success : colors.primary, opacity: busy === job.id ? 0.6 : 1 }]}
            accessibilityRole="button"
          >
            <Ionicons name={pickedUpAlready ? 'checkmark-done' : 'bag-check'} size={20} color="#fff" />
            <Text style={styles.bigBtnText}>{pickedUpAlready ? t('driver.markDelivered') : t('driver.markPickedUp')}</Text>
          </PressableScale>
        </View>
      ) : null}

      <HandoverCodeSheet
        visible={!!codeFor}
        cashTotal={codeFor && isCash(codeFor) ? euro(codeFor.total) : null}
        onClose={() => setCodeFor(null)}
        onSubmit={submitCode}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingBottom: space.sm },
  onlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  body: { paddingHorizontal: space.md, paddingBottom: 60, gap: space.sm },
  today: { flexDirection: 'row', alignItems: 'center', padding: space.md, borderRadius: radius.xl },
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space.md, gap: space.sm },
  empty: { alignItems: 'center', paddingVertical: space.xl, gap: space.xs },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: space.xs },
  jobTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  routeDot: { width: 10, height: 10, borderRadius: 5 },
  routeDotEnd: { backgroundColor: 'transparent', borderWidth: 2.5 },
  routeLine: { height: 12, marginLeft: 4, borderLeftWidth: 1.5, borderStyle: 'dashed', marginVertical: 2 },
  fee: { alignItems: 'flex-end' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, height: 26, borderRadius: radius.pill },
  chipText: { fontSize: 12, fontFamily: font.semibold },
  acceptBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: radius.pill },
  bigBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 56, borderRadius: radius.pill },
  bigBtnText: { color: '#fff', fontSize: 16, fontFamily: font.bold },
  dot: { width: 8, height: 8, borderRadius: 4 },
  toggle: { height: 38, borderRadius: radius.pill, paddingLeft: 4, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  toggleKnob: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  toggleText: { fontSize: 13, fontFamily: font.bold },
  goOnline: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, paddingHorizontal: 24, borderRadius: radius.pill, marginTop: space.xs },
  mapBadge: {
    position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 10, height: 28, borderRadius: radius.pill, boxShadow: '0px 2px 8px rgba(0,0,0,0.15)',
  } as any,
  mapBadgeText: { fontSize: 12, fontFamily: font.bold },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: space.sm, borderRadius: radius.lg },
  steps: { flexDirection: 'row', gap: 6 },
  stepBar: { flex: 1, height: 5, borderRadius: 3 },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stepKicker: { fontSize: 11, fontFamily: font.bold, letterSpacing: 0.6 },
  etaPill: { alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.lg },
  stopRow: { flexDirection: 'row', gap: space.sm },
  stopRail: { alignItems: 'center', width: 32 },
  stopIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  stopLine: { flex: 1, borderLeftWidth: 2, borderStyle: 'dashed', marginVertical: 4 },
  stopBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.lg, marginBottom: 6 },
  stopKind: { fontSize: 11, fontFamily: font.bold, letterSpacing: 0.5, textTransform: 'uppercase' },
  navBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, height: 36, borderRadius: radius.pill },
  navText: { fontSize: 13, fontFamily: font.bold },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: space.sm, borderRadius: radius.lg },
  bag: { gap: 3, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.sm },
  money: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.lg },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.md, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth },
});
