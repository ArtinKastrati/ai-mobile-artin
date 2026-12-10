import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useColors';
import { adminStyles as styles } from './styles';
import { type } from '@/constants/theme';

export type ChipOption<T extends string> = { label: string; value: T };

type Props<T extends string> = {
  label?: string;
  options: ChipOption<T>[];
  /** One selected value, or a list of them for multi-select */
  selected: T | T[] | null;
  onSelect: (value: T) => void;
  /** Colour of the selected chips (defaults to the theme's primary) */
  activeColor?: string;
  /** Optional extra chip at the end, e.g. "Other" */
  extra?: { label: string; active: boolean; onPress: () => void };
};

/** A wrapping row of pill buttons; the selected ones are filled. */
export function ChipSelect<T extends string>({ label, options, selected, onSelect, activeColor, extra }: Props<T>) {
  const colors = useColors();
  const accent = activeColor ?? colors.foreground;
  const onAccent = activeColor ? '#fff' : colors.background;
  const isSelected = (v: T) => (Array.isArray(selected) ? selected.includes(v) : selected === v);

  const chip = (key: string, text: string, active: boolean, onPress: () => void, icon?: boolean) => (
    <TouchableOpacity
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[
        styles.catSelectBtn,
        { backgroundColor: active ? accent : colors.surfaceAlt, borderColor: 'transparent' },
        icon ? { flexDirection: 'row', gap: 4 } : null,
      ]}
    >
      {icon ? <Ionicons name="add" size={14} color={active ? onAccent : colors.foreground} /> : null}
      <Text style={[type.smallBold, { color: active ? onAccent : colors.foreground }]}>{text}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.formGroup}>
      {label ? <Text style={[styles.formLabel, { color: colors.mutedForeground }]}>{label}</Text> : null}
      <View style={styles.categoriesSelectContainer}>
        {options.map((o) => chip(o.value, o.label, isSelected(o.value), () => onSelect(o.value)))}
        {extra ? chip('__extra', extra.label, extra.active, extra.onPress, true) : null}
      </View>
    </View>
  );
}
