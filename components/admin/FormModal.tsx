import React from 'react';
import { Modal, ScrollView, Switch, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useColors';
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

/** The slide-up sheet the admin forms share: title, close button, scrolling body, save button. */
export function FormModal({ visible, title, submitLabel, accent, onClose, onSubmit, children }: Props) {
  const colors = useColors();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
        <View style={[styles.modalContent, { backgroundColor: colors.background }]}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>{title}</Text>
            <TouchableOpacity onPress={onClose} accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={colors.foreground} />
            </TouchableOpacity>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14 }} keyboardShouldPersistTaps="handled">
            {children}
            <TouchableOpacity
              onPress={onSubmit}
              style={[styles.submitBtn, { backgroundColor: accent ?? colors.primary, marginTop: 10 }]}
            >
              <Text style={styles.submitBtnText}>{submitLabel}</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** A labelled on/off switch row used in the admin forms. */
export function SwitchRow({ label, value, onChange, accent }: { label: string; value: boolean; onChange: (v: boolean) => void; accent?: string }) {
  const colors = useColors();
  const color = accent ?? colors.primary;
  return (
    <View style={[styles.switchGroup, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={{ color: colors.foreground, fontSize: 14, fontFamily: 'Nunito_600SemiBold' }}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        thumbColor={value ? color : '#ccc'}
        trackColor={{ true: accent ? `${accent}60` : colors.primaryLight }}
      />
    </View>
  );
}
