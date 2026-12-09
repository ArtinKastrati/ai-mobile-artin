import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { AlertButton } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { AlertRequest, registerAlertHost } from '@/lib/alert';

/**
 * Renders `Alert.alert(...)` calls (from lib/alert.ts) as an in-app pop-up
 * on web, styled with the app theme. Mount once near the root of the app.
 * Several alerts in a row are queued and shown one at a time.
 */
export function AlertHost() {
  const colors = useColors();
  const [queue, setQueue] = useState<AlertRequest[]>([]);
  const current = queue[0];
  const appear = useRef(new Animated.Value(0)).current;

  // Pop-in: the card fades in while scaling up slightly, each time a new alert shows
  useEffect(() => {
    if (!current) return;
    appear.setValue(0);
    Animated.timing(appear, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.back(1.4)),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [current?.id, appear]);

  useEffect(() => registerAlertHost((req) => setQueue((q) => [...q, req])), []);

  const close = useCallback((button?: AlertButton) => {
    // Remove first so an alert opened from onPress is queued after this one closes
    setQueue((q) => q.slice(1));
    button?.onPress?.();
  }, []);

  const cancelButton = current?.buttons.find((b) => b.style === 'cancel');
  const actions = current?.buttons.filter((b) => b !== cancelButton) ?? [];

  const dismiss = useCallback(() => {
    if (current?.cancelable) close(cancelButton);
  }, [current, cancelButton, close]);

  // Escape closes a dismissable pop-up; Enter confirms a pop-up with one action
  useEffect(() => {
    if (Platform.OS !== 'web' || !current || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
      else if (e.key === 'Enter' && actions.length === 1) close(actions[0]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, actions, dismiss, close]);

  if (!current) return null;

  // One action (+ optional Cancel) → side-by-side buttons, the action filled.
  // Several actions (a list of choices) → stacked rows, Cancel at the bottom.
  const isChoiceList = actions.length > 1;

  const renderAction = (b: AlertButton, i: number) => {
    const destructive = b.style === 'destructive';
    if (isChoiceList) {
      return (
        <Pressable
          key={i}
          accessibilityRole="button"
          onPress={() => close(b)}
          style={({ pressed, hovered }: any) => [
            styles.choice,
            { backgroundColor: colors.background, borderColor: colors.border },
            (pressed || hovered) && { borderColor: destructive ? colors.error : colors.primary, backgroundColor: colors.primaryLight },
          ]}
        >
          <Text style={[styles.choiceText, { color: destructive ? colors.error : colors.foreground }]}>{b.text}</Text>
        </Pressable>
      );
    }
    const bg = destructive ? colors.error : colors.primary;
    return (
      <Pressable
        key={i}
        accessibilityRole="button"
        onPress={() => close(b)}
        style={({ pressed, hovered }: any) => [
          styles.button,
          { backgroundColor: bg },
          (pressed || hovered) && { opacity: 0.85 },
        ]}
      >
        <Text style={[styles.buttonText, { color: '#fff' }]}>{b.text ?? 'OK'}</Text>
      </Pressable>
    );
  };

  const renderCancel = () =>
    cancelButton ? (
      <Pressable
        accessibilityRole="button"
        onPress={() => close(cancelButton)}
        style={({ pressed, hovered }: any) => [
          isChoiceList ? styles.cancelRow : styles.button,
          !isChoiceList && { borderWidth: 1, borderColor: colors.border, backgroundColor: 'transparent' },
          (pressed || hovered) && { backgroundColor: colors.background },
        ]}
      >
        <Text style={[styles.buttonText, { color: colors.mutedForeground }]}>{cancelButton.text ?? 'Cancel'}</Text>
      </Pressable>
    ) : null;

  return (
    <Modal transparent visible animationType="fade" onRequestClose={dismiss}>
      <View style={styles.root}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          onPress={dismiss}
          accessibilityLabel="Close"
        />
        <Animated.View
          accessibilityRole="alert"
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
            {
              opacity: appear.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
              transform: [{ scale: appear.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
            },
          ]}
        >
          <Text style={[styles.title, { color: colors.foreground }]}>{current.title}</Text>
          {current.message ? (
            <Text style={[styles.message, { color: colors.mutedForeground }]}>{current.message}</Text>
          ) : null}

          {isChoiceList ? (
            <View style={styles.choiceList}>
              {actions.map(renderAction)}
              {renderCancel()}
            </View>
          ) : (
            <View style={styles.row}>
              {renderCancel()}
              {actions.map(renderAction)}
            </View>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 18,
    boxShadow: '0px 12px 32px rgba(0, 0, 0, 0.35)',
  },
  title: {
    fontSize: 18,
    fontFamily: 'Nunito_700Bold',
    textAlign: 'center',
  },
  message: {
    marginTop: 8,
    fontSize: 14.5,
    lineHeight: 21,
    fontFamily: 'Nunito_400Regular',
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 22,
  },
  button: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  buttonText: {
    fontSize: 15,
    fontFamily: 'Nunito_700Bold',
  },
  choiceList: {
    gap: 8,
    marginTop: 18,
  },
  choice: {
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  choiceText: {
    fontSize: 15,
    fontFamily: 'Nunito_600SemiBold',
  },
  cancelRow: {
    minHeight: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
});
