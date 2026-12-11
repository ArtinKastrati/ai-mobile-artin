import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Pressable, FlatList } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { useNotification, SavedNotification } from '@/context/NotificationContext';
import { haptics } from '@/lib/haptics';
import { formatDateTime } from '@/lib/format';
import { PushSettingRow } from '@/components/PushSettingRow';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { radius, space, type } from '@/constants/theme';

export default function NotificationsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, language } = usePreferences();
  const { notifications, markAllAsRead, clearAll } = useNotification();

  // Opening the inbox marks everything as read
  useEffect(() => {
    markAllAsRead();
  }, [markAllAsRead]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title={t('notificationsHistory.title')}
        icon="close"
        right={
          notifications.length > 0 ? (
            <Pressable
              onPress={() => {
                haptics.medium();
                clearAll();
              }}
              hitSlop={8}
              accessibilityRole="button"
            >
              <Text style={[type.smallBold, { color: colors.primary }]}>{t('notificationsHistory.clearAll')}</Text>
            </Pressable>
          ) : null
        }
      />

      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={<PushSettingRow />}
        renderItem={({ item, index }: { item: SavedNotification; index: number }) => (
          <View style={[styles.row, index < notifications.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
            <View style={[styles.icon, { backgroundColor: colors.primaryLight }]}>
              <Ionicons name="notifications" size={18} color={colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={styles.titleRow}>
                <Text style={[type.bodyBold, { color: colors.foreground, flex: 1 }]} numberOfLines={1}>{item.title}</Text>
                <Text style={[type.caption, { color: colors.muted }]}>
                  {formatDateTime(new Date(item.timestamp).toISOString(), '', t, language)}
                </Text>
              </View>
              <Text style={[type.small, { color: colors.mutedForeground }]}>{item.message}</Text>
            </View>
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceAlt }]}>
              <Ionicons name="notifications-off-outline" size={32} color={colors.muted} />
            </View>
            <Text style={[type.h2, { color: colors.foreground, textAlign: 'center' }]}>{t('notificationsHistory.empty')}</Text>
            <Text style={[type.body, { color: colors.mutedForeground, textAlign: 'center' }]}>{t('notificationsHistory.emptyDesc')}</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  row: { flexDirection: 'row', gap: space.sm, paddingVertical: space.md },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  empty: { alignItems: 'center', paddingTop: 96, paddingHorizontal: space.xxl, gap: space.xs },
  emptyIcon: { width: 76, height: 76, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginBottom: space.xs },
});
