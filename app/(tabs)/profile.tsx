import React from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Platform } from 'react-native';
import { Alert } from '@/lib/alert';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { Image } from 'expo-image';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { useData } from '@/context/DataContext';
import { haptics } from '@/lib/haptics';
import { PressableScale } from '@/components/ui/PressableScale';
import { font, radius, space, type } from '@/constants/theme';

declare const __DEV__: boolean;

type MenuItemProps = {
  icon: string;
  label: string;
  value?: string;
  onPress: () => void;
  danger?: boolean;
  last?: boolean;
};

function MenuItem({ icon, label, value, onPress, danger, last }: MenuItemProps) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: colors.surfaceAlt }]}
    >
      <View style={[styles.menuIcon, { backgroundColor: danger ? colors.errorLight : colors.surfaceAlt }]}>
        <Ionicons name={icon as any} size={19} color={danger ? colors.error : colors.foreground} />
      </View>
      <View style={[styles.menuBody, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
        <Text style={[type.body, { flex: 1, color: danger ? colors.error : colors.foreground }]}>{label}</Text>
        {value ? <Text style={[type.small, { color: colors.mutedForeground }]}>{value}</Text> : null}
        {!danger && <Ionicons name="chevron-forward" size={17} color={colors.muted} />}
      </View>
    </Pressable>
  );
}

function Group({ title, children }: { title?: string; children: React.ReactNode }) {
  const colors = useColors();
  return (
    <View style={styles.section}>
      {title ? <Text style={[type.label, styles.groupTitle, { color: colors.mutedForeground }]}>{title}</Text> : null}
      <View style={[styles.group, { borderColor: colors.border, backgroundColor: colors.card }]}>{children}</View>
    </View>
  );
}

export default function ProfileScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, profile, role, signOut, session } = useAuth();
  const { language, setLanguage, theme, setTheme, t } = usePreferences();
  const { 
    profileDetails, 
    simulatedRole, 
    simulatedRestaurantId, 
    setSimulatedRole, 
    setSimulatedRestaurantId, 
    restaurants,
    orders,
    favorites,
    addresses,
  } = useData();

  const topPadding = Platform.OS === 'web' ? 20 : insets.top + 8;

  const requireAuth = (action: () => void) => {
    if (!session) {
      Alert.alert(
        t('common.signInRequired'),
        t('common.signInRequiredDesc'),
        [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('profile.signIn'), onPress: () => router.push('/auth') },
        ]
      );
      return;
    }
    action();
  };

  const handleSignOut = async () => {
    haptics.medium();
    Alert.alert(
      t('profile.signOutConfirmTitle'),
      t('profile.signOutConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('profile.signOut'),
          style: 'destructive',
          onPress: () => signOut(),
        },
      ]
    );
  };

  const handleLanguagePress = () => {
    haptics.medium();
    Alert.alert(
      t('profile.selectLanguage'),
      undefined,
      [
        { text: 'English', onPress: () => setLanguage('en') },
        { text: 'Shqip', onPress: () => setLanguage('sq') },
        { text: t('common.cancel'), style: 'cancel' },
      ],
      { cancelable: true }
    );
  };

  const handleThemePress = () => {
    haptics.medium();
    Alert.alert(
      t('profile.selectTheme'),
      undefined,
      [
        { text: t('profile.light'), onPress: () => setTheme('light') },
        { text: t('profile.dark'), onPress: () => setTheme('dark') },
        { text: t('profile.system'), onPress: () => setTheme('system') },
        { text: t('common.cancel'), style: 'cancel' },
      ],
      { cancelable: true }
    );
  };

  const handleSelectSimulatedRole = () => {
    haptics.medium();
    Alert.alert(
      t('profile.simulateRole'),
      t('profile.simulateRolePrompt'),
      [
        { text: t('profile.superAdmin'), onPress: () => setSimulatedRole('admin') },
        { text: t('profile.restaurantManager'), onPress: () => setSimulatedRole('restaurant_admin') },
        { text: t('profile.employee'), onPress: () => setSimulatedRole('employee') },
        { text: t('profile.client'), onPress: () => setSimulatedRole('client') },
        { text: t('common.cancel'), style: 'cancel' },
      ]
    );
  };

  const handleSelectSimulatedRestaurant = () => {
    haptics.medium();
    const options = restaurants.map(r => ({
      text: r.name,
      onPress: () => setSimulatedRestaurantId(r.id),
    }));
    Alert.alert(
      t('profile.simulatedRestaurant'),
      t('profile.simulateRestaurantPrompt'),
      [
        ...options,
        { text: t('common.cancel'), style: 'cancel' },
      ]
    );
  };

  const displayName = session
    ? (profile?.full_name ?? user?.user_metadata?.full_name ?? user?.email?.split('@')[0] ?? t('profile.guest'))
    : (profileDetails.fullName || t('profile.guest'));

  const avatarUrl = session
    ? (profileDetails.avatarUrl || undefined)
    : profileDetails.avatarUrl;
  
  const email = session
    ? (user?.email ?? t('auth.dontHaveAccount') + t('profile.signIn'))
    : (profileDetails.email || (t('auth.dontHaveAccount') + t('profile.signIn')));

  const activeRole = session ? (profile?.role || role || 'client') : simulatedRole;
  const showAdminDashboard = activeRole === 'admin' || activeRole === 'restaurant_admin' || activeRole === 'employee';
  const isDevelopment = typeof __DEV__ !== 'undefined' && __DEV__;
  const showDeveloperOptions = isDevelopment && (!session || role === 'admin');

  const roleLook =
    activeRole === 'admin'
      ? { label: t('profile.admin'), icon: 'shield-checkmark', color: colors.info }
      : activeRole === 'restaurant_admin'
      ? { label: t('profile.restaurantAdmin'), icon: 'restaurant', color: colors.primary }
      : activeRole === 'employee'
      ? { label: t('profile.employee'), icon: 'briefcase', color: colors.success }
      : activeRole === 'driver'
      ? { label: t('driver.roleName'), icon: 'bicycle', color: colors.primary }
      : { label: t('profile.client'), icon: 'person', color: colors.mutedForeground };

  const stats = [
    { key: 'orders', value: orders.length, label: t('profile.statOrders'), icon: 'receipt-outline', onPress: () => router.push('/orders') },
    { key: 'fav', value: favorites.length, label: t('profile.statFavorites'), icon: 'heart-outline', onPress: () => router.push('/') },
    { key: 'addr', value: addresses.length, label: t('profile.statAddresses'), icon: 'location-outline', onPress: () => requireAuth(() => router.push('/profile/addresses')) },
  ];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={{ paddingBottom: 100 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.header, { paddingTop: topPadding }]}>
        <Text style={[type.display, { color: colors.foreground }]}>{t('profile.title')}</Text>
      </View>

      {/* Identity */}
      <View style={styles.identity}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={styles.avatar} contentFit="cover" />
        ) : (
          <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
            <Text style={styles.avatarText}>{displayName.charAt(0).toUpperCase()}</Text>
          </View>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[type.h1, { color: colors.foreground }]} numberOfLines={1}>{displayName}</Text>
          <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={1}>{email}</Text>
          {session ? (
            <View style={[styles.roleBadge, { backgroundColor: colors.surfaceAlt }]}>
              <Ionicons name={roleLook.icon as any} size={12} color={roleLook.color} />
              <Text style={[styles.roleText, { color: roleLook.color }]}>{roleLook.label}</Text>
            </View>
          ) : null}
        </View>
      </View>

      {!session ? (
        <View style={[styles.guestCard, { backgroundColor: colors.primaryLight }]}>
          <Text style={[type.body, { color: colors.foreground, flex: 1 }]}>{t('profile.guestCta')}</Text>
          <PressableScale
            onPress={() => {
              haptics.light();
              router.push('/auth');
            }}
            style={[styles.signInBtn, { backgroundColor: colors.primary }]}
            accessibilityRole="button"
          >
            <Text style={styles.signInText}>{t('profile.signIn')}</Text>
          </PressableScale>
        </View>
      ) : (
        <View style={styles.stats}>
          {stats.map((st) => (
            <PressableScale
              key={st.key}
              onPress={() => {
                haptics.light();
                st.onPress();
              }}
              style={[styles.stat, { backgroundColor: colors.surfaceAlt }]}
              accessibilityRole="button"
              accessibilityLabel={`${st.value} ${st.label}`}
            >
              <Ionicons name={st.icon as any} size={18} color={colors.primary} />
              <Text style={[type.h2, { color: colors.foreground }]}>{st.value}</Text>
              <Text style={[type.caption, { color: colors.mutedForeground }]} numberOfLines={1}>{st.label}</Text>
            </PressableScale>
          ))}
        </View>
      )}

      {showAdminDashboard && (
        <View style={styles.section}>
          <PressableScale
            onPress={() => {
              haptics.medium();
              router.push('/admin');
            }}
            style={[styles.adminBtn, { backgroundColor: colors.foreground }]}
            accessibilityRole="button"
          >
            <View style={[styles.adminIcon, { backgroundColor: colors.primary }]}>
              <Ionicons name={activeRole === 'admin' ? 'shield-checkmark' : 'storefront'} size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[type.bodyBold, { color: colors.background }]}>
                {activeRole === 'admin'
                  ? t('profile.adminDashboard')
                  : activeRole === 'restaurant_admin'
                  ? t('profile.restaurantManager')
                  : t('profile.employeePortal')}
              </Text>
              <Text style={[type.small, { color: colors.background, opacity: 0.7 }]}>
                {activeRole === 'admin' ? t('profile.managePlatform') : t('profile.manageRestaurantOps')}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.background} />
          </PressableScale>
        </View>
      )}

      {activeRole === 'driver' && session && (
        <View style={styles.section}>
          <PressableScale
            onPress={() => {
              haptics.medium();
              router.push('/driver' as any);
            }}
            style={[styles.adminBtn, { backgroundColor: colors.foreground }]}
            accessibilityRole="button"
          >
            <View style={[styles.adminIcon, { backgroundColor: colors.primary }]}>
              <Ionicons name="bicycle" size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[type.bodyBold, { color: colors.background }]}>{t('driver.modeTitle')}</Text>
              <Text style={[type.small, { color: colors.background, opacity: 0.7 }]}>{t('driver.modeBody')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.background} />
          </PressableScale>
        </View>
      )}

      {/* Developer options (development builds only) */}
      {showDeveloperOptions && (
        <Group title={t('profile.developerOptions')}>
          <View style={styles.devIntro}>
            <Ionicons name="code-slash" size={18} color={colors.info} />
            <View style={{ flex: 1 }}>
              <Text style={[type.bodyBold, { color: colors.foreground }]}>{t('profile.localRoleSimulation')}</Text>
              <Text style={[type.caption, { color: colors.mutedForeground }]}>{t('profile.localRoleSimulationDesc')}</Text>
            </View>
          </View>
          <MenuItem
            icon="people-outline"
            label={t('profile.simulatedRole')}
            value={simulatedRole === 'admin' ? t('profile.superAdmin') : simulatedRole === 'restaurant_admin' ? t('profile.restaurantAdmin') : simulatedRole === 'employee' ? t('profile.employee') : t('profile.client')}
            onPress={handleSelectSimulatedRole}
            last={!(simulatedRole === 'restaurant_admin' || simulatedRole === 'employee')}
          />
          {(simulatedRole === 'restaurant_admin' || simulatedRole === 'employee') && (
            <MenuItem
              icon="storefront-outline"
              label={t('profile.simulatedRestaurant')}
              value={restaurants.find((r) => r.id === simulatedRestaurantId)?.name || `ID: ${simulatedRestaurantId}`}
              onPress={handleSelectSimulatedRestaurant}
              last
            />
          )}
        </Group>
      )}

      <Group title={t('profile.account')}>
        <MenuItem icon="person-outline" label={t('profile.editProfile')} onPress={() => { haptics.light(); requireAuth(() => router.push('/profile/edit')); }} />
        <MenuItem icon="location-outline" label={t('profile.savedAddresses')} onPress={() => { haptics.light(); requireAuth(() => router.push('/profile/addresses')); }} />
        <MenuItem icon="card-outline" label={t('profile.paymentMethods')} onPress={() => { haptics.light(); requireAuth(() => router.push('/profile/payment')); }} />
        <MenuItem icon="gift-outline" label={t('invite.menu')} value={t('invite.menuValue')} onPress={() => { haptics.light(); requireAuth(() => router.push('/profile/invite' as Href)); }} last />
      </Group>

      <Group title={t('profile.preferences')}>
        <MenuItem icon="notifications-outline" label={t('profile.notifications')} onPress={() => { haptics.light(); router.push('/notifications'); }} />
        <MenuItem icon="language-outline" label={t('profile.language')} value={language === 'en' ? 'English' : 'Shqip'} onPress={handleLanguagePress} />
        <MenuItem
          icon="contrast-outline"
          label={t('profile.theme')}
          value={theme === 'system' ? t('profile.system') : theme === 'dark' ? t('profile.dark') : t('profile.light')}
          onPress={handleThemePress}
          last
        />
      </Group>

      <Group title={t('profile.support')}>
        <MenuItem icon="help-circle-outline" label={t('profile.helpCenter')} onPress={() => { haptics.light(); router.push('/profile/help'); }} />
        <MenuItem
          icon="star-outline"
          label={t('profile.rateApp')}
          onPress={() => {
            haptics.light();
            Alert.alert(t('profile.rateAppThanks'), t('profile.rateAppMessage'));
          }}
        />
        <MenuItem icon="document-text-outline" label={t('profile.termsPrivacy')} onPress={() => { haptics.light(); router.push('/profile/legal'); }} last />
      </Group>

      {session && (
        <Group>
          <MenuItem icon="log-out-outline" label={t('profile.signOut')} onPress={handleSignOut} danger last />
        </Group>
      )}

      <Text style={[type.caption, styles.version, { color: colors.muted }]}>{t('profile.version')}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: space.md, paddingBottom: space.sm },
  identity: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.md, paddingVertical: space.sm },
  avatar: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontSize: 30, fontFamily: font.extrabold },
  roleBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, marginTop: 4 },
  roleText: { fontSize: 11, fontFamily: font.bold, textTransform: 'uppercase', letterSpacing: 0.4 },
  guestCard: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginHorizontal: space.md, marginTop: space.sm, padding: space.md, borderRadius: radius.lg },
  signInBtn: { paddingHorizontal: space.lg, height: 44, borderRadius: radius.pill, justifyContent: 'center' },
  signInText: { color: '#fff', fontFamily: font.bold, fontSize: 15 },
  stats: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.md, marginTop: space.sm },
  stat: { flex: 1, alignItems: 'flex-start', gap: 2, padding: space.sm, borderRadius: radius.lg },
  section: { paddingHorizontal: space.md, marginTop: space.lg },
  groupTitle: { marginBottom: space.xs, marginLeft: 4 },
  group: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  adminBtn: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.lg },
  adminIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.sm },
  menuIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  menuBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: 14, paddingRight: space.sm },
  devIntro: { flexDirection: 'row', gap: space.sm, padding: space.sm, alignItems: 'flex-start' },
  version: { textAlign: 'center', marginTop: space.lg },
});
