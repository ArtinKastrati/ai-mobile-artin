import React from 'react';
import { Modal, ScrollView, Switch, Text, View, Pressable, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { IconButton } from '@/components/ui/IconButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { type } from '@/constants/theme';
import { adminStyles as styles } from './styles';

type Props = {
  visible: boolean;
  title: string;
  submitLabel: string;
  /** Colour of the save button (defaults to the theme's primary) */
  accent?: string;
  onClose: () => void;
  onSubmit: () => void;
  children: React.ReactNode;
};

/** The slide-up sheet the admin forms share: title, close button, scrolling body, sticky save button. */
export function FormModal({ visible, title, submitLabel, accent, onClose, onSubmit, children }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
          <View style={[styles.modalContent, { backgroundColor: colors.background }]}>
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            <View style={styles.modalHeader}>
              <Text style={[type.h1, { color: colors.foreground, flex: 1 }]} numberOfLines={1}>{title}</Text>
              <IconButton icon="close" size={36} onPress={onClose} accessibilityLabel="Close" />
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingBottom: 16 }} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
            <View style={[styles.modalFooter, { borderTopColor: colors.border, paddingBottom: insets.bottom + 12 }]}>
              <PressableScale
                onPress={onSubmit}
                style={[styles.submitBtn, { backgroundColor: accent ?? colors.primary }]}
                accessibilityRole="button"
              >
                <Text style={styles.submitBtnText}>{submitLabel}</Text>
              </PressableScale>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A labelled on/off switch row used in the admin forms. */
export function SwitchRow({ label, value, onChange, accent }: { label: string; value: boolean; onChange: (v: boolean) => void; accent?: string }) {
  const colors = useColors();
  const color = accent ?? colors.primary;
  return (
    <View style={[styles.switchGroup, { backgroundColor: colors.surfaceAlt }]}>
      <Text style={[type.bodyBold, { color: colors.foreground, flex: 1 }]}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        thumbColor="#fff"
        trackColor={{ true: color, false: colors.border }}
        {...(Platform.OS === 'web' ? ({ activeThumbColor: '#fff' } as any) : {})}
      />
    </View>
  );
}
