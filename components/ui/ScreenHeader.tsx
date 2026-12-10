import React from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Href } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { haptics } from '@/lib/haptics';
import { goBack } from '@/lib/navigation';
import { IconButton } from './IconButton';
import { space, type } from '@/constants/theme';

type Props = {
  title: string;
  /** Where the back button goes when there is no previous screen. */
  fallback?: Href;
  /** Optional element on the right (e.g. an action button). */
  right?: React.ReactNode;
  /** 'close' for screens opened as modals. */
  icon?: 'back' | 'close';
};

/** Standard header for inner screens: round back button, centred title. */
export function ScreenHeader({ title, fallback = '/', right, icon = 'back' }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = usePreferences();
  const top = Platform.OS === 'web' ? 12 : insets.top;

  return (
    <View style={[styles.header, { paddingTop: top + 8, backgroundColor: colors.background, borderBottomColor: colors.border }]}>
      <IconButton
        icon={icon === 'close' ? 'close' : 'arrow-back'}
        size={38}
        onPress={() => {
          haptics.light();
          goBack(fallback);
        }}
        accessibilityLabel={t('common.back')}
      />
      <Text style={[type.h3, styles.title, { color: colors.foreground }]} numberOfLines={1}>
        {title}
      </Text>
      <View style={styles.right}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingBottom: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { flex: 1, textAlign: 'center' },
  right: { minWidth: 38, alignItems: 'flex-end' },
});
