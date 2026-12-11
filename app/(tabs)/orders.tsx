import React, { useState } from 'react';
import { View, Text, StyleSheet, SectionList, Pressable, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { sizedImage } from '@/lib/image';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { formatDateTime } from '@/lib/format';
import { orderStatusLook, isActiveOrder } from '@/lib/orderStatus';
import { useData, Order } from '@/context/DataContext';
import { useCart } from '@/context/CartContext';
import { haptics } from '@/lib/haptics';
import { formatWhen } from '@/hooks/useOpenStatus';
import { ReviewModal } from '@/components/ReviewModal';
import { useAuth } from '@/context/AuthContext';
import { PressableScale } from '@/components/ui/PressableScale';
import { font, radius, space, type, shadow } from '@/constants/theme';

function openOrder(id: string) {
  haptics.light();
  router.push({ pathname: '/orders/[id]', params: { id } });
}

/** Big card for orders still on their way, with a progress bar. */
function ActiveOrderCard({ order }: { order: Order }) {
  const colors = useColors();
  const { t } = usePreferences();
  const { restaurants } = useData();
  const restaurant = restaurants.find((r) => r.id === order.restaurantId);
  const look = orderStatusLook(order.status, colors);

  return (
    <PressableScale onPress={() => openOrder(order.id)} style={[styles.activeCard, { backgroundColor: colors.card, borderColor: colors.border }, shadow(colors.shadow, 2)]}>
      <View style={styles.row}>
        <View style={[styles.thumb, { backgroundColor: colors.surfaceAlt }]}>
          {restaurant && <Image source={{ uri: sizedImage(restaurant.imageUrl, 56) }} style={StyleSheet.absoluteFill} contentFit="cover" />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={1}>{restaurant?.name ?? t('restaurant.notFound')}</Text>
          <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={1}>{order.items.join(' · ')}</Text>
        </View>
        <Text style={[type.bodyBold, { color: colors.foreground }]}>€{order.total.toFixed(2)}</Text>
      </View>

      <View style={styles.statusRow}>
        <View style={[styles.badge, { backgroundColor: look.bg }]}>
          <Ionicons name={look.icon} size={13} color={look.color} />
          <Text style={[styles.badgeText, { color: look.color }]}>{t(look.labelKey)}</Text>
        </View>
        {order.scheduledFor ? (
          <Text style={[type.smallBold, { color: colors.primary }]}>{t('hours.scheduledFor', { when: formatWhen(order.scheduledFor, t) })}</Text>
        ) : restaurant ? (
          <Text style={[type.small, { color: colors.mutedForeground }]}>{restaurant.deliveryTime}</Text>
        ) : null}
      </View>
      <View style={styles.progress}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[styles.progressSeg, { backgroundColor: i <= look.step ? look.color : colors.surfaceAlt }]} />
        ))}
      </View>

      <View style={[styles.trackBtn, { backgroundColor: colors.foreground }]}>
        <Text style={[type.smallBold, { color: colors.background }]}>{t('orders.track')}</Text>
        <Ionicons name="arrow-forward" size={15} color={colors.background} />
      </View>
    </PressableScale>
  );
}

/** Compact row for delivered and cancelled orders. */
function PastOrderRow({ order, onReview, last }: { order: Order; onReview: (o: Order) => void; last: boolean }) {
  const colors = useColors();
  const { t, language } = usePreferences();
  const { restaurants, menuItems } = useData();
  const { reorderItems } = useCart();
  const restaurant = restaurants.find((r) => r.id === order.restaurantId);
  const look = orderStatusLook(order.status, colors);
  const canReview = order.status === 'delivered' && !order.reviewed;

  const reorder = () => {
    haptics.medium();
    const rebuilt = (order.itemsRaw ?? [])
      .map((raw) => {
        const menuItem = menuItems.find((m) => m.id === raw.menuItemId);
        return menuItem
          ? { menuItem, quantity: raw.quantity, selectedModifiers: raw.selectedModifiers, specialInstructions: raw.specialInstructions }
          : null;
      })
      .filter(Boolean) as any[];
    if (restaurant && rebuilt.length > 0) {
      reorderItems(rebuilt, restaurant);
      router.push('/checkout');
    } else {
      router.push(`/restaurant/${order.restaurantId}`);
    }
  };

  return (
    <Pressable
      onPress={() => openOrder(order.id)}
      style={[styles.pastRow, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}
    >
      <View style={[styles.thumb, { backgroundColor: colors.surfaceAlt }]}>
        {restaurant && <Image source={{ uri: sizedImage(restaurant.imageUrl, 56) }} style={StyleSheet.absoluteFill} contentFit="cover" />}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={styles.row}>
          <Text style={[type.bodyBold, { color: colors.foreground, flex: 1 }]} numberOfLines={1}>{restaurant?.name ?? t('restaurant.notFound')}</Text>
          <Text style={[type.bodyBold, { color: colors.foreground }]}>€{order.total.toFixed(2)}</Text>
        </View>
        <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={1}>
          {formatDateTime(order.createdAt, order.date, t, language)}  ·  <Text style={{ color: look.color, fontFamily: font.semibold }}>{t(look.labelKey)}</Text>
        </Text>
        <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={1}>{order.items.join(' · ')}</Text>
        <View style={styles.pastActions}>
          {canReview && (
            <Pressable
              onPress={(e) => {
                e.stopPropagation?.();
                onReview(order);
              }}
              style={[styles.pill, { backgroundColor: colors.primaryLight }]}
              accessibilityRole="button"
            >
              <Ionicons name="star" size={13} color={colors.primary} />
              <Text style={[type.smallBold, { color: colors.primary }]}>{t('orders.leaveReview')}</Text>
            </Pressable>
          )}
          <Pressable
            onPress={(e) => {
              e.stopPropagation?.();
              reorder();
            }}
            style={[styles.pill, { backgroundColor: colors.surfaceAlt }]}
            accessibilityRole="button"
          >
            <Ionicons name="refresh" size={13} color={colors.foreground} />
            <Text style={[type.smallBold, { color: colors.foreground }]}>{t('orders.reorder')}</Text>
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

function EmptyState({ icon, title, text, cta, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; text: string; cta: string; onPress: () => void }) {
  const colors = useColors();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.primaryLight }]}>
        <Ionicons name={icon} size={34} color={colors.primary} />
      </View>
      <Text style={[type.h2, { color: colors.foreground, textAlign: 'center' }]}>{title}</Text>
      <Text style={[type.body, { color: colors.mutedForeground, textAlign: 'center' }]}>{text}</Text>
      <PressableScale onPress={onPress} style={[styles.cta, { backgroundColor: colors.primary }]} accessibilityRole="button">
        <Text style={styles.ctaText}>{cta}</Text>
      </PressableScale>
    </View>
  );
}

export default function OrdersScreen() {
  const colors = useColors();
  const { t } = usePreferences();
  const { orders, restaurants } = useData();
  const { isGuestMode } = useAuth();
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === 'web' ? 20 : insets.top + 8;
  const [reviewOrder, setReviewOrder] = useState<Order | null>(null);
  const reviewingRestaurant = reviewOrder ? restaurants.find((r) => r.id === reviewOrder.restaurantId) : null;

  const header = (
    <View style={[styles.header, { paddingTop: topPadding }]}>
      <Text style={[type.display, { color: colors.foreground }]}>{t('orders.title')}</Text>
    </View>
  );

  if (isGuestMode) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {header}
        <EmptyState
          icon="lock-closed-outline"
          title={t('orders.guestTitle')}
          text={t('orders.guestDesc')}
          cta={t('orders.guestBtn')}
          onPress={() => {
            haptics.medium();
            router.push('/auth');
          }}
        />
      </View>
    );
  }

  const active = orders.filter(isActiveOrder);
  const past = orders.filter((o) => !isActiveOrder(o));
  const sections = [
    ...(active.length ? [{ key: 'active', title: t('orders.active'), data: active }] : []),
    ...(past.length ? [{ key: 'past', title: t('orders.past'), data: past }] : []),
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <SectionList
        sections={sections}
        keyExtractor={(o) => o.id}
        ListHeaderComponent={header}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        renderSectionHeader={({ section }) => (
          <Text style={[type.label, styles.sectionTitle, { color: colors.mutedForeground }]}>{section.title}</Text>
        )}
        renderItem={({ item, section, index }) =>
          section.key === 'active' ? (
            <View style={{ paddingHorizontal: space.md, marginBottom: space.sm }}>
              <ActiveOrderCard order={item} />
            </View>
          ) : (
            <View style={{ paddingHorizontal: space.md }}>
              <PastOrderRow order={item} onReview={setReviewOrder} last={index === section.data.length - 1} />
            </View>
          )
        }
        ListEmptyComponent={
          <EmptyState
            icon="receipt-outline"
            title={t('orders.noOrders')}
            text={t('orders.orderHistoryEmpty')}
            cta={t('orders.browseRestaurants')}
            onPress={() => {
              haptics.medium();
              router.push('/');
            }}
          />
        }
      />

      {reviewOrder && reviewingRestaurant && (
        <ReviewModal
          visible={!!reviewOrder}
          onClose={() => setReviewOrder(null)}
          orderId={reviewOrder.id}
          restaurantId={reviewingRestaurant.id}
          restaurantName={reviewingRestaurant.name}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: space.md, paddingBottom: space.sm },
  sectionTitle: { paddingHorizontal: space.md, marginTop: space.lg, marginBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  thumb: { width: 52, height: 52, borderRadius: 14, overflow: 'hidden' },
  activeCard: { borderRadius: radius.xl, padding: space.md, gap: space.sm, borderWidth: StyleSheet.hairlineWidth },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  badgeText: { fontSize: 12, fontFamily: font.bold },
  progress: { flexDirection: 'row', gap: 4 },
  progressSeg: { flex: 1, height: 5, borderRadius: 3 },
  trackBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 44, borderRadius: radius.pill, marginTop: 4 },
  pastRow: { flexDirection: 'row', gap: space.sm, paddingVertical: space.md },
  pastActions: { flexDirection: 'row', gap: space.xs, marginTop: 6 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill },
  empty: { alignItems: 'center', paddingTop: 72, gap: space.sm, paddingHorizontal: space.xxl },
  emptyIcon: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: space.xs },
  cta: { marginTop: space.sm, paddingHorizontal: space.xl, height: 50, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: '#fff', fontSize: 15, fontFamily: font.bold },
});
