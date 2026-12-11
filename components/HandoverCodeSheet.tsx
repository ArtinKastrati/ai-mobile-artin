import React, { useEffect, useRef, useState } from 'react';
import { Modal, View, Text, TextInput, Pressable, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { haptics } from '@/lib/haptics';
import { PressableScale } from '@/components/ui/PressableScale';
import { font, radius, space, type } from '@/constants/theme';

type Props = {
  visible: boolean;
  cashTotal?: string | null;
  onClose: () => void;
  /** Resolves to 'ok', 'wrong' or 'locked'. */
  onSubmit: (code: string) => Promise<'ok' | 'wrong' | 'locked' | null>;
};

/** The driver types the customer's 4-digit code to finish the delivery. */
export function HandoverCodeSheet({ visible, cashTotal, onClose, onSubmit }: Props) {
  const colors = useColors();
  const { t } = usePreferences();
  const [code, setCode] = useState('');
  const [state, setState] = useState<'idle' | 'checking' | 'wrong' | 'locked'>('idle');
  const input = useRef<TextInput>(null);

  useEffect(() => {
    if (visible) {
      setCode('');
      setState('idle');
      setTimeout(() => input.current?.focus(), 250);
    }
  }, [visible]);

  const submit = async (value: string) => {
    if (value.length !== 4 || state === 'checking') return;
    setState('checking');
    const result = await onSubmit(value);
    if (result === 'wrong') {
      haptics.notificationError();
      setState('wrong');
      setCode('');
      input.current?.focus();
    } else if (result === 'locked') {
      haptics.notificationError();
      setState('locked');
    } else {
      setState('idle');
    }
  };

  const change = (v: string) => {
    const digits = v.replace(/\D/g, '').slice(0, 4);
    setCode(digits);
    if (state === 'wrong') setState('idle');
    if (digits.length === 4) submit(digits);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('common.cancel')} />
        <View style={[styles.sheet, { backgroundColor: colors.card }]}>
          <View style={[styles.icon, { backgroundColor: colors.primaryLight }]}>
            <Ionicons name="key" size={24} color={colors.primary} />
          </View>
          <Text style={[type.h2, { color: colors.foreground, textAlign: 'center' }]}>{t('handover.driverTitle')}</Text>
          <Text style={[type.small, { color: colors.mutedForeground, textAlign: 'center' }]}>{t('handover.driverBody')}</Text>

          {state === 'locked' ? (
            <View style={[styles.locked, { backgroundColor: colors.errorLight }]}>
              <Ionicons name="lock-closed" size={16} color={colors.error} />
              <Text style={[type.small, { color: colors.foreground, flex: 1 }]}>{t('handover.locked')}</Text>
            </View>
          ) : (
            <Pressable onPress={() => input.current?.focus()} style={styles.boxes} accessibilityLabel={t('handover.driverTitle')}>
              {[0, 1, 2, 3].map((i) => {
                const filled = i < code.length;
                const active = i === code.length && state !== 'checking';
                return (
                  <View
                    key={i}
                    style={[
                      styles.digit,
                      {
                        borderColor: state === 'wrong' ? colors.error : active ? colors.primary : colors.border,
                        backgroundColor: colors.background,
                      },
                    ]}
                  >
                    <Text style={[styles.digitText, { color: colors.foreground }]}>{filled ? code[i] : ''}</Text>
                  </View>
                );
              })}
              <TextInput
                ref={input}
                value={code}
                onChangeText={change}
                keyboardType="number-pad"
                maxLength={4}
                autoComplete="off"
                textContentType="oneTimeCode"
                style={styles.hiddenInput}
                accessibilityLabel={t('handover.driverTitle')}
              />
            </Pressable>
          )}

          {state === 'wrong' ? <Text style={[type.smallBold, { color: colors.error, textAlign: 'center' }]}>{t('handover.wrong')}</Text> : null}
          {cashTotal && state !== 'locked' ? (
            <View style={[styles.cash, { backgroundColor: colors.successLight }]}>
              <Ionicons name="cash-outline" size={16} color={colors.success} />
              <Text style={[type.small, { color: colors.foreground, flex: 1 }]}>{t('driver.confirmDeliveredCash', { total: cashTotal })}</Text>
            </View>
          ) : null}

          <PressableScale
            onPress={() => (state === 'locked' ? onClose() : submit(code))}
            disabled={state !== 'locked' && (code.length !== 4 || state === 'checking')}
            style={[
              styles.btn,
              { backgroundColor: state === 'locked' ? colors.foreground : colors.success, opacity: state !== 'locked' && (code.length !== 4 || state === 'checking') ? 0.45 : 1 },
            ]}
            accessibilityRole="button"
          >
            <Text style={[styles.btnText, { color: state === 'locked' ? colors.background : '#fff' }]}>
              {state === 'locked' ? t('handover.close') : state === 'checking' ? t('handover.checking') : t('driver.markDelivered')}
            </Text>
          </PressableScale>
          {state !== 'locked' ? (
            <Pressable onPress={onClose} style={styles.cancel} accessibilityRole="button">
              <Text style={[type.smallBold, { color: colors.mutedForeground }]}>{t('common.cancel')}</Text>
            </Pressable>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  sheet: { width: '100%', maxWidth: 380, borderRadius: radius.xl, padding: space.lg, gap: space.sm, alignItems: 'stretch' },
  icon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  boxes: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginVertical: space.xs },
  digit: { width: 56, height: 64, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  digitText: { fontSize: 28, fontFamily: font.extrabold },
  hiddenInput: { position: 'absolute', opacity: 0, width: 1, height: 1 },
  locked: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: space.sm, borderRadius: radius.lg },
  cash: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: space.sm, borderRadius: radius.lg },
  btn: { height: 52, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginTop: space.xs },
  btnText: { fontSize: 16, fontFamily: font.bold },
  cancel: { alignItems: 'center', paddingVertical: 6 },
});
