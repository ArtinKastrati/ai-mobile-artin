import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  FlatList,
  Platform,
} from 'react-native';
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
import { useData, Order } from '@/context/DataContext';
import { Restaurant, MenuItem } from '@/data/mockData';
import { adminStyles as styles } from '@/components/admin/styles';
import { FoodFormModal } from '@/components/admin/FoodFormModal';
import { RestaurantFormModal } from '@/components/admin/RestaurantFormModal';
import { UserRoleModal } from '@/components/admin/UserRoleModal';
import { goBack } from '@/lib/navigation';

type Tab = 'orders' | 'foods' | 'restaurants' | 'users';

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

  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const getRoleLabel = (userRole?: UserRole | null, short = false) => {
    if (userRole === 'admin') return t('admin.roleSuperAdmin');
    if (userRole === 'restaurant_admin') return short ? t('admin.roleRestAdmin') : t('admin.roleRestaurantAdmin');
    if (userRole === 'employee') return t('admin.roleEmployee');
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
        setAllOrders(data.map((o: any) => ({
          id: o.id,
          restaurantId: o.restaurant_id,
          items: o.items ?? [],
          itemsRaw: o.items_raw ?? undefined,
          reviewed: o.reviewed ?? false,
          total: o.total,
          status: o.status,
          date: o.date,
          createdAt: o.created_at ?? undefined,
          addressLabel: o.address_label ?? undefined,
          addressDetails: o.address_details ?? undefined,
          discountApplied: o.discount_applied ?? undefined,
          promoCodeUsed: o.promo_code_used ?? undefined,
          paymentMethod: o.payment_method ?? undefined,
        })));
      }
    } catch (e) {
      console.error('Error fetching all orders', e);
    } finally {
      setLoadingOrders(false);
    }
  };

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
  const handleOrderStatusPress = (orderId: string, currentStatus: Order['status']) => {
    haptics.medium();
    const changeStatus = async (status: Order['status']) => {
      const { error } = await updateOrderStatus(orderId, status);
      if (!error) {
        setAllOrders(prev => prev.map(o => o.id === orderId ? { ...o, status } : o));
      }
    };
    Alert.alert(
      t('orders.status'),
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
    if (id) updateMenuItem({ ...dish, id });
    else addMenuItem(dish);
    setFoodModalVisible(false);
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

  // Render Functions
  const renderOrders = () => (
    <FlatList
      data={displayOrders}
      keyExtractor={(o) => o.id}
      contentContainerStyle={styles.list}
      showsVerticalScrollIndicator={false}
      onRefresh={fetchAllOrders}
      refreshing={loadingOrders}
      renderItem={({ item }) => {
        const rest = restaurants.find(r => r.id === item.restaurantId);
        const statusColors = {
          pending: '#FFB800',
          preparing: '#FF9500',
          on_the_way: '#FF6B35',
          delivered: '#34C759',
          cancelled: '#FF3B30',
        };
        const statusColor = statusColors[item.status] || '#FFB800';

        return (
          <TouchableOpacity
            key={item.id}
            onPress={() => handleOrderStatusPress(item.id, item.status)}
            activeOpacity={0.88}
            style={[styles.adminCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={styles.cardRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: colors.foreground }]}>{rest?.name || t('restaurant.notFound')}</Text>
                <Text style={[styles.cardSub, { color: colors.muted }]}>{formatDateTime(item.createdAt, item.date, t, language)}</Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: `${statusColor}18` }]}>
                <Text style={[styles.statusBadgeText, { color: statusColor }]}>{item.status.toUpperCase()}</Text>
              </View>
            </View>
            <Text style={[styles.cardItems, { color: colors.mutedForeground }]} numberOfLines={2}>
              {item.items.join(' · ')}
            </Text>
            <View style={[styles.cardFooter, { borderTopColor: colors.border }]}>
              <Text style={[styles.footerInfoText, { color: colors.muted }]}>{t('admin.tapToChangeStatus')}</Text>
              <Text style={[styles.footerPrice, { color: colors.foreground }]}>€{item.total.toFixed(2)}</Text>
            </View>
          </TouchableOpacity>
        );
      }}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Ionicons name="receipt-outline" size={48} color={colors.muted} />
          <Text style={[styles.emptyText, { color: colors.muted }]}>{t('admin.noOrders')}</Text>
        </View>
      }
    />
  );

  const renderFoods = () => {
    return (
      <View style={{ flex: 1 }}>
        <TouchableOpacity
          onPress={openAddFood}
          style={[styles.addButton, { backgroundColor: colors.primary }]}
        >
          <Ionicons name="add" size={20} color="#fff" />
          <Text style={styles.addButtonText}>{t('admin.addFoodItem')}</Text>
        </TouchableOpacity>
        <FlatList
          data={displayFoods}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.list, { paddingTop: 8 }]}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const rest = restaurants.find(r => r.id === item.restaurantId);
            return (
              <View style={[styles.adminCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.cardRow}>
                  <Image source={{ uri: sizedImage(item.imageUrl, 48) }} style={styles.itemImg} contentFit="cover" />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.cardTitle, { color: colors.foreground }]} numberOfLines={1}>{item.name}</Text>
                    <Text style={[styles.cardSub, { color: colors.primary }]} numberOfLines={1}>€{item.price.toFixed(2)}</Text>
                    <Text style={[styles.cardSub, { color: colors.muted }]} numberOfLines={1}>{rest?.name || t('admin.unknown')}</Text>
                  </View>
                  <View style={styles.actionButtons}>
                    <TouchableOpacity onPress={() => openEditFood(item)} style={styles.iconBtn}>
                      <Ionicons name="create-outline" size={20} color={colors.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleFoodDelete(item.id)} style={styles.iconBtn}>
                      <Ionicons name="trash-outline" size={20} color={colors.error} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="fast-food-outline" size={48} color={colors.muted} />
              <Text style={[styles.emptyText, { color: colors.muted }]}>{t('admin.noFoodItems')}</Text>
            </View>
          }
        />
      </View>
    );
  };

  const renderRestaurants = () => {
    return (
      <View style={{ flex: 1 }}>
        <TouchableOpacity
          onPress={openAddRest}
          style={[styles.addButton, { backgroundColor: '#7C3AED' }]}
        >
          <Ionicons name="add" size={20} color="#fff" />
          <Text style={styles.addButtonText}>{t('admin.addRestaurant')}</Text>
        </TouchableOpacity>
        <FlatList
          data={restaurants}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.list, { paddingTop: 8 }]}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <View style={[styles.adminCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.cardRow}>
                <Image source={{ uri: sizedImage(item.imageUrl, 48) }} style={styles.itemImg} contentFit="cover" />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.cardTitle, { color: colors.foreground }]} numberOfLines={1}>{item.name}</Text>
                  <Text style={[styles.cardSub, { color: colors.muted }]} numberOfLines={1}>{item.cuisine} · {priceRangeLabel(item.priceRange)}</Text>
                  <Text style={[styles.cardSub, { color: colors.muted }]} numberOfLines={1}>{t('admin.feeAndMin', { fee: '€' + item.deliveryFee.toFixed(2), min: '€' + item.minOrder.toFixed(2) })}</Text>
                </View>
                <View style={styles.actionButtons}>
                  <TouchableOpacity onPress={() => openEditRest(item)} style={styles.iconBtn}>
                    <Ionicons name="create-outline" size={20} color="#7C3AED" />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleRestDelete(item.id)} style={styles.iconBtn}>
                    <Ionicons name="trash-outline" size={20} color={colors.error} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="restaurant-outline" size={48} color={colors.muted} />
              <Text style={[styles.emptyText, { color: colors.muted }]}>{t('admin.noRestaurants')}</Text>
            </View>
          }
        />
      </View>
    );
  };

  const renderUsers = () => (
    <View style={{ flex: 1 }}>
      {loadingUsers ? (
        <ActivityIndicator color="#7C3AED" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={users}
          keyExtractor={(u) => u.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({ item: u }) => {
            const roleColorMap = {
              admin: '#7C3AED',
              restaurant_admin: '#FF9500',
              employee: '#34C759',
              client: colors.primary,
            };
            const roleColor = roleColorMap[u.role] || colors.primary;
            const roleLabel = getRoleLabel(u.role, true);

            return (
              <View key={u.id} style={[styles.userCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={[styles.userAvatar, { backgroundColor: roleColor }]}>
                  <Text style={styles.userAvatarText}>
                    {(u.full_name ?? u.email ?? '?').charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.userInfo}>
                  <Text style={[styles.userName, { color: colors.foreground }]}>
                    {u.full_name ?? t('admin.noName')}
                  </Text>
                  <Text style={[styles.userEmail, { color: colors.muted }]}>{u.email ?? '—'}</Text>
                  
                  <View style={[styles.rolePill, { backgroundColor: `${roleColor}18` }]}>
                    <Text style={[styles.rolePillText, { color: roleColor }]}>
                      {roleLabel}
                    </Text>
                  </View>
                  
                  {u.restaurant_id && (
                    <Text style={{ fontSize: 11, fontFamily: 'Nunito_400Regular', color: colors.muted, marginTop: 4 }}>
                      {t('admin.restaurantShort')}: {restaurants.find(r => r.id === u.restaurant_id)?.name || `ID: ${u.restaurant_id}`}
                    </Text>
                  )}
                </View>
                <View style={styles.userActions}>
                  <TouchableOpacity
                    onPress={() => openManageUser(u)}
                    style={[styles.actionBtn, { backgroundColor: '#7C3AED18' }]}
                  >
                    <Ionicons name="settings-outline" size={14} color="#7C3AED" />
                    <Text style={[styles.actionText, { color: '#7C3AED' }]}>{t('admin.manage')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="people-outline" size={48} color={colors.muted} />
              <Text style={[styles.emptyText, { color: colors.muted }]}>{t('admin.noUsers')}</Text>
            </View>
          }
        />
      )}
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPadding + 12, backgroundColor: '#7C3AED' }]}>
        <TouchableOpacity
          onPress={() => {
            haptics.light();
            goBack('/profile');
          }}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>
            {isSuperAdmin ? t('profile.adminDashboard') : isRestAdmin ? t('profile.restaurantManager') : t('profile.employeePortal')}
          </Text>
          <Text style={styles.headerSub}>
            {!session ? t('admin.demoMode') : t('admin.liveMode')}
            {activeRestaurantId && ` • ${restaurants.find(r => r.id === activeRestaurantId)?.name || t('admin.restaurantShort') + ' ' + activeRestaurantId}`}
          </Text>
        </View>
        {isSuperAdmin && activeTab === 'users' && (
          <TouchableOpacity
            onPress={() => {
              haptics.light();
              fetchUsers();
            }}
            style={styles.refreshBtn}
          >
            <Ionicons name="refresh" size={20} color="#fff" />
          </TouchableOpacity>
        )}
      </View>

      {/* Stats Summary Panel */}
      {!isEmployee && (
        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.statLabel, { color: colors.muted }]}>{t('admin.salesRevenue')}</Text>
            <Text style={[styles.statValue, { color: colors.foreground }]}>{stats.revenue}</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.statLabel, { color: colors.muted }]}>{t('admin.activeOrders')}</Text>
            <Text style={[styles.statValue, { color: colors.foreground }]}>{stats.activeOrders}</Text>
          </View>
          {isSuperAdmin && (
            <View style={[styles.statCard, { backgroundColor: colors.card }]}>
              <Text style={[styles.statLabel, { color: colors.muted }]}>{t('admin.restaurants')}</Text>
              <Text style={[styles.statValue, { color: colors.foreground }]}>{stats.totalRestaurants}</Text>
            </View>
          )}
        </View>
      )}

      {/* Segment Selector Tabs */}
      {!isEmployee && (
        <View style={[styles.tabBar, { borderBottomColor: colors.border, backgroundColor: colors.card }]}>
          <TouchableOpacity
            onPress={() => { haptics.selection(); setActiveTab('orders'); }}
            style={[styles.tabItem, activeTab === 'orders' && { borderBottomColor: colors.primary }]}
          >
            <Text style={[styles.tabLabel, { color: activeTab === 'orders' ? colors.primary : colors.muted }]}>{t('admin.orders')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => { haptics.selection(); setActiveTab('foods'); }}
            style={[styles.tabItem, activeTab === 'foods' && { borderBottomColor: colors.primary }]}
          >
            <Text style={[styles.tabLabel, { color: activeTab === 'foods' ? colors.primary : colors.muted }]}>{t('admin.foods')}</Text>
          </TouchableOpacity>
          {isSuperAdmin && (
            <>
              <TouchableOpacity
                onPress={() => { haptics.selection(); setActiveTab('restaurants'); }}
                style={[styles.tabItem, activeTab === 'restaurants' && { borderBottomColor: colors.primary }]}
              >
                <Text style={[styles.tabLabel, { color: activeTab === 'restaurants' ? colors.primary : colors.muted }]}>{t('admin.restaurants')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => { haptics.selection(); setActiveTab('users'); }}
                style={[styles.tabItem, activeTab === 'users' && { borderBottomColor: colors.primary }]}
              >
                <Text style={[styles.tabLabel, { color: activeTab === 'users' ? colors.primary : colors.muted }]}>{t('admin.users')}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      )}

      {/* Content Rendering based on Tab */}
      <View style={{ flex: 1 }}>
        {activeTab === 'orders' && renderOrders()}
        {activeTab === 'foods' && !isEmployee && renderFoods()}
        {activeTab === 'restaurants' && isSuperAdmin && renderRestaurants()}
        {activeTab === 'users' && isSuperAdmin && renderUsers()}
      </View>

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
