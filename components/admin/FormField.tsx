import React, { useState } from 'react';
import { Text, TextInput, TextInputProps, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { adminStyles as styles } from './styles';

type Props = Omit<TextInputProps, 'style'> & { label: string };

/** A labelled text input whose border highlights while it is focused. */
export function FormField({ label, onFocus, onBlur, ...input }: Props) {
  const colors = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.formGroup}>
      <Text style={[styles.formLabel, { color: colors.mutedForeground }]}>{label}</Text>
      <TextInput
        {...input}
        placeholderTextColor={colors.muted}
        style={[
          styles.formInput,
          {
            color: colors.foreground,
            backgroundColor: colors.card,
            borderColor: focused ? colors.primary : colors.border,
            borderWidth: focused ? 1.5 : 1,
          },
        ]}
        onFocus={(e) => { setFocused(true); onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); onBlur?.(e); }}
      />
    </View>
  );
}
