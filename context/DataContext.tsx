import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Restaurant, MenuItem, OpeningHours, RESTAURANTS, MENU_ITEMS } from '@/data/mockData';
import { UserRole } from './AuthContext';
import { SelectedModifier } from './CartContext';
import { supabase } from '@/lib/supabase';
import { Alert } from '@/lib/alert';

export type OrderItemRecord = {
  menuItemId: string;
  quantity: number;
  selectedModifiers?: SelectedModifier[];
  specialInstructions?: string;
};

export type Review = {
  id: string;
  restaurantId: string;
  userName: string;
  rating: number;
  comment: string;
  date: string;
  /** Database timestamp (ISO); used to show the date in the reader's language. */
  createdAt?: string;
};

export type Address = {
  id: string;
  label: string;
  details: string;
  notes?: string;
  /** Map pin, when the customer placed one. */
  lat?: number;
  lng?: number;
};

export type ProfileDetails = {
  fullName: string;
  email: string;
  avatarUrl?: string;
};

export type Order = {
  id: string;
  restaurantId: string;
  items: string[];
  itemsRaw?: OrderItemRecord[];
  reviewed?: boolean;
  total: number;
  status: 'delivered' | 'preparing' | 'on_the_way' | 'pending' | 'cancelled';
  date: string;
  /** Database timestamp (ISO); used to show the date in the reader's language. */
  createdAt?: string;
  addressLabel?: string;
  addressDetails?: string;
  discountApplied?: number;
  promoCodeUsed?: string;
  paymentMethod?: string;
  /** ISO time the customer asked for delivery; undefined = as soon as possible. */
  scheduledFor?: string;
  /** Map pin of the delivery address. */
  addressLat?: number;
  addressLng?: number;
  /** The driver delivering it (shared driver pool). */
  driverId?: string;
  driverName?: string;
  acceptedAt?: string;
  pickedUpAt?: string;
  deliveredAt?: string;
  /** The restaurant's estimate when it started cooking, and when the food really was ready. */
  prepMinutes?: number;
  readyAt?: string;
  foodReadyAt?: string;
};

const DEFAULT_REVIEWS: Review[] = [
  { id: 'rev1', restaurantId: '1', userName: 'John Doe', rating: 5, comment: 'Best burgers in town! Wagyu beef was cooked to perfection.', date: '2 days ago' },
  { id: 'rev2', restaurantId: '1', userName: 'Sarah Jenkins', rating: 4, comment: 'Loved the bacon stack, but fries were a bit cold.', date: '1 week ago' },
  { id: 'rev3', restaurantId: '2', userName: 'Luca Rossi', rating: 5, comment: 'Real wood-fired Neapolitan pizza. Sauce is sweet and authentic.', date: '3 days ago' },
  { id: 'rev4', restaurantId: '2', userName: 'Elena D.', rating: 4, comment: 'Very tasty Margherita, took slightly longer than expected.', date: '5 days ago' },
];

const DEFAULT_PROFILE: ProfileDetails = {
  fullName: '',
  email: '',
};

// ── Supabase row mappers ──────────────────────────────────────────────────────

function mapDbRestaurant(r: any): Restaurant {
  return {
    id: r.id,
    name: r.name,
    cuisine: r.cuisine,
    rating: r.rating,
    reviewCount: r.review_count,
    deliveryTime: r.delivery_time,
    deliveryFee: r.delivery_fee,
    minOrder: r.min_order,
    imageUrl: r.image_url,
    categories: r.categories ?? [],
    featured: r.featured ?? false,
    priceRange: r.price_range,
    description: r.description,
    openingHours: r.opening_hours ?? undefined,
    lat: r.lat ?? undefined,
    lng: r.lng ?? undefined,
  };
}

function mapDbMenuItem(m: any): MenuItem {
  return {
    id: m.id,
    restaurantId: m.restaurant_id,
    name: m.name,
    description: m.description,
    price: m.price,
    imageUrl: m.image_url,
    category: m.category,
    popular: m.popular ?? false,
    modifierGroups: m.modifier_groups ?? undefined,
    isAvailable: m.is_available ?? true,
  };
}

export function mapDbOrder(o: any): Order {
  return {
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
    scheduledFor: o.scheduled_for ?? undefined,
    addressLat: o.address_lat ?? undefined,
    addressLng: o.address_lng ?? undefined,
    driverId: o.driver_id ?? undefined,
    driverName: o.driver_name ?? undefined,
    acceptedAt: o.accepted_at ?? undefined,
    pickedUpAt: o.picked_up_at ?? undefined,
    deliveredAt: o.delivered_at ?? undefined,
    prepMinutes: o.prep_minutes ?? undefined,
    readyAt: o.ready_at ?? undefined,
    foodReadyAt: o.food_ready_at ?? undefined,
  };
}

function mapDbReview(r: any): Review {
  return {
    id: r.id,
    restaurantId: r.restaurant_id,
    userName: r.user_name,
    rating: r.rating,
    comment: r.comment,
    date: r.date,
    createdAt: r.created_at ?? undefined,
  };
}


function mapDbAddress(a: any): Address {
  return {
    id: a.id,
    label: a.label,
    details: a.details,
    notes: a.notes ?? undefined,
    lat: a.lat ?? undefined,
    lng: a.lng ?? undefined,
  };
}

/** Map pin columns, only when there is a pin (older databases may lack the columns). */
const pinColumns = (p: { lat?: number; lng?: number }) =>
  p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : {};

function restaurantToRow(r: Restaurant) {
  return {
    name: r.name,
    cuisine: r.cuisine,
    delivery_time: r.deliveryTime,
    delivery_fee: r.deliveryFee,
    min_order: r.minOrder,
    image_url: r.imageUrl,
    categories: r.categories,
    featured: r.featured ?? false,
    price_range: r.priceRange,
    description: r.description,
    ...pinColumns(r),
  };
}

function menuItemToRow(m: MenuItem) {
  return {
    restaurant_id: m.restaurantId,
    name: m.name,
    description: m.description,
    price: m.price,
    image_url: m.imageUrl,
    category: m.category,
    popular: m.popular ?? false,
    modifier_groups: m.modifierGroups ?? null,
    is_available: m.isAvailable ?? true,
  };
}

// ── Context type ──────────────────────────────────────────────────────────────

type Result = { error: string | null };

interface DataContextType {
  restaurants: Restaurant[];
  menuItems: MenuItem[];
  orders: Order[];
  favorites: string[];
  addresses: Address[];
  profileDetails: ProfileDetails;
  simulatedRole: UserRole;
  simulatedRestaurantId: string;
  isLoading: boolean;
  isOffline: boolean;
  refreshData: () => Promise<void>;
  addMenuItem: (item: Omit<MenuItem, 'id'>) => Promise<Result>;
  updateMenuItem: (item: MenuItem) => Promise<Result>;
  deleteMenuItem: (id: string) => Promise<Result>;
  addRestaurant: (restaurant: Omit<Restaurant, 'id'>) => Promise<Result>;
  updateRestaurant: (restaurant: Restaurant) => Promise<Result>;
  deleteRestaurant: (id: string) => Promise<Result>;
  setOpeningHours: (restaurantId: string, hours: OpeningHours | null) => Promise<Result>;
  addOrder: (
    restaurantId: string,
    items: string[],
    total: number,
    addressLabel?: string,
    addressDetails?: string,
    discountApplied?: number,
    promoCodeUsed?: string,
    paymentMethod?: string,
    itemsRaw?: OrderItemRecord[],
    scheduledFor?: string,
    addressPin?: { lat: number; lng: number }
  ) => Promise<Result & { orderId?: string }>;
  updateOrderStatus: (id: string, status: Order['status']) => Promise<Result>;
  toggleFavorite: (restaurantId: string) => void;
  addAddress: (address: Omit<Address, 'id'>) => void;
  updateAddress: (address: Address) => void;
  deleteAddress: (id: string) => void;
  updateProfileDetails: (profile: ProfileDetails) => void;
  setSimulatedRole: (role: UserRole) => void;
  setSimulatedRestaurantId: (id: string) => void;
  submitReview: (restaurantId: string, rating: number, comment: string) => Promise<Result>;
  deleteReview: (id: string) => Promise<Result>;
  markOrderReviewed: (orderId: string) => Promise<Result>;
  reviews: Review[];
  resetData: () => Promise<void>;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

// ── Provider ──────────────────────────────────────────────────────────────────

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [profileDetails, setProfileDetails] = useState<ProfileDetails>(DEFAULT_PROFILE);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [simulatedRole, setSimulatedRoleState] = useState<UserRole>('client');
  const [simulatedRestaurantId, setSimulatedRestaurantIdState] = useState<string>('1');

  const getCurrentUserId = async (): Promise<string | null> => {
    const { data } = await supabase.auth.getSession();
    return data.session?.user?.id ?? null;
  };

  // ── Local storage helper ────────────────────────────────────────────────────

  const saveToStorage = async (key: string, data: any) => {
    try {
      await AsyncStorage.setItem(key, JSON.stringify(data));
    } catch (e) {
      console.error(`DataContext: error saving ${key}`, e);
    }
  };

  const readStorage = async <T,>(key: string, fallback: T): Promise<T> => {
    try {
      const stored = await AsyncStorage.getItem(key);
      return stored ? (JSON.parse(stored) as T) : fallback;
    } catch {
      return fallback;
    }
  };

  /** Shows a database error to the user. Returns the result for callers. */
  const report = (error: { message: string } | null, title = 'Error'): Result => {
    if (error) {
      console.error('DataContext:', error.message);
      Alert.alert(title, error.message);
      return { error: error.message };
    }
    return { error: null };
  };

  // ── User-specific data (orders, favorites, addresses) ──────────────────────

  const fetchUserSpecificData = async (userId: string) => {
    const [ordersRes, favsRes, addrRes] = await Promise.all([
      supabase.from('orders').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
      supabase.from('user_favorites').select('restaurant_id').eq('user_id', userId),
      supabase.from('user_addresses').select('*').eq('user_id', userId),
    ]);
    setOrders(ordersRes.data ? ordersRes.data.map(mapDbOrder) : []);
    setFavorites(favsRes.data ? favsRes.data.map((f: any) => f.restaurant_id) : []);
    setAddresses(addrRes.data ? addrRes.data.map(mapDbAddress) : []);
  };

  const loadGuestData = async () => {
    setOrders([]);
    setFavorites(await readStorage<string[]>('app_favorites', []));
    setAddresses(await readStorage<Address[]>('app_addresses', []));
  };

  // ── Auth state change listener ───────────────────────────────────────────────
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setLiveUserId(session?.user?.id ?? null);
      // Defer Supabase calls out of the auth callback to avoid a known deadlock.
      setTimeout(() => {
        if (event === 'SIGNED_IN' && session?.user) {
          fetchUserSpecificData(session.user.id).catch((e) =>
            console.error('DataContext: error fetching user data', e)
          );
        } else if (event === 'SIGNED_OUT') {
          setOrders([]);
          setFavorites([]);
          setAddresses([]);
          AsyncStorage.multiRemove(['app_orders', 'app_favorites', 'app_addresses']).catch(() => {});
        }
      }, 0);
    });
    return () => subscription.unsubscribe();
  }, []);

  // ── Live order updates (Supabase Realtime; see supabase/realtime.sql) ──────
  // When the restaurant changes an order's status, the customer's list updates
  // at once; the status watcher in app/_layout.tsx then shows a notification.
  const [liveUserId, setLiveUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!liveUserId) return;
    const channel = supabase
      .channel(`orders-${liveUserId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `user_id=eq.${liveUserId}` },
        (payload: any) => {
          if (payload.eventType === 'DELETE') {
            setOrders((prev) => prev.filter((o) => o.id !== payload.old?.id));
            return;
          }
          const changed = mapDbOrder(payload.new);
          setOrders((prev) =>
            prev.some((o) => o.id === changed.id)
              ? prev.map((o) => (o.id === changed.id ? { ...o, ...changed } : o))
              : [changed, ...prev]
          );
        }
      )
      .subscribe((status, err) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn('Live order updates unavailable:', err?.message ?? status);
        }
      });
    return () => {
      supabase.removeChannel(channel);
    };
  }, [liveUserId]);

  // ── Live menu changes (e.g. a dish marked sold out) ─────────────────────────
  useEffect(() => {
    const channel = supabase
      .channel('menu-items')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'menu_items' }, (payload: any) => {
        const changed = mapDbMenuItem(payload.new);
        setMenuItems((prev) => prev.map((m) => (m.id === changed.id ? changed : m)));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // ── Initial load + manual refresh ───────────────────────────────────────────

  const loadData = useCallback(async () => {
    try {
      // Catalogue data. The database is seeded once with supabase/seed.sql;
      // the app only reads it here.
      const [restRes, menuRes, reviewsRes] = await Promise.all([
        supabase.from('restaurants').select('*').order('name'),
        supabase.from('menu_items').select('*'),
        supabase.from('reviews').select('*').order('created_at', { ascending: false }),
      ]);

      if (restRes.error || menuRes.error) {
        throw restRes.error ?? menuRes.error;
      }

      setIsOffline(false);
      setRestaurants(restRes.data && restRes.data.length > 0 ? restRes.data.map(mapDbRestaurant) : RESTAURANTS);
      setMenuItems(menuRes.data && menuRes.data.length > 0 ? menuRes.data.map(mapDbMenuItem) : MENU_ITEMS);
      setReviews(reviewsRes.data ? reviewsRes.data.map(mapDbReview) : []);

      // User-specific data
      const userId = await getCurrentUserId();
      if (userId) {
        await fetchUserSpecificData(userId);
      } else {
        await loadGuestData();
      }
    } catch (e) {
      // Offline / Supabase unreachable: show the bundled catalogue so the app
      // is still browsable, but never invent orders or addresses.
      console.error('DataContext: error loading data', e);
      setIsOffline(true);
      setRestaurants(RESTAURANTS);
      setMenuItems(MENU_ITEMS);
      setReviews(DEFAULT_REVIEWS);
      setOrders([]);
      await loadGuestData();
    }

    // Device-local data (both guests and signed-in users)
    // Card payments are not live yet: drop cards saved by older versions.
    AsyncStorage.removeItem('app_payment_methods').catch(() => {});
    setProfileDetails(await readStorage<ProfileDetails>('app_profile_details', DEFAULT_PROFILE));

    // Developer simulation state
    // (saved with JSON.stringify by setSimulatedRole, so read them back the same way)
    const storedRole = await readStorage<string>('app_simulated_role', 'client');
    const validRoles: UserRole[] = ['client', 'admin', 'restaurant_admin', 'employee'];
    setSimulatedRoleState(validRoles.includes(storedRole as UserRole) ? (storedRole as UserRole) : 'client');
    setSimulatedRestaurantIdState(String(await readStorage<string>('app_simulated_rest_id', '1')));

    setIsLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { loadData(); }, []);

  // ── Menu item CRUD (admin / restaurant manager) ─────────────────────────────

  const addMenuItem = async (item: Omit<MenuItem, 'id'>) => {
    const newItem: MenuItem = { ...item, id: 'm_' + Date.now() };
    const { error } = await supabase.from('menu_items').insert({ id: newItem.id, ...menuItemToRow(newItem) });
    if (!error) setMenuItems((prev) => [...prev, newItem]);
    return report(error);
  };

  const updateMenuItem = async (item: MenuItem) => {
    const { error } = await supabase.from('menu_items').update(menuItemToRow(item)).eq('id', item.id);
    if (!error) setMenuItems((prev) => prev.map((m) => (m.id === item.id ? item : m)));
    return report(error);
  };

  const deleteMenuItem = async (id: string) => {
    const { error } = await supabase.from('menu_items').delete().eq('id', id);
    if (!error) setMenuItems((prev) => prev.filter((m) => m.id !== id));
    return report(error);
  };

  // ── Restaurant CRUD (admin) ─────────────────────────────────────────────────

  const addRestaurant = async (restaurant: Omit<Restaurant, 'id'>) => {
    const newRest: Restaurant = { ...restaurant, id: 'r_' + Date.now(), rating: 0, reviewCount: 0 };
    const { error } = await supabase.from('restaurants').insert({ id: newRest.id, ...restaurantToRow(newRest) });
    if (!error) setRestaurants((prev) => [...prev, newRest]);
    return report(error);
  };

  // Hours go through their own database function so restaurant managers can
  // set them too (see supabase/launch-features.sql).
  const setOpeningHours = async (restaurantId: string, hours: OpeningHours | null) => {
    const { error } = await supabase.rpc('set_opening_hours', { p_restaurant_id: restaurantId, p_hours: hours });
    if (!error) {
      setRestaurants((prev) => prev.map((r) => (r.id === restaurantId ? { ...r, openingHours: hours ?? undefined } : r)));
    }
    return report(error);
  };

  const updateRestaurant = async (restaurant: Restaurant) => {
    // rating / review_count are maintained by the database from real reviews
    const { error } = await supabase.from('restaurants').update(restaurantToRow(restaurant)).eq('id', restaurant.id);
    if (!error) setRestaurants((prev) => prev.map((r) => (r.id === restaurant.id ? restaurant : r)));
    return report(error);
  };

  const deleteRestaurant = async (id: string) => {
    // menu_items are removed by the database (on delete cascade)
    const { error } = await supabase.from('restaurants').delete().eq('id', id);
    if (!error) {
      setRestaurants((prev) => prev.filter((r) => r.id !== id));
      setMenuItems((prev) => prev.filter((m) => m.restaurantId !== id));
    }
    return report(error);
  };

  // ── Orders ──────────────────────────────────────────────────────────────────

  const addOrder = async (
    restaurantId: string,
    itemNames: string[],
    total: number,
    addressLabel?: string,
    addressDetails?: string,
    discountApplied?: number,
    promoCodeUsed?: string,
    paymentMethod?: string,
    itemsRaw?: OrderItemRecord[],
    scheduledFor?: string,
    addressPin?: { lat: number; lng: number }
  ): Promise<Result & { orderId?: string }> => {
    const userId = await getCurrentUserId();
    if (!userId) return { error: 'You need to be signed in to place an order.' };

    const now = new Date();
    const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const newOrder: Order = {
      id: 'o_' + Date.now(),
      restaurantId,
      items: itemNames,
      itemsRaw,
      reviewed: false,
      total,
      status: 'pending',
      date: `${now.toLocaleDateString()}, ${timeString}`,
      createdAt: now.toISOString(),
      addressLabel,
      addressDetails,
      discountApplied,
      promoCodeUsed,
      paymentMethod,
      scheduledFor,
      addressLat: addressPin?.lat,
      addressLng: addressPin?.lng,
    };

    const { error } = await supabase.from('orders').insert({
      ...(scheduledFor ? { scheduled_for: scheduledFor } : {}),
      ...(addressPin ? { address_lat: addressPin.lat, address_lng: addressPin.lng } : {}),
      id: newOrder.id,
      user_id: userId,
      restaurant_id: newOrder.restaurantId,
      items: newOrder.items,
      items_raw: newOrder.itemsRaw ?? null,
      reviewed: false,
      total: newOrder.total,
      status: newOrder.status,
      date: newOrder.date,
      address_label: newOrder.addressLabel ?? null,
      address_details: newOrder.addressDetails ?? null,
      discount_applied: newOrder.discountApplied ?? null,
      promo_code_used: newOrder.promoCodeUsed ?? null,
      payment_method: newOrder.paymentMethod ?? null,
    });

    if (error) return { error: error.message };
    // the database decides the final price and order text; show what it saved
    const { data: saved } = await supabase.from('orders').select('*').eq('id', newOrder.id).maybeSingle();
    const stored = saved ? { ...newOrder, ...mapDbOrder(saved) } : newOrder;
    setOrders((prev) => [stored, ...prev.filter((o) => o.id !== stored.id)]);
    return { error: null, orderId: newOrder.id };
  };

  const updateOrderStatus = async (id: string, status: Order['status']) => {
    const { error } = await supabase.from('orders').update({ status }).eq('id', id);
    if (!error) setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)));
    return report(error);
  };

  // ── Reviews ─────────────────────────────────────────────────────────────────

  const submitReview = useCallback(async (restaurantId: string, stars: number, comment: string): Promise<Result> => {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) return report({ message: 'You need to be signed in to post a review.' });

    // Post under the signed-in user's own name
    const { data: profileRow } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', user.id)
      .maybeSingle();
    const userName =
      profileRow?.full_name || user.user_metadata?.full_name || user.email?.split('@')[0] || 'Anonymous';

    const newReview: Review = {
      id: 'rev_' + Date.now(),
      restaurantId,
      userName,
      rating: stars,
      comment,
      date: new Date().toLocaleDateString(),
      createdAt: new Date().toISOString(),
    };

    const { error } = await supabase.from('reviews').insert({
      id: newReview.id,
      restaurant_id: newReview.restaurantId,
      user_id: user.id,
      user_name: newReview.userName,
      rating: newReview.rating,
      comment: newReview.comment,
      date: newReview.date,
    });
    if (error) return report(error);

    setReviews((prev) => [newReview, ...prev]);

    // The database recalculates the rating; read the new values back.
    const { data: rest } = await supabase
      .from('restaurants')
      .select('rating, review_count')
      .eq('id', restaurantId)
      .maybeSingle();
    if (rest) {
      setRestaurants((prev) =>
        prev.map((r) => (r.id === restaurantId ? { ...r, rating: rest.rating, reviewCount: rest.review_count } : r))
      );
    }
    return { error: null };
  }, []);

  // Admins only (enforced by the "Admins delete reviews" policy). The database
  // recalculates the restaurant's rating; read the new values back.
  const deleteReview = useCallback(async (id: string): Promise<Result> => {
    const target = reviews.find((r) => r.id === id);
    const { data, error } = await supabase.from('reviews').delete().eq('id', id).select('id');
    if (error) return report(error);
    if (!data || data.length === 0) return report({ message: 'This review could not be deleted.' });

    setReviews((prev) => prev.filter((r) => r.id !== id));
    if (target) {
      const { data: rest } = await supabase
        .from('restaurants')
        .select('rating, review_count')
        .eq('id', target.restaurantId)
        .maybeSingle();
      if (rest) {
        setRestaurants((prev) =>
          prev.map((r) => (r.id === target.restaurantId ? { ...r, rating: rest.rating, reviewCount: rest.review_count } : r))
        );
      }
    }
    return { error: null };
  }, [reviews]);

  const markOrderReviewed = useCallback(async (orderId: string) => {
    const { error } = await supabase.from('orders').update({ reviewed: true }).eq('id', orderId);
    if (!error) {
      setOrders((prev) => prev.map((order) => (order.id === orderId ? { ...order, reviewed: true } : order)));
    }
    return report(error);
  }, []);

  // ── Favorites ───────────────────────────────────────────────────────────────

  const toggleFavorite = async (restaurantId: string) => {
    const isFav = favorites.includes(restaurantId);
    const updated = isFav
      ? favorites.filter((id) => id !== restaurantId)
      : [...favorites, restaurantId];
    setFavorites(updated);

    const userId = await getCurrentUserId();
    if (!userId) {
      saveToStorage('app_favorites', updated);
      return;
    }
    const { error } = isFav
      ? await supabase.from('user_favorites').delete().eq('user_id', userId).eq('restaurant_id', restaurantId)
      : await supabase.from('user_favorites').insert({ user_id: userId, restaurant_id: restaurantId });
    if (error) {
      setFavorites(favorites); // roll back
      report(error);
    }
  };

  // ── Addresses ───────────────────────────────────────────────────────────────
  // Signed-in users: stored in Supabase. Guests: stored on this device.

  const addAddress = async (address: Omit<Address, 'id'>) => {
    const newAddress: Address = { ...address, id: 'a_' + Date.now() };
    const userId = await getCurrentUserId();
    if (!userId) {
      const updated = [...addresses, newAddress];
      setAddresses(updated);
      saveToStorage('app_addresses', updated);
      return;
    }
    const { error } = await supabase.from('user_addresses').insert({
      id: newAddress.id,
      user_id: userId,
      label: newAddress.label,
      details: newAddress.details,
      notes: newAddress.notes ?? null,
      ...pinColumns(newAddress),
    });
    if (!error) setAddresses((prev) => [...prev, newAddress]);
    report(error);
  };

  const updateAddress = async (address: Address) => {
    const userId = await getCurrentUserId();
    if (!userId) {
      const updated = addresses.map((a) => (a.id === address.id ? address : a));
      setAddresses(updated);
      saveToStorage('app_addresses', updated);
      return;
    }
    const { error } = await supabase.from('user_addresses').update({
      label: address.label,
      details: address.details,
      notes: address.notes ?? null,
      ...pinColumns(address),
    }).eq('id', address.id);
    if (!error) setAddresses((prev) => prev.map((a) => (a.id === address.id ? address : a)));
    report(error);
  };

  const deleteAddress = async (id: string) => {
    const userId = await getCurrentUserId();
    if (!userId) {
      const updated = addresses.filter((a) => a.id !== id);
      setAddresses(updated);
      saveToStorage('app_addresses', updated);
      return;
    }
    const { error } = await supabase.from('user_addresses').delete().eq('id', id);
    if (!error) setAddresses((prev) => prev.filter((a) => a.id !== id));
    report(error);
  };

  // ── Profile ─────────────────────────────────────────────────────────────────

  const updateProfileDetails = (profile: ProfileDetails) => {
    setProfileDetails(profile);
    saveToStorage('app_profile_details', profile);
  };

  // ── Role simulation (development only, guests) ──────────────────────────────

  const setSimulatedRole = (role: UserRole) => {
    setSimulatedRoleState(role);
    saveToStorage('app_simulated_role', role);
  };

  const setSimulatedRestaurantId = (id: string) => {
    setSimulatedRestaurantIdState(id);
    saveToStorage('app_simulated_rest_id', id);
  };

  // ── Reset (clears this device's local data and reloads from Supabase) ───────

  const resetData = async () => {
    await AsyncStorage.multiRemove([
      'app_orders',
      'app_favorites',
      'app_addresses',
      'app_payment_methods',
      'app_profile_details',
      'app_simulated_role',
      'app_simulated_rest_id',
      'app_reviews',
    ]).catch(() => {});
    setIsLoading(true);
    await loadData();
  };

  return (
    <DataContext.Provider value={{
      restaurants,
      menuItems,
      orders,
      favorites,
      addresses,
      profileDetails,
      simulatedRole,
      simulatedRestaurantId,
      isLoading,
      isOffline,
      refreshData: loadData,
      addMenuItem,
      updateMenuItem,
      deleteMenuItem,
      addRestaurant,
      updateRestaurant,
      setOpeningHours,
      deleteRestaurant,
      addOrder,
      updateOrderStatus,
      toggleFavorite,
      addAddress,
      updateAddress,
      deleteAddress,
      updateProfileDetails,
      setSimulatedRole,
      setSimulatedRestaurantId,
      submitReview,
      deleteReview,
      markOrderReviewed,
      reviews,
      resetData,
    }}>
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const context = useContext(DataContext);
  if (!context) throw new Error('useData must be used within a DataProvider');
  return context;
}
