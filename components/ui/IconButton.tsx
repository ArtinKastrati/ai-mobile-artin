import React from 'react';
import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useColors';
import { PressableScale } from './PressableScale';
import { shadow } from '@/constants/theme';

type Props = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  /** 'surface' = grey circle; 'floating' = white circle with shadow (on photos). */
  variant?: 'surface' | 'floating';
  size?: number;
  iconColor?: string;
  badge?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** Round icon button. */
export function IconButton({ icon, onPress, variant = 'surface', size = 42, iconColor, badge, accessibilityLabel, style }: Props) {
  const colors = useColors();
  const bg = variant === 'floating' ? colors.card : colors.surfaceAlt;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      scaleTo={0.9}
      hitSlop={6}
      style={[
        styles.btn,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg },
        variant === 'floating' && shadow(colors.shadow, 2),
        style,
      ]}
    >
      <Ionicons name={icon} size={Math.round(size * 0.48)} color={iconColor ?? colors.foreground} />
      {badge ? <View style={[styles.badge, { backgroundColor: colors.primary, borderColor: bg }]} /> : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 8, right: 9, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
});
