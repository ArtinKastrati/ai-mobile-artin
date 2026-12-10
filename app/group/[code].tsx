import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Platform, Share, ActivityIndicator, Modal } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useLocalSearchParams, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useCart } from '@/context/CartContext';
import { useNotification } from '@/context/NotificationContext';
import { supabase } from '@/lib/supabase';
import { haptics } from '@/lib/haptics';
import { sizedImage } from '@/lib/image';
import { Alert } from '@/lib/alert';
import {
  GroupItem,
  GroupMember,
  GroupOrder,
  addGroupItem,
  fetchGroup,
  groupShareLink,
  joinGroupOrder,
  personColor,
  setGroupItemQuantity,
} from '@/lib/groupOrders';
import { MenuItem } from '@/data/mockData';
import { CustomizationSheet } from '@/components/CustomizationSheet';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { IconButton } from '@/components/ui/IconButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { font, radius, space, type } from '@/constants/theme';

type Data = { group: GroupOrder; members: GroupMember[]; items: GroupItem[] };

function Avatar({ name, userId, size = 36, ring }: { name: string; userId: string; size?: number; ring?: string }) {
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: personColor(userId) },
        ring ? { borderWidth: 2.5, borderColor: ring } : null,
      ]}
    >
      <Text style={[styles.avatarText, { fontSize: size * 0.42 }]}>{(name || '?').charAt(0).toUpperCase()}</Text>
    </View>
  );
}

export default function GroupOrderScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = usePreferences();
  const { session, user, profile } = useAuth();
  const { restaurants, menuItems } = useData();
  const { reorderItems } = useCart();
  const { showNotification } = useNotification();
  const { code: rawCode } = useLocalSearchParams<{ code: string }>();
  const code = String(rawCode ?? '').toUpperCase();

  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sheetItem, setSheetItem] = useState<MenuItem | null>(null);
  const memberIds = useRef<Set<string>>(new Set());

  const myId = user?.id ?? '';
  const myName = profile?.full_name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Guest';

  const load = useCallback(async () => {
    const res = await fetchGroup(code);
    if (res.data) {
      // Announce people who join while we're watching
      const known = memberIds.current;
      if (known.size > 0) {
        res.data.members
          .filter((m) => !known.has(m.userId) && m.userId !== myId)
          .forEach((m) => {
            haptics.notificationSuccess();
            showNotification('👋 ' + t('group.title'), t('group.joined', { name: m.userName }));
          });
      }
      memberIds.current = new Set(res.data.members.map((m) => m.userId));
      setData(res.data);
      setNotFound(false);
    } else if (!res.error) {
      setNotFound(true);
    }
    setLoading(false);
  }, [code, myId, showNotification, t]);

  // Join (idempotent), load, then listen for live changes
  useEffect(() => {
    if (!session || !code) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const joined = await joinGroupOrder(code, myName);
      if (cancelled) return;
      if (joined.data === false) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      await load();
    })();

    const channel = supabase
      .channel(`group-${code}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_order_items', filter: `group_id=eq.${code}` }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_order_members', filter: `group_id=eq.${code}` }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_orders', filter: `id=eq.${code}` }, () => load())
      .subscribe();
    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, code]);

  // Live dot
  const pulse = useSharedValue(0);
  useEffect(() => {
    pulse.value = withRepeat(withTiming(1, { duration: 1400 }), -1, false);
  }, [pulse]);
  const pulseStyle = useAnimatedStyle(() => ({ opacity: 1 - pulse.value, transform: [{ scale: 1 + pulse.value * 1.6 }] }));

  const group = data?.group;
  const restaurant = group ? restaurants.find((r) => r.id === group.restaurantId) : undefined;
  const isHost = !!group && group.hostId === myId;
  const isOpen = group?.status === 'open';

  const priceOf = (it: GroupItem) => {
    const mi = menuItems.find((m) => m.id === it.menuItemId);
    const base = mi?.price ?? 0;
    const mods = (it.selectedModifiers ?? []).reduce((s, m) => s + (m.price || 0), 0);
    return (base + mods) * it.quantity;
  };

  // People in display order: you first, then host, then the rest by join time
  const people = useMemo(() => {
    if (!data) return [];
    const list = [...data.members];
    list.sort((a, b) => {
      if (a.userId === myId) return -1;
      if (b.userId === myId) return 1;
      if (a.userId === data.group.hostId) return -1;
      if (b.userId === data.group.hostId) return 1;
      return a.joinedAt.localeCompare(b.joinedAt);
    });
    return list.map((m) => {
      const items = data.items.filter((i) => i.userId === m.userId);
      return { ...m, items, subtotal: items.reduce((s, i) => s + priceOf(i), 0) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, myId, menuItems]);

  const subtotal = people.reduce((s, p) => s + p.subtotal, 0);
  const eaters = people.filter((p) => p.items.length > 0).length;
  const fee = restaurant?.deliveryFee ?? 0;
  const feeShare = eaters > 0 ? fee / eaters : 0;

  const share = async () => {
    haptics.medium();
    const link = groupShareLink(code);
    const message = t('group.shareMessage', { name: restaurant?.name ?? 'FoodRush', link });
    try {
      if (Platform.OS === 'web') {
        const nav: any = typeof navigator !== 'undefined' ? navigator : null;
        if (nav?.share) {
          await nav.share({ title: 'FoodRush', text: message, url: link });
          return;
        }
        await nav?.clipboard?.writeText(link);
        Alert.alert(t('group.share'), t('group.copied'));
      } else {
        await Share.share({ message });
      }
    } catch {
      /* dismissed */
    }
  };

  const addToGroup = async (mi: MenuItem, mods: any[], notes: string, qty: number) => {
    const err = await addGroupItem(code, myId, myName, mi.id, qty, mods, notes);
    if (err) Alert.alert(t('common.error'), err);
    else load();
  };

  const changeQty = async (it: GroupItem, qty: number) => {
    haptics.light();
    const err = await setGroupItemQuantity(it.id, qty);
    if (err) Alert.alert(t('common.error'), err);
    else load();
  };

  const checkout = () => {
    if (!restaurant || !data) return;
    haptics.heavy();
    const lines = data.items
      .map((it) => {
        const mi = menuItems.find((m) => m.id === it.menuItemId);
        if (!mi) return null;
        return {
          menuItem: mi,
          quantity: it.quantity,
          selectedModifiers: it.selectedModifiers,
          // The kitchen sees who each dish is for
          specialInstructions: it.specialInstructions ? `${it.userName} · ${it.specialInstructions}` : it.userName,
        };
      })
      .filter(Boolean) as any[];
    reorderItems(lines, restaurant);
    router.push({ pathname: '/checkout', params: { group: code } });
  };

  // ── States ────────────────────────────────────────────────────────────────
  if (!session) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScreenHeader title={t('group.title')} />
        <View style={styles.center}>
          <Text style={{ fontSize: 44 }}>🍽️</Text>
          <Text style={[type.h2, { color: colors.foreground, textAlign: 'center' }]}>{t('group.signIn')}</Text>
          <PressableScale onPress={() => router.push('/auth')} style={[styles.bigBtn, { backgroundColor: colors.primary, alignSelf: 'stretch' }]}>
            <Text style={styles.bigBtnText}>{t('auth.signIn')}</Text>
          </PressableScale>
        </View>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (notFound || !data || !group) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScreenHeader title={t('group.title')} />
        <View style={styles.center}>
          <Ionicons name="link-outline" size={40} color={colors.muted} />
          <Text style={[type.body, { color: colors.mutedForeground, textAlign: 'center' }]}>{t('group.notFound')}</Text>
        </View>
      </View>
    );
  }

  const host = people.find((p) => p.userId === group.hostId);
  const restMenu = menuItems.filter((m) => m.restaurantId === group.restaurantId);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader title={t('group.title')} />

      <ScrollView contentContainerStyle={{ paddingBottom: 150 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {/* Hero */}
        <View style={styles.hero}>
          {restaurant && <Image source={{ uri: sizedImage(restaurant.imageUrl, 480) }} style={StyleSheet.absoluteFill} contentFit="cover" />}
          <LinearGradient colors={['rgba(0,0,0,0.1)', 'rgba(0,0,0,0.8)']} style={StyleSheet.absoluteFill} />
          <View style={styles.heroBody}>
            <View style={styles.liveRow}>
              <View style={styles.liveDotWrap}>
                <Animated.View style={[styles.liveDot, styles.livePulse, pulseStyle]} />
                <View style={styles.liveDot} />
              </View>
              <Text style={styles.liveText}>{t('group.live')} · {people.length === 1 ? t('group.peopleOne') : t('group.people', { count: String(people.length) })}</Text>
            </View>
            <Text style={styles.heroTitle} numberOfLines={1}>{restaurant?.name}</Text>
            <View style={styles.codeRow}>
              <View style={styles.codePill}>
                <Text style={styles.codeLabel}>{t('group.code')}</Text>
                <Text style={styles.code}>{code}</Text>
              </View>
              <PressableScale onPress={share} style={styles.inviteBtn} accessibilityRole="button">
                <Ionicons name="person-add" size={16} color="#16161A" />
                <Text style={styles.inviteText}>{t('group.share')}</Text>
              </PressableScale>
            </View>
          </View>
        </View>

        {/* Faces */}
        <View style={styles.faces}>
          {people.map((p, i) => (
            <Animated.View key={p.userId} entering={FadeInDown.delay(i * 60)} style={{ marginLeft: i === 0 ? 0 : -10 }}>
              <Avatar name={p.userName} userId={p.userId} size={40} ring={colors.background} />
            </Animated.View>
          ))}
          <Text style={[type.small, { color: colors.mutedForeground, marginLeft: space.sm, flex: 1 }]} numberOfLines={1}>
            {people.map((p) => (p.userId === myId ? t('group.you') : p.userName)).join(', ')}
          </Text>
        </View>

        {/* Ordered banner */}
        {group.status === 'ordered' && (
          <Animated.View entering={FadeInDown} style={[styles.ordered, { backgroundColor: colors.successLight }]}>
            <Text style={[type.h2, { color: colors.success }]}>{t('group.orderedTitle')}</Text>
            <Text style={[type.body, { color: colors.foreground }]}>{t('group.orderedText', { name: host?.userName ?? group.hostName })}</Text>
            {isHost && group.orderId ? (
              <PressableScale
                onPress={() => router.push({ pathname: '/orders/[id]', params: { id: group.orderId! } })}
                style={[styles.smallBtn, { backgroundColor: colors.success }]}
              >
                <Ionicons name="navigate" size={15} color="#fff" />
                <Text style={styles.smallBtnText}>{t('group.trackIt')}</Text>
              </PressableScale>
            ) : null}
          </Animated.View>
        )}

        {/* People and their dishes */}
        {data.items.length === 0 && (
          <View style={[styles.emptyBox, { borderColor: colors.border }]}>
            <Text style={{ fontSize: 34 }}>🛒</Text>
            <Text style={[type.h3, { color: colors.foreground }]}>{t('group.emptyTitle')}</Text>
            <Text style={[type.small, { color: colors.mutedForeground, textAlign: 'center' }]}>{t('group.emptyText')}</Text>
          </View>
        )}

        {people.map((p) => {
          const me = p.userId === myId;
          return (
            <Animated.View key={p.userId} layout={LinearTransition} style={[styles.person, { borderColor: colors.border }]}>
              <View style={styles.personHead}>
                <Avatar name={p.userName} userId={p.userId} />
                <View style={{ flex: 1 }}>
                  <View style={styles.nameRow}>
                    <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={1}>{me ? t('group.you') : p.userName}</Text>
                    {p.userId === group.hostId && (
                      <View style={[styles.tag, { backgroundColor: colors.primaryLight }]}>
                        <Text style={[styles.tagText, { color: colors.primary }]}>{t('group.host')}</Text>
                      </View>
                    )}
                  </View>
                  {p.items.length === 0 ? (
                    <Text style={[type.caption, { color: colors.muted }]}>{t('group.nothingYet')}</Text>
                  ) : null}
                </View>
                <Text style={[type.bodyBold, { color: colors.foreground }]}>€{p.subtotal.toFixed(2)}</Text>
              </View>

              {p.items.map((it) => {
                const mi = menuItems.find((m) => m.id === it.menuItemId);
                const canEdit = isOpen && (me || isHost);
                return (
                  <Animated.View key={it.id} entering={FadeInDown} layout={LinearTransition} style={styles.itemRow}>
                    <View style={[styles.itemImg, { backgroundColor: colors.surfaceAlt }]}>
                      {mi && <Image source={{ uri: sizedImage(mi.imageUrl, 44) }} style={StyleSheet.absoluteFill} contentFit="cover" />}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[type.body, { color: colors.foreground }]} numberOfLines={1}>{mi?.name ?? '—'}</Text>
                      {(it.selectedModifiers?.length || it.specialInstructions) ? (
                        <Text style={[type.caption, { color: colors.mutedForeground }]} numberOfLines={1}>
                          {[...(it.selectedModifiers ?? []).map((m) => m.choiceName), it.specialInstructions].filter(Boolean).join(' · ')}
                        </Text>
                      ) : null}
                      <Text style={[type.smallBold, { color: colors.foreground }]}>€{priceOf(it).toFixed(2)}</Text>
                    </View>
                    {canEdit && me ? (
                      <View style={[styles.stepper, { backgroundColor: colors.surfaceAlt }]}>
                        <Pressable onPress={() => changeQty(it, it.quantity - 1)} style={styles.stepBtn} accessibilityLabel={t('group.remove')}>
                          <Ionicons name={it.quantity === 1 ? 'trash-outline' : 'remove'} size={15} color={colors.foreground} />
                        </Pressable>
                        <Text style={[styles.qty, { color: colors.foreground }]}>{it.quantity}</Text>
                        <Pressable onPress={() => changeQty(it, it.quantity + 1)} style={styles.stepBtn} accessibilityLabel="+">
                          <Ionicons name="add" size={15} color={colors.foreground} />
                        </Pressable>
                      </View>
                    ) : (
                      <View style={styles.qtyOnly}>
                        <Text style={[type.smallBold, { color: colors.mutedForeground }]}>×{it.quantity}</Text>
                        {canEdit ? (
                          <IconButton icon="trash-outline" size={30} iconColor={colors.error} onPress={() => changeQty(it, 0)} accessibilityLabel={t('group.remove')} />
                        ) : null}
                      </View>
                    )}
                  </Animated.View>
                );
              })}
            </Animated.View>
          );
        })}

        {/* Split the bill */}
        {eaters > 0 && (
          <View style={[styles.split, { backgroundColor: colors.surfaceAlt }]}>
            <View style={styles.splitHead}>
              <Ionicons name="calculator-outline" size={18} color={colors.foreground} />
              <Text style={[type.h3, { color: colors.foreground }]}>{t('group.split')}</Text>
            </View>
            {people
              .filter((p) => p.items.length > 0)
              .map((p) => (
                <View key={p.userId} style={styles.splitRow}>
                  <View style={[styles.splitDot, { backgroundColor: personColor(p.userId) }]} />
                  <Text style={[type.body, { color: colors.foreground, flex: 1 }]} numberOfLines={1}>{p.userId === myId ? t('group.you') : p.userName}</Text>
                  <Text style={[type.bodyBold, { color: colors.foreground }]}>€{(p.subtotal + feeShare).toFixed(2)}</Text>
                </View>
              ))}
            {fee > 0 && (
              <Text style={[type.caption, { color: colors.mutedForeground }]}>
                {t('group.deliveryShared')}: €{fee.toFixed(2)} ÷ {eaters}
              </Text>
            )}
          </View>
        )}
      </ScrollView>

      {/* Footer */}
      {isOpen && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + space.md, backgroundColor: colors.background, borderTopColor: colors.border }]}>
          <View style={styles.footerRow}>
            <PressableScale
              onPress={() => {
                haptics.light();
                setMenuOpen(true);
              }}
              style={[styles.addBtn, { backgroundColor: isHost && subtotal > 0 ? colors.surfaceAlt : colors.primary, flex: isHost && subtotal > 0 ? 0 : 1 }]}
              accessibilityRole="button"
            >
              <Ionicons name="add" size={20} color={isHost && subtotal > 0 ? colors.foreground : '#fff'} />
              {!(isHost && subtotal > 0) && <Text style={styles.bigBtnText}>{t('group.addDishes')}</Text>}
            </PressableScale>
            {isHost && subtotal > 0 && (
              <PressableScale onPress={checkout} style={[styles.bigBtn, { backgroundColor: colors.primary, flex: 1 }]} accessibilityRole="button">
                <Text style={styles.bigBtnText}>{t('group.checkout')}</Text>
                <Text style={styles.bigBtnText}>€{(subtotal + fee).toFixed(2)}</Text>
              </PressableScale>
            )}
          </View>
          {!isHost && (
            <Text style={[type.caption, { color: colors.mutedForeground, textAlign: 'center', marginTop: 6 }]}>
              {t('group.waiting', { name: host?.userName ?? group.hostName })}
            </Text>
          )}
        </View>
      )}

      {/* Menu picker */}
      <Modal visible={menuOpen} animationType="slide" transparent onRequestClose={() => setMenuOpen(false)}>
        <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
          <Pressable style={{ flex: 1 }} onPress={() => setMenuOpen(false)} />
          <View style={[styles.menuSheet, { backgroundColor: colors.background, paddingBottom: insets.bottom + space.md }]}>
            <View style={styles.menuHead}>
              <Text style={[type.h1, { color: colors.foreground, flex: 1 }]} numberOfLines={1}>{t('group.menu')}</Text>
              <IconButton icon="close" size={36} onPress={() => setMenuOpen(false)} accessibilityLabel={t('common.cancel')} />
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {restMenu.map((mi, i) => (
                <Pressable
                  key={mi.id}
                  onPress={() => {
                    haptics.light();
                    setMenuOpen(false);
                    setSheetItem(mi);
                  }}
                  style={[styles.menuRow, i < restMenu.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}
                >
                  <View style={[styles.menuImg, { backgroundColor: colors.surfaceAlt }]}>
                    <Image source={{ uri: sizedImage(mi.imageUrl, 56) }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={1}>{mi.name}</Text>
                    <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={1}>€{mi.price.toFixed(2)}  ·  {mi.category}</Text>
                  </View>
                  <View style={[styles.plus, { backgroundColor: colors.primaryLight }]}>
                    <Ionicons name="add" size={18} color={colors.primary} />
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {sheetItem && restaurant ? (
        <CustomizationSheet
          visible={!!sheetItem}
          item={sheetItem}
          restaurant={restaurant}
          addLabel={t('group.addToGroup')}
          onAdd={(mods, notes, qty) => addToGroup(sheetItem, mods, notes, qty)}
          onClose={() => setSheetItem(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.sm, padding: space.xl },
  hero: { height: 210, margin: space.md, borderRadius: radius.xl, overflow: 'hidden', justifyContent: 'flex-end' },
  heroBody: { padding: space.md, gap: 6 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  liveDotWrap: { width: 10, height: 10, alignItems: 'center', justifyContent: 'center' },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22C55E' },
  livePulse: { position: 'absolute' },
  liveText: { color: '#fff', fontSize: 12, fontFamily: font.bold, letterSpacing: 0.3 },
  heroTitle: { color: '#fff', fontSize: 26, lineHeight: 30, fontFamily: font.extrabold, letterSpacing: -0.5 },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: 4 },
  codePill: { flex: 1, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 6 },
  codeLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 10, fontFamily: font.bold, textTransform: 'uppercase', letterSpacing: 0.6 },
  code: { color: '#fff', fontSize: 22, fontFamily: font.extrabold, letterSpacing: 4 },
  inviteBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff', height: 48, paddingHorizontal: 16, borderRadius: radius.pill },
  inviteText: { color: '#16161A', fontSize: 14, fontFamily: font.bold },
  faces: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, marginBottom: space.sm },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontFamily: font.extrabold },
  ordered: { marginHorizontal: space.md, marginBottom: space.sm, padding: space.md, borderRadius: radius.lg, gap: 6 },
  smallBtn: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: radius.pill, marginTop: 4 },
  smallBtnText: { color: '#fff', fontSize: 14, fontFamily: font.bold },
  emptyBox: { marginHorizontal: space.md, marginBottom: space.sm, padding: space.lg, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', gap: 6 },
  person: { marginHorizontal: space.md, marginBottom: space.sm, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.sm, gap: space.xs },
  personHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill },
  tagText: { fontSize: 10, fontFamily: font.bold, textTransform: 'uppercase', letterSpacing: 0.3 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: 4 },
  itemImg: { width: 44, height: 44, borderRadius: 10, overflow: 'hidden' },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, height: 34 },
  stepBtn: { width: 30, height: 34, alignItems: 'center', justifyContent: 'center' },
  qty: { minWidth: 16, textAlign: 'center', fontSize: 14, fontFamily: font.bold },
  qtyOnly: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  split: { marginHorizontal: space.md, marginTop: space.xs, padding: space.md, borderRadius: radius.lg, gap: 8 },
  splitHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  splitRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  splitDot: { width: 10, height: 10, borderRadius: 5 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.md, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth },
  footerRow: { flexDirection: 'row', gap: space.xs },
  addBtn: { height: 56, minWidth: 56, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: space.md },
  bigBtn: { height: 56, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg },
  bigBtnText: { color: '#fff', fontSize: 16, fontFamily: font.bold },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  menuSheet: { maxHeight: '80%', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: space.md, paddingTop: space.md },
  menuHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.xs },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
  menuImg: { width: 52, height: 52, borderRadius: 12, overflow: 'hidden' },
  plus: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
