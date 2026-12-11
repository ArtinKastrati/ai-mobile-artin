import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, FlatList, Platform, StyleSheet } from 'react-native';
import { Alert } from '@/lib/alert';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { sizedImage } from '@/lib/image';
import { formatDateTime, priceRangeLabel } from '@/lib/format';
import { useColors } from '@/hooks/useColors';
import { useAuth, Profile, UserRole } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { usePreferences } from '@/context/PreferencesContext';
import { haptics } from '@/lib/haptics';
import { useData, Order, mapDbOrder } from '@/context/DataContext';
import { Restaurant, MenuItem } from '@/data/mockData';
import { orderStatusLook, isActiveOrder } from '@/lib/orderStatus';
import { useNotification } from '@/context/NotificationContext';
import { IconButton } from '@/components/ui/IconButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { font, radius, space, type } from '@/constants/theme';
import { formatWhen } from '@/hooks/useOpenStatus';
import { PushSettingRow } from '@/components/PushSettingRow';
import { HoursFormModal } from '@/components/admin/HoursFormModal';
import { FoodFormModal } from '@/components/admin/FoodFormModal';
import { RestaurantFormModal } from '@/components/admin/RestaurantFormModal';
import { UserRoleModal } from '@/components/admin/UserRoleModal';
import { goBack } from '@/lib/navigation';
import { StatsView } from '@/components/admin/StatsView';
import { startPreparing, markFoodReady } from '@/lib/drivers';
import { minutesUntilReady } from '@/lib/delivery';
import { useNow } from '@/hooks/useNow';

type Tab = 'orders' | 'stats' | 'foods' | 'restaurants' | 'users';

export default function AdminScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { role, session, profile, loading: authLoading } = useAuth();
  const { t, language } = usePreferences();
  const {
    restaurants,
    menuItems,
    orders,
    addMenuItem,
    updateMenuItem,
    setOpeningHours,
    deleteMenuItem,
    addRestaurant,
    updateRestaurant,
    deleteRestaurant,
    updateOrderStatus,
    simulatedRole,
    simulatedRestaurantId,
    isLoading: dataLoading,
  } = useData();

  const activeRole = session ? (profile?.role || role || 'client') : simulatedRole;
  const activeRestaurantId = session ? (profile?.restaurant_id || null) : simulatedRestaurantId;

  const isSuperAdmin = activeRole === 'admin';
  const isRestAdmin = activeRole === 'restaurant_admin';
  const isEmployee = activeRole === 'employee';

  const topPadding = Platform.OS === 'web' ? 12 : insets.top;
  const { showNotification } = useNotification();
  const [orderFilter, setOrderFilter] = useState<'all' | 'active' | 'done'>('active');
  const getRoleLabel = (userRole?: UserRole | null, short = false) => {
    if (userRole === 'admin') return t('admin.roleSuperAdmin');
    if (userRole === 'restaurant_admin') return short ? t('admin.roleRestAdmin') : t('admin.roleRestaurantAdmin');
    if (userRole === 'employee') return t('admin.roleEmployee');
    if (userRole === 'driver') return t('driver.roleName');
    return t('admin.roleClient');
  };

  const [activeTab, setActiveTab] = useState<Tab>('orders');
  const [users, setUsers] = useState<Profile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Forms: which one is open, and the item being edited (null = adding new)
  const [foodModalVisible, setFoodModalVisible] = useState(false);
  const [restaurantModalVisible, setRestaurantModalVisible] = useState(false);
  const [userModalVisible, setUserModalVisible] = useState(false);
  const [editingFood, setEditingFood] = useState<MenuItem | null>(null);
  const [hoursFor, setHoursFor] = useState<string | null>(null);
  const hoursRestaurant = hoursFor ? restaurants.find((r) => r.id === hoursFor) : undefined;
  const [editingRestaurant, setEditingRestaurant] = useState<Restaurant | null>(null);
  const [editingUser, setEditingUser] = useState<Profile | null>(null);

  // Restaurant managers can only manage their own restaurant's menu
  const lockedRestaurantId = isRestAdmin ? activeRestaurantId : null;

  useEffect(() => {
    // Wait until the user's role is known; otherwise opening /admin directly
    // (or refreshing) briefly sees "client" and redirects away.
    if (authLoading || dataLoading) return;
    if (activeRole === 'client' || !activeRole) {
      router.replace('/(tabs)/profile');
      return;
    }
    if (activeRole === 'driver') {
      router.replace('/driver' as any);
      return;
    }
    if (isSuperAdmin) {
      fetchUsers();
    }
    if (isSuperAdmin || isRestAdmin || isEmployee) {
      fetchAllOrders();
    }
  }, [activeRole, isSuperAdmin, isRestAdmin, isEmployee, authLoading, dataLoading]);

  // Adjust active tab based on permissions when role changes
  useEffect(() => {
    if (isEmployee) {
      setActiveTab('orders');
    } else if (isRestAdmin && (activeTab === 'restaurants' || activeTab === 'users')) {
      setActiveTab('orders');
    }
  }, [activeRole, isEmployee, isRestAdmin, activeTab]);

  const fetchUsers = async () => {
    if (!session) {
      // Mock users for local/demo mode
      setUsers([
        { id: 'u1', full_name: 'Demo Admin', email: 'admin@example.com', role: 'admin', created_at: '' },
        { id: 'u2', full_name: 'John Owner', email: 'john@gmail.com', role: 'restaurant_admin', restaurant_id: '1', created_at: '' },
        { id: 'u3', full_name: 'Jane Chef', email: 'jane@yahoo.com', role: 'employee', restaurant_id: '1', created_at: '' },
        { id: 'u4', full_name: 'Guest Client', email: 'client@gmail.com', role: 'client', created_at: '' },
      ]);
      setLoadingUsers(false);
      return;
    }

    setLoadingUsers(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) setUsers(data as Profile[]);
    } catch (e) {
      console.error('Error loading profiles', e);
    } finally {
      setLoadingUsers(false);
    }
  };

  const fetchAllOrders = async () => {
    setLoadingOrders(true);
    try {
      let query = supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false });

      if (!isSuperAdmin && activeRestaurantId) {
        query = query.eq('restaurant_id', activeRestaurantId);
      }

      const { data, error } = await query;
      if (!error && data) {
        setAllOrders(data.map(mapDbOrder));
      }
    } catch (e) {
      console.error('Error fetching all orders', e);
    } finally {
      setLoadingOrders(false);
    }
  };

  // New orders and status changes arrive live (Supabase Realtime; RLS limits
  // restaurant staff to their own restaurant's orders).
  useEffect(() => {
    if (!session || !(isSuperAdmin || isRestAdmin || isEmployee)) return;
    const channel = supabase
      .channel(`admin-orders-${activeRestaurantId ?? 'all'}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          ...(isSuperAdmin || !activeRestaurantId ? {} : { filter: `restaurant_id=eq.${activeRestaurantId}` }),
        },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            haptics.notificationSuccess();
            showNotification(t('admin.newOrderTitle'), t('admin.newOrderBody'));
          }
          fetchAllOrders();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, isSuperAdmin, isRestAdmin, isEmployee, activeRestaurantId]);

  const openManageUser = (u: Profile) => {
    haptics.light();
    setEditingUser(u);
    setUserModalVisible(true);
  };

  const handleUserSave = async (role: UserRole, restId: string | null) => {
    if (!editingUser) return;
    setUserModalVisible(false);

    if (!session) {
      // Demo mode (dev only): update the local list
      setUsers(users.map(u => u.id === editingUser.id ? { ...u, role, restaurant_id: restId } : u));
      return;
    }

    try {
      const { error } = await supabase
        .from('profiles')
        .update({ role, restaurant_id: restId })
        .eq('id', editingUser.id);
      if (error) {
        Alert.alert(t('common.error'), error.message);
      } else {
        fetchUsers();
      }
    } catch (e) {
      console.error('Error updating user role', e);
    }
  };

  // Display Lists — admin fetches all orders from Supabase directly
  const displayOrders = useMemo(() => {
    if (allOrders.length > 0) return allOrders;
    // Fallback to DataContext orders (user's own) when Supabase fetch hasn't run yet
    if (isSuperAdmin) return orders;
    return orders.filter(o => o.restaurantId === activeRestaurantId);
  }, [allOrders, orders, isSuperAdmin, activeRestaurantId]);

  const displayFoods = useMemo(() => {
    if (isSuperAdmin) return menuItems;
    return menuItems.filter(item => item.restaurantId === activeRestaurantId);
  }, [menuItems, isSuperAdmin, activeRestaurantId]);

  // Stats Calculations
  const stats = useMemo(() => {
    const src = allOrders.length > 0 ? allOrders : (isSuperAdmin ? orders : orders.filter(o => o.restaurantId === activeRestaurantId));
    const revenue = src.reduce((sum, o) => o.status === 'delivered' ? sum + o.total : sum, 0);
    const active = src.filter(o => o.status !== 'delivered' && o.status !== 'cancelled').length;
    return {
      revenue: `€${revenue.toFixed(2)}`,
      activeOrders: String(active),
      totalRestaurants: isSuperAdmin ? String(restaurants.length) : '1',
    };
  }, [allOrders, orders, restaurants, isSuperAdmin, activeRestaurantId]);

  // Handle Order Status Changer
  const changeStatusFor = async (orderId: string, status: Order['status']) => {
    const { error } = await updateOrderStatus(orderId, status);
    if (!error) {
      setAllOrders(prev => prev.map(o => o.id === orderId ? { ...o, status } : o));
    }
  };

  const handleOrderStatusPress = (orderId: string, currentStatus: Order['status']) => {
    haptics.medium();
    const changeStatus = (status: Order['status']) => changeStatusFor(orderId, status);
    Alert.alert(
      t('admin.changeStatus'),
      undefined,
      [
        { text: t('orders.statusPending'), onPress: () => changeStatus('pending') },
        { text: t('orders.statusPreparing'), onPress: () => changeStatus('preparing') },
        { text: t('orders.statusDelivering'), onPress: () => changeStatus('on_the_way') },
        { text: t('orders.statusCompleted'), onPress: () => changeStatus('delivered') },
        { text: t('orders.statusCancelled'), onPress: () => changeStatus('cancelled'), style: 'destructive' },
        { text: t('common.cancel'), style: 'cancel' },
      ]
    );
  };

  // Dish form
  const openAddFood = () => {
    haptics.light();
    setEditingFood(null);
    setFoodModalVisible(true);
  };

  const openEditFood = (item: MenuItem) => {
    haptics.light();
    setEditingFood(item);
    setFoodModalVisible(true);
  };

  const handleFoodSave = (dish: Omit<MenuItem, 'id'>, id?: string) => {
    // keep fields the form doesn't edit (like sold out)
    if (id) updateMenuItem({ ...(editingFood ?? {}), ...dish, id } as MenuItem);
    else addMenuItem(dish);
    setFoodModalVisible(false);
  };

  const toggleSoldOut = (item: MenuItem) => {
    haptics.medium();
    updateMenuItem({ ...item, isAvailable: item.isAvailable === false });
  };

  // Delete Food item
  const handleFoodDelete = (id: string) => {
    haptics.medium();
    Alert.alert(
      t('profile.signOutConfirmTitle'),
      t('admin.deleteFoodConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('admin.delete'), style: 'destructive', onPress: () => { haptics.heavy(); deleteMenuItem(id); } }
      ]
    );
  };

  // Restaurant form
  const openAddRest = () => {
    haptics.light();
    setEditingRestaurant(null);
    setRestaurantModalVisible(true);
  };

  const openEditRest = (rest: Restaurant) => {
    haptics.light();
    setEditingRestaurant(rest);
    setRestaurantModalVisible(true);
  };

  const handleRestSave = (rest: Omit<Restaurant, 'id'>, id?: string) => {
    if (id) updateRestaurant({ ...rest, id });
    else addRestaurant(rest);
    setRestaurantModalVisible(false);
  };

  // Delete Restaurant
  const handleRestDelete = (id: string) => {
    haptics.medium();
    Alert.alert(
      t('profile.signOutConfirmTitle'),
      t('admin.deleteRestaurantConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('admin.delete'), style: 'destructive', onPress: () => { haptics.heavy(); deleteRestaurant(id); } }
      ]
    );
  };


  // ── Pieces ──────────────────────────────────────────────────────────────
  // The kitchen's next step. With a driver on the order, the driver takes it from
  // "food ready" onwards; without one, the restaurant delivers itself.
  type Next = { label: string; icon: any; run: () => void; tone?: 'success' };
  const kitchenRun = async (action: () => Promise<{ errorKey: string | null }>) => {
    const { errorKey } = await action();
    if (errorKey) {
      haptics.notificationError();
      Alert.alert(t('common.error'), t(errorKey));
    } else haptics.notificationSuccess();
    fetchAllOrders();
  };
  const askPrepTime = (o: Order) =>
    Alert.alert(t('kitchen.prepTitle'), t('kitchen.prepBody'), [
      ...[10, 15, 20, 30, 45].map((m) => ({ text: t('kitchen.minutes', { n: m }), onPress: () => kitchenRun(() => startPreparing(o.id, m)) })),
      { text: t('common.cancel'), style: 'cancel' as const },
    ]);
  const nextStep = (o: Order): Next | null => {
    if (o.status === 'pending') return { label: t('admin.nextPreparing'), icon: 'restaurant-outline', run: () => askPrepTime(o) };
    if (o.status === 'preparing' && !o.foodReadyAt)
      return { label: t('kitchen.foodReady'), icon: 'bag-check-outline', run: () => kitchenRun(() => markFoodReady(o.id)), tone: 'success' };
    if (o.status === 'preparing' && !o.driverId) return { label: t('admin.nextOnTheWay'), icon: 'bicycle-outline', run: () => changeStatusFor(o.id, 'on_the_way') };
    if (o.status === 'on_the_way' && !o.driverId) return { label: t('admin.nextDelivered'), icon: 'checkmark-done-outline', run: () => changeStatusFor(o.id, 'delivered') };
    return null;
  };
  const now = useNow();

  const filteredOrders = displayOrders.filter((o) =>
    orderFilter === 'all' ? true : orderFilter === 'active' ? isActiveOrder(o) : !isActiveOrder(o)
  );
  const activeCount = displayOrders.filter(isActiveOrder).length;

  const Empty = ({ icon, text }: { icon: any; text: string }) => (
    <View style={s.empty}>
      <View style={[s.emptyIcon, { backgroundColor: colors.surfaceAlt }]}>
        <Ionicons name={icon} size={28} color={colors.muted} />
      </View>
      <Text style={[type.body, { color: colors.mutedForeground, textAlign: 'center' }]}>{text}</Text>
    </View>
  );

  const AddButton = ({ label, onPress }: { label: string; onPress: () => void }) => (
    <PressableScale onPress={onPress} style={[s.addBtn, { backgroundColor: colors.foreground }]} accessibilityRole="button">
      <Ionicons name="add" size={20} color={colors.background} />
      <Text style={[type.bodyBold, { color: colors.background }]}>{label}</Text>
    </PressableScale>
  );

  const RowActions = ({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) => (
    <View style={s.rowActions}>
      <IconButton icon="create-outline" size={36} onPress={onEdit} accessibilityLabel={t('admin.manage')} />
      <IconButton icon="trash-outline" size={36} iconColor={colors.error} onPress={onDelete} accessibilityLabel={t('admin.delete')} />
    </View>
  );

  // ── Tabs ────────────────────────────────────────────────────────────────
  const renderOrders = () => (
    <FlatList
      data={filteredOrders}
      keyExtractor={(o) => o.id}
      contentContainerStyle={s.list}
      showsVerticalScrollIndicator={false}
      onRefresh={fetchAllOrders}
      refreshing={loadingOrders}
      ListHeaderComponent={
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterRow}>
          {([
            ['active', `${t('admin.filterActive')} · ${activeCount}`],
            ['done', t('admin.filterDone')],
            ['all', t('admin.filterAll')],
          ] as const).map(([key, label]) => {
            const on = orderFilter === key;
            return (
              <Pressable
                key={key}
                onPress={() => { haptics.selection(); setOrderFilter(key); }}
                style={[s.filterChip, { backgroundColor: on ? colors.foreground : colors.surfaceAlt }]}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <Text style={[type.smallBold, { color: on ? colors.background : colors.foreground }]}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      }
      renderItem={({ item }) => {
        const rest = restaurants.find((r) => r.id === item.restaurantId);
        const look = orderStatusLook(item.status, colors);
        const next = nextStep(item);
        const readyIn = item.status === 'preparing' ? minutesUntilReady(item, now.getTime()) : null;
        return (
          <View style={[s.card, { borderColor: isActiveOrder(item) ? look.color + '55' : colors.border, backgroundColor: colors.card }]}>
            <View style={s.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={1}>
                  {isSuperAdmin ? rest?.name || t('restaurant.notFound') : `#${item.id.slice(-6).toUpperCase()}`}
                </Text>
                <Text style={[type.caption, { color: colors.mutedForeground }]}>
                  {formatDateTime(item.createdAt, item.date, t, language)}{isSuperAdmin ? `  ·  #${item.id.slice(-6).toUpperCase()}` : ''}
                </Text>
              </View>
              <View style={[s.badge, { backgroundColor: look.bg }]}>
                <Ionicons name={look.icon} size={12} color={look.color} />
                <Text style={[s.badgeText, { color: look.color }]}>{t(look.labelKey)}</Text>
              </View>
            </View>

            {item.scheduledFor ? (
              <View style={[s.address, { backgroundColor: colors.primaryLight, flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                <Ionicons name="calendar" size={14} color={colors.primary} />
                <Text style={[type.smallBold, { color: colors.primary }]}>{t('hours.scheduledFor', { when: formatWhen(item.scheduledFor, t) })}</Text>
              </View>
            ) : null}

            {isActiveOrder(item) || item.driverName ? (
              <View style={s.driverRow}>
                <Ionicons name="bicycle" size={14} color={item.driverName ? colors.foreground : colors.muted} />
                <Text style={[type.small, { color: item.driverName ? colors.foreground : colors.muted }]}>
                  {item.driverName ? t('driver.driverIs', { name: item.driverName }) : t('driver.noDriverYet')}
                </Text>
                {readyIn !== null ? (
                  <View style={[s.prepPill, { backgroundColor: item.foodReadyAt ? colors.successLight : readyIn === 0 ? colors.errorLight : colors.surfaceAlt }]}>
                    <Ionicons
                      name={item.foodReadyAt ? 'checkmark-circle' : 'timer-outline'}
                      size={13}
                      color={item.foodReadyAt ? colors.success : readyIn === 0 ? colors.error : colors.foreground}
                    />
                    <Text style={[s.prepText, { color: item.foodReadyAt ? colors.success : readyIn === 0 ? colors.error : colors.foreground }]}>
                      {item.foodReadyAt ? t('kitchen.readyDone') : readyIn === 0 ? t('kitchen.overdue') : t('kitchen.readyIn', { n: readyIn })}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            <View style={{ gap: 2 }}>
              {item.items.map((line, i) => (
                <Text key={i} style={[type.body, { color: colors.foreground }]}>{line}</Text>
              ))}
            </View>

            {(item.addressLabel || item.addressDetails) && (
              <View style={[s.address, { backgroundColor: colors.surfaceAlt }]}>
                <Ionicons name="location-outline" size={16} color={colors.mutedForeground} style={{ marginTop: 1 }} />
                <Text style={[type.small, { color: colors.mutedForeground, flex: 1 }]}>
                  {item.addressLabel ? `${item.addressLabel} · ` : ''}{item.addressDetails}
                </Text>
              </View>
            )}

            <View style={s.cardBottom}>
              <View style={{ flex: 1 }}>
                <Text style={[type.h3, { color: colors.foreground }]}>€{item.total.toFixed(2)}</Text>
                {item.paymentMethod ? <Text style={[type.caption, { color: colors.mutedForeground }]}>{item.paymentMethod}</Text> : null}
              </View>
              <IconButton
                icon="ellipsis-horizontal"
                size={40}
                onPress={() => handleOrderStatusPress(item.id, item.status)}
                accessibilityLabel={t('admin.changeStatus')}
              />
              {next && (
                <PressableScale
                  onPress={() => {
                    haptics.medium();
                    next.run();
                  }}
                  style={[s.nextBtn, { backgroundColor: next.tone === 'success' ? colors.success : colors.primary }]}
                  accessibilityRole="button"
                >
                  <Ionicons name={next.icon} size={16} color="#fff" />
                  <Text style={s.nextText}>{next.label}</Text>
                </PressableScale>
              )}
            </View>
          </View>
        );
      }}
      ListEmptyComponent={<Empty icon="receipt-outline" text={t('admin.noOrders')} />}
    />
  );

  const renderFoods = () => (
    <FlatList
      data={displayFoods}
      keyExtractor={(item) => item.id}
      contentContainerStyle={s.list}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={<AddButton label={t('admin.addFoodItem')} onPress={openAddFood} />}
      renderItem={({ item, index }) => {
        const rest = restaurants.find((r) => r.id === item.restaurantId);
        return (
          <View style={[s.row, index < displayFoods.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
            <View style={[s.thumb, { backgroundColor: colors.surfaceAlt }]}>
              <Image source={{ uri: sizedImage(item.imageUrl, 56) }} style={StyleSheet.absoluteFill} contentFit="cover" />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={1}>{item.name}</Text>
              <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={1}>
                €{item.price.toFixed(2)}  ·  {item.category}{isSuperAdmin ? `  ·  ${rest?.name || t('admin.unknown')}` : ''}
              </Text>
              {item.popular ? (
                <View style={[s.miniTag, { backgroundColor: colors.primaryLight }]}>
                  <Ionicons name="flame" size={10} color={colors.primary} />
                  <Text style={[s.miniTagText, { color: colors.primary }]}>{t('restaurant.popular')}</Text>
                </View>
              ) : null}
            </View>
            <Pressable
              onPress={() => toggleSoldOut(item)}
              accessibilityRole="switch"
              accessibilityState={{ checked: item.isAvailable !== false }}
              accessibilityLabel={`${item.name}: ${item.isAvailable === false ? t('restaurant.soldOut') : t('admin.available')}`}
              style={[
                s.stockPill,
                item.isAvailable === false
                  ? { backgroundColor: colors.surfaceAlt }
                  : { backgroundColor: colors.successLight },
              ]}
            >
              <View style={[s.stockDot, { backgroundColor: item.isAvailable === false ? colors.mutedForeground : colors.success }]} />
              <Text style={[s.stockText, { color: item.isAvailable === false ? colors.mutedForeground : colors.success }]}>
                {item.isAvailable === false ? t('restaurant.soldOut') : t('admin.available')}
              </Text>
            </Pressable>
            <RowActions onEdit={() => openEditFood(item)} onDelete={() => handleFoodDelete(item.id)} />
          </View>
        );
      }}
      ListEmptyComponent={<Empty icon="fast-food-outline" text={t('admin.noFoodItems')} />}
    />
  );

  const renderRestaurants = () => (
    <FlatList
      data={restaurants}
      keyExtractor={(item) => item.id}
      contentContainerStyle={s.list}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={<AddButton label={t('admin.addRestaurant')} onPress={openAddRest} />}
      renderItem={({ item, index }) => (
        <View style={[s.row, index < restaurants.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
          <View style={[s.thumb, { backgroundColor: colors.surfaceAlt }]}>
            <Image source={{ uri: sizedImage(item.imageUrl, 56) }} style={StyleSheet.absoluteFill} contentFit="cover" />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={1}>{item.name}</Text>
            <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={1}>
              {item.cuisine}  ·  {priceRangeLabel(item.priceRange)}
            </Text>
            <Text style={[type.caption, { color: colors.muted }]} numberOfLines={1}>
              {t('admin.feeAndMin', { fee: '€' + item.deliveryFee.toFixed(2), min: '€' + item.minOrder.toFixed(2) })}
            </Text>
          </View>
          <IconButton icon="time-outline" size={34} onPress={() => { haptics.light(); setHoursFor(item.id); }} accessibilityLabel={`${t('hours.title')} · ${item.name}`} />
          <RowActions onEdit={() => openEditRest(item)} onDelete={() => handleRestDelete(item.id)} />
        </View>
      )}
      ListEmptyComponent={<Empty icon="restaurant-outline" text={t('admin.noRestaurants')} />}
    />
  );

  const roleTone = (r?: UserRole | null) =>
    r === 'admin' ? colors.info : r === 'restaurant_admin' || r === 'driver' ? colors.primary : r === 'employee' ? colors.success : colors.mutedForeground;

  const renderUsers = () =>
    loadingUsers ? (
      <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
    ) : (
      <FlatList
        data={users}
        keyExtractor={(u) => u.id}
        contentContainerStyle={s.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item: u, index }) => {
          const tone = roleTone(u.role);
          return (
            <Pressable
              onPress={() => openManageUser(u)}
              style={[s.row, index < users.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}
              accessibilityRole="button"
            >
              <View style={[s.avatar, { backgroundColor: tone + '22' }]}>
                <Text style={[s.avatarText, { color: tone }]}>{(u.full_name ?? u.email ?? '?').charAt(0).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={1}>{u.full_name ?? t('admin.noName')}</Text>
                <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={1}>{u.email ?? '—'}</Text>
                <View style={s.userMeta}>
                  <View style={[s.miniTag, { backgroundColor: tone + '1F' }]}>
                    <Text style={[s.miniTagText, { color: tone }]}>{getRoleLabel(u.role, true)}</Text>
                  </View>
                  {u.restaurant_id ? (
                    <Text style={[type.caption, { color: colors.muted }]} numberOfLines={1}>
                      {restaurants.find((r) => r.id === u.restaurant_id)?.name || `ID: ${u.restaurant_id}`}
                    </Text>
                  ) : null}
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Pressable>
          );
        }}
        ListEmptyComponent={<Empty icon="people-outline" text={t('admin.noUsers')} />}
      />
    );

  const tabs: { key: Tab; label: string; show: boolean }[] = [
    { key: 'orders', label: t('admin.orders'), show: true },
    { key: 'stats', label: t('admin.stats'), show: !isEmployee },
    { key: 'foods', label: t('admin.foods'), show: !isEmployee },
    { key: 'restaurants', label: t('admin.restaurants'), show: isSuperAdmin },
    { key: 'users', label: t('admin.users'), show: isSuperAdmin },
  ];

  const restName = activeRestaurantId ? restaurants.find((r) => r.id === activeRestaurantId)?.name : null;

  return (
    <View style={[s.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[s.header, { paddingTop: topPadding + 8 }]}>
        <IconButton icon="arrow-back" size={38} onPress={() => { haptics.light(); goBack('/profile'); }} accessibilityLabel={t('common.back')} />
        <View style={{ flex: 1 }}>
          <Text style={[type.h2, { color: colors.foreground }]} numberOfLines={1}>
            {isSuperAdmin ? t('profile.adminDashboard') : isRestAdmin ? t('profile.restaurantManager') : t('profile.employeePortal')}
          </Text>
          <View style={s.liveRow}>
            <View style={[s.liveDot, { backgroundColor: session ? colors.success : colors.warning }]} />
            <Text style={[type.caption, { color: colors.mutedForeground }]} numberOfLines={1}>
              {!session ? t('admin.demoMode') : t('admin.liveMode')}
              {restName ? `  ·  ${restName}` : ''}
            </Text>
          </View>
        </View>
        {isRestAdmin && activeRestaurantId ? (
          <IconButton
            icon="time-outline"
            size={38}
            onPress={() => {
              haptics.light();
              setHoursFor(activeRestaurantId);
            }}
            accessibilityLabel={t('hours.title')}
          />
        ) : null}
        <IconButton
          icon="refresh"
          size={38}
          onPress={() => {
            haptics.light();
            if (activeTab === 'users') fetchUsers();
            else fetchAllOrders();
          }}
          accessibilityLabel="Refresh"
        />
      </View>

      {/* Stats */}
      {!isEmployee && activeTab !== 'stats' && (
        <View style={s.stats}>
          <View style={[s.stat, { backgroundColor: colors.foreground }]}>
            <Ionicons name="cash-outline" size={18} color={colors.background} />
            <Text style={[type.h2, { color: colors.background }]} numberOfLines={1}>{stats.revenue}</Text>
            <Text style={[type.caption, { color: colors.background, opacity: 0.7 }]} numberOfLines={1}>{t('admin.salesRevenue')}</Text>
          </View>
          <View style={[s.stat, { backgroundColor: colors.primaryLight }]}>
            <Ionicons name="flame-outline" size={18} color={colors.primary} />
            <Text style={[type.h2, { color: colors.foreground }]}>{stats.activeOrders}</Text>
            <Text style={[type.caption, { color: colors.mutedForeground }]} numberOfLines={1}>{t('admin.activeOrders')}</Text>
          </View>
          {isSuperAdmin && (
            <View style={[s.stat, { backgroundColor: colors.surfaceAlt }]}>
              <Ionicons name="storefront-outline" size={18} color={colors.foreground} />
              <Text style={[type.h2, { color: colors.foreground }]}>{stats.totalRestaurants}</Text>
              <Text style={[type.caption, { color: colors.mutedForeground }]} numberOfLines={1}>{t('admin.restaurants')}</Text>
            </View>
          )}
        </View>
      )}

      {/* Staff: get a ping for every new order */}
      {(isRestAdmin || isEmployee) && session ? (
        <View style={{ paddingHorizontal: space.md }}>
          <PushSettingRow label={t('push.staffAlerts')} hideWhenOn />
        </View>
      ) : null}

      {/* Tabs */}
      {!isEmployee && (
        <View style={[s.segment, { backgroundColor: colors.surfaceAlt }]}>
          {tabs.filter((x) => x.show).map((x) => {
            const on = activeTab === x.key;
            return (
              <Pressable
                key={x.key}
                onPress={() => { haptics.selection(); setActiveTab(x.key); }}
                style={[s.segmentBtn, on && [{ backgroundColor: colors.card }, s.segmentOn]]}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <Text style={[type.smallBold, { color: on ? colors.foreground : colors.mutedForeground }]} numberOfLines={1}>{x.label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <View style={{ flex: 1 }}>
        {activeTab === 'orders' && renderOrders()}
        {activeTab === 'stats' && !isEmployee && (
          <StatsView
            orders={displayOrders}
            menuItems={menuItems}
            restaurants={restaurants}
            canPickRestaurant={isSuperAdmin}
            restaurantId={activeRestaurantId}
            refreshing={loadingOrders}
            onRefresh={fetchAllOrders}
          />
        )}
        {activeTab === 'foods' && !isEmployee && renderFoods()}
        {activeTab === 'restaurants' && isSuperAdmin && renderRestaurants()}
        {activeTab === 'users' && isSuperAdmin && renderUsers()}
      </View>

      <HoursFormModal
        visible={!!hoursFor}
        restaurantName={hoursRestaurant?.name ?? ''}
        hours={hoursRestaurant?.openingHours}
        onClose={() => setHoursFor(null)}
        onSave={async (hours) => {
          if (!hoursFor) return;
          const { error } = await setOpeningHours(hoursFor, hours);
          if (error) Alert.alert(t('common.error'), error);
          else {
            haptics.notificationSuccess();
            setHoursFor(null);
          }
        }}
      />
      <FoodFormModal
        visible={foodModalVisible}
        item={editingFood}
        restaurants={restaurants}
        lockedRestaurantId={lockedRestaurantId}
        onClose={() => setFoodModalVisible(false)}
        onSave={handleFoodSave}
      />
      <RestaurantFormModal
        visible={restaurantModalVisible}
        restaurant={editingRestaurant}
        onClose={() => setRestaurantModalVisible(false)}
        onSave={handleRestSave}
      />
      <UserRoleModal
        visible={userModalVisible}
        user={editingUser}
        restaurants={restaurants}
        onClose={() => setUserModalVisible(false)}
        onSave={handleUserSave}
      />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingBottom: space.sm },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  stats: { flexDirection: 'row', gap: space.xs, paddingHorizontal: space.md, paddingBottom: space.sm },
  stat: { flex: 1, padding: space.sm, borderRadius: radius.lg, gap: 2 },
  segment: { flexDirection: 'row', marginHorizontal: space.md, padding: 4, borderRadius: radius.pill, marginBottom: space.xs },
  segmentBtn: { flex: 1, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  segmentOn: { boxShadow: '0px 1px 4px rgba(0,0,0,0.12)' } as any,
  list: { paddingHorizontal: space.md, paddingBottom: 60, paddingTop: space.xs },
  filterRow: { gap: space.xs, paddingBottom: space.sm, paddingTop: 4 },
  filterChip: { paddingHorizontal: 14, height: 34, borderRadius: radius.pill, justifyContent: 'center' },
  card: { borderRadius: radius.xl, borderWidth: 1.5, padding: space.md, gap: space.sm, marginBottom: space.sm },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill },
  badgeText: { fontSize: 11, fontFamily: font.bold },
  address: { flexDirection: 'row', gap: 6, padding: space.sm, borderRadius: radius.md },
  driverRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  prepPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, height: 24, borderRadius: radius.pill, marginLeft: 'auto' },
  prepText: { fontSize: 12, fontFamily: font.bold },
  cardBottom: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  nextBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: radius.pill },
  nextText: { color: '#fff', fontSize: 14, fontFamily: font.bold },
  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 48, borderRadius: radius.pill, marginBottom: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
  thumb: { width: 52, height: 52, borderRadius: 12, overflow: 'hidden' },
  rowActions: { flexDirection: 'row', gap: 6 },
  miniTag: { flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: 'flex-start', paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill, marginTop: 2 },
  miniTagText: { fontSize: 10, fontFamily: font.bold, textTransform: 'uppercase', letterSpacing: 0.3 },
  stockPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, height: 28, borderRadius: radius.pill },
  stockDot: { width: 7, height: 7, borderRadius: 4 },
  stockText: { fontSize: 11, fontFamily: font.bold },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18, fontFamily: font.bold },
  userMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  empty: { alignItems: 'center', paddingTop: 60, gap: space.sm, paddingHorizontal: space.xl },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});
