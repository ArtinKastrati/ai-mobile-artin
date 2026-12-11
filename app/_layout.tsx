import { useEffect, useRef } from 'react';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
// Only the weights the app uses (the package index would bundle all 14).
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { CartProvider } from '@/context/CartContext';
import { AlertHost } from '@/components/AlertHost';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { PreferencesProvider, usePreferences } from '@/context/PreferencesContext';
import { DataProvider, useData } from '@/context/DataContext';
import { View, Text, Platform, StyleSheet } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { Colors } from '@/constants/colors';
import { NotificationProvider, useNotification } from '@/context/NotificationContext';
import { haptics } from '@/lib/haptics';
import { onPushOpened } from '@/lib/push';
import { setPendingRoute } from '@/lib/pendingRoute';
import { initMonitoring } from '@/lib/monitoring';
import Ionicons from '@expo/vector-icons/Ionicons';

// Error monitoring starts before anything else can fail
initMonitoring();

SplashScreen.preventAutoHideAsync();

function AppContent() {
  const colors = useColors();
  const statusStyle: 'dark' | 'light' = colors.background === Colors.dark.background ? 'light' : 'dark';

  // On wide web screens the app sits in a centred column; colour the page around it.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.body.style.backgroundColor = colors.webFrame;
    }
  }, [colors.webFrame]);

  const { session, loading: authLoading, isGuestMode } = useAuth();
  const { t } = usePreferences();
  const segments = useSegments();
  const { orders, isOffline } = useData();
  const { showNotification } = useNotification();
  const prevOrdersRef = useRef<any[]>([]);

  // Phone notifications: tapping one opens the order it's about
  useEffect(() => onPushOpened((url) => router.push(url as any)), []);

  // Auth gate: redirect unauthenticated non-guest users to the auth screen
  useEffect(() => {
    if (authLoading) return;
    const inAuthScreen = segments[0] === 'auth';
    if (!session && !isGuestMode && !inAuthScreen) {
      // Shared group links and tapped order notifications survive the sign-in detour
      if ((segments[0] === 'group' || segments[0] === 'orders') && typeof window !== 'undefined' && window.location?.pathname) {
        setPendingRoute(window.location.pathname);
      }
      router.replace('/auth');
    }
  }, [session, authLoading, isGuestMode, segments]);

  useEffect(() => {
    if (prevOrdersRef.current.length === 0) {
      prevOrdersRef.current = orders;
      return;
    }

    orders.forEach((order) => {
      const prev = prevOrdersRef.current.find((o) => o.id === order.id);
      if (prev && prev.status !== order.status) {
        haptics.notificationWarning();
        const keys: Record<string, string> = {
          preparing: 'preparing',
          on_the_way: 'onTheWay',
          delivered: 'delivered',
          cancelled: 'cancelled',
        };
        const key = keys[order.status] ?? 'generic';
        const title = t(`orderUpdates.${key}Title`);
        const message = t(`orderUpdates.${key}Message`);
        showNotification(title, message);
      }
    });

    prevOrdersRef.current = orders;
  }, [orders, showNotification, t]);

  return (
    <KeyboardProvider>
      <StatusBar style={statusStyle} />
      {isOffline && (
        <View style={layoutStyles.offlineBanner}>
          <Ionicons name="cloud-offline-outline" size={16} color="#fff" />
          <Text style={layoutStyles.offlineText}>{t('common.offlineBanner')}</Text>
        </View>
      )}
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="restaurant/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="checkout" options={{ animation: 'slide_from_bottom', presentation: 'modal' }} />
        <Stack.Screen name="auth" options={{ animation: 'slide_from_bottom', presentation: 'modal' }} />
        <Stack.Screen name="notifications" options={{ animation: 'slide_from_bottom', presentation: 'modal' }} />
        <Stack.Screen name="admin" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="driver" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="profile/addresses" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="orders/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="order-success" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="group/[code]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="profile/edit" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="profile/payment" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="profile/help" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="profile/legal" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="profile/invite" options={{ animation: 'slide_from_right' }} />
      </Stack>
      {Platform.OS === 'web' && <AlertHost />}
    </KeyboardProvider>
  );
}

const layoutStyles = StyleSheet.create({
  offlineBanner: {
    backgroundColor: '#FF3B30',
    paddingVertical: 8,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    zIndex: 999,
  },
  offlineText: {
    color: '#fff',
    fontSize: 13,
    fontFamily: 'App-SemiBold',
  },
});

export default function RootLayout() {
  // Registered under app-level names (see constants/theme.ts `font`),
  // so the typeface can be swapped here without touching the screens.
  const [fontsLoaded, fontError] = useFonts({
    'App-Regular': PlusJakartaSans_400Regular,
    'App-Medium': PlusJakartaSans_500Medium,
    'App-SemiBold': PlusJakartaSans_600SemiBold,
    'App-Bold': PlusJakartaSans_700Bold,
    'App-ExtraBold': PlusJakartaSans_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  const webOuter: any = Platform.OS === 'web'
    ? { flex: 1, alignItems: 'center' as const }
    : { flex: 1 };
  const webInner: any = Platform.OS === 'web'
    ? { flex: 1, width: '100%', maxWidth: 480, overflow: 'hidden', boxShadow: '0 0 40px rgba(0,0,0,0.12)' }
    : { flex: 1 };

  return (
    <GestureHandlerRootView style={webOuter}>
      <View style={webInner}>
        <SafeAreaProvider>
          <ErrorBoundary>
              <PreferencesProvider>
                <DataProvider>
                  <NotificationProvider>
                    <AuthProvider>
                      <CartProvider>
                        <AppContent />
                      </CartProvider>
                    </AuthProvider>
                  </NotificationProvider>
                </DataProvider>
              </PreferencesProvider>
          </ErrorBoundary>
        </SafeAreaProvider>
      </View>
    </GestureHandlerRootView>
  );
}
