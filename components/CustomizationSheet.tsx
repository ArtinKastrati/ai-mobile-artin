import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, Modal, ScrollView, TextInput, Platform, KeyboardAvoidingView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert } from '@/lib/alert';
import { sizedImage } from '@/lib/image';
import { useColors } from '@/hooks/useColors';
import { useCart, SelectedModifier } from '@/context/CartContext';
import { MenuItem, Restaurant, OptionChoice } from '@/data/mockData';
import { haptics } from '@/lib/haptics';
import { usePreferences } from '@/context/PreferencesContext';
import { IconButton } from '@/components/ui/IconButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { font, radius, space, type } from '@/constants/theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  item: MenuItem | null;
  restaurant: Restaurant;
  /** When set, "Add" calls this instead of the cart (used by group orders). */
  onAdd?: (modifiers: SelectedModifier[], notes: string, quantity: number) => void;
  /** Label for the add button when onAdd is used. */
  addLabel?: string;
};

/** Dish sheet: photo, description, options, notes and an add-to-basket bar. */
export function CustomizationSheet({ visible, onClose, item, restaurant, onAdd, addLabel }: Props) {
  const colors = useColors();
  const { t } = usePreferences();
  const insets = useSafeAreaInsets();
  const { addItem, clearAndAddItem, restaurant: cartRestaurant } = useCart();

  // groupTitle → selected choice names
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [instructions, setInstructions] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!visible || !item) return;
    const initial: Record<string, string[]> = {};
    item.modifierGroups?.forEach((g) => {
      initial[g.title] = g.required && !g.multiSelect && g.choices.length > 0 ? [g.choices[0].name] : [];
    });
    setSelections(initial);
    setInstructions('');
    setQuantity(1);
  }, [visible, item]);

  const selectedModifiers = useMemo<SelectedModifier[]>(() => {
    const list: SelectedModifier[] = [];
    item?.modifierGroups?.forEach((g) => {
      (selections[g.title] || []).forEach((name) => {
        const choice = g.choices.find((c) => c.name === name);
        if (choice) list.push({ groupTitle: g.title, choiceName: choice.name, price: choice.price });
      });
    });
    return list;
  }, [selections, item]);

  if (!item) return null;

  const unitPrice = item.price + selectedModifiers.reduce((sum, m) => sum + m.price, 0);
  const totalPrice = unitPrice * quantity;

  const select = (groupTitle: string, choice: OptionChoice, multi: boolean) => {
    haptics.selection();
    setSelections((prev) => {
      const current = prev[groupTitle] || [];
      if (!multi) return { ...prev, [groupTitle]: [choice.name] };
      return {
        ...prev,
        [groupTitle]: current.includes(choice.name) ? current.filter((c) => c !== choice.name) : [...current, choice.name],
      };
    });
  };

  const handleAdd = () => {
    for (const g of item.modifierGroups ?? []) {
      if (g.required && (selections[g.title] || []).length === 0) {
        haptics.notificationError();
        Alert.alert(t('customize.selectionRequired'), t('customize.selectionRequiredMsg', { group: g.title }));
        return;
      }
    }
    haptics.heavy();
    const notes = instructions.trim();
    if (onAdd) {
      onAdd(selectedModifiers, notes, quantity);
      onClose();
      return;
    }
    const run = (clear: boolean) => {
      if (clear) clearAndAddItem(item, restaurant, selectedModifiers, notes, quantity);
      else addItem(item, restaurant, selectedModifiers, notes, quantity);
      onClose();
    };
    if (cartRestaurant && cartRestaurant.id !== restaurant.id) {
      Alert.alert(
        t('cart.conflictTitle'),
        t('cart.conflictBody').replace('{newRest}', restaurant.name).replace('{oldRest}', cartRestaurant.name),
        [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('cart.conflictConfirm'), style: 'destructive', onPress: () => run(true) },
        ]
      );
    } else {
      run(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('common.cancel')} />
          <View style={[styles.sheet, { backgroundColor: colors.background }]}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}>
              <View style={[styles.imageWrap, { backgroundColor: colors.surfaceAlt }]}>
                <Image source={{ uri: sizedImage(item.imageUrl, 480) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
              </View>

              <View style={styles.body}>
                <Text style={[type.h1, { color: colors.foreground }]}>{item.name}</Text>
                <Text style={[type.h3, { color: colors.primary, marginTop: 4 }]}>€{item.price.toFixed(2)}</Text>
                {item.description ? (
                  <Text style={[type.body, { color: colors.mutedForeground, marginTop: space.xs }]}>{item.description}</Text>
                ) : null}
              </View>

              {item.modifierGroups?.map((group) => {
                const chosen = selections[group.title] || [];
                return (
                  <View key={group.title} style={[styles.group, { borderTopColor: colors.border }]}>
                    <View style={styles.groupHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={[type.h3, { color: colors.foreground }]}>{group.title}</Text>
                        <Text style={[type.small, { color: colors.mutedForeground, marginTop: 2 }]}>
                          {group.multiSelect ? t('customize.chooseAny') : t('customize.chooseOne')}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.tag,
                          { backgroundColor: group.required ? colors.primaryLight : colors.surfaceAlt },
                        ]}
                      >
                        <Text style={[styles.tagText, { color: group.required ? colors.primary : colors.mutedForeground }]}>
                          {group.required ? t('customize.required') : t('customize.optional')}
                        </Text>
                      </View>
                    </View>

                    {group.choices.map((choice) => {
                      const active = chosen.includes(choice.name);
                      return (
                        <Pressable
                          key={choice.name}
                          onPress={() => select(group.title, choice, group.multiSelect)}
                          style={styles.choice}
                          accessibilityRole={group.multiSelect ? 'checkbox' : 'radio'}
                          accessibilityState={{ checked: active }}
                        >
                          <View
                            style={[
                              group.multiSelect ? styles.checkbox : styles.radio,
                              { borderColor: active ? colors.primary : colors.border, backgroundColor: active && group.multiSelect ? colors.primary : 'transparent' },
                            ]}
                          >
                            {active && group.multiSelect && <Ionicons name="checkmark" size={15} color="#fff" />}
                            {active && !group.multiSelect && <View style={[styles.radioDot, { backgroundColor: colors.primary }]} />}
                          </View>
                          <Text style={[type.body, { color: colors.foreground, flex: 1 }]}>{choice.name}</Text>
                          {choice.price > 0 && (
                            <Text style={[type.smallBold, { color: colors.mutedForeground }]}>+€{choice.price.toFixed(2)}</Text>
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                );
              })}

              <View style={[styles.group, { borderTopColor: colors.border }]}>
                <Text style={[type.h3, { color: colors.foreground, marginBottom: space.sm }]}>{t('customize.specialInstructions')}</Text>
                <TextInput
                  style={[
                    styles.input,
                    { color: colors.foreground, backgroundColor: colors.surfaceAlt, borderColor: focused ? colors.primary : 'transparent' },
                  ]}
                  placeholder={t('customize.instructionsPlaceholder')}
                  placeholderTextColor={colors.muted}
                  value={instructions}
                  onChangeText={setInstructions}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  multiline
                  maxLength={200}
                />
              </View>
            </ScrollView>

            <IconButton
              icon="close"
              variant="floating"
              size={38}
              onPress={() => {
                haptics.light();
                onClose();
              }}
              accessibilityLabel={t('common.cancel')}
              style={styles.close}
            />

            <View style={[styles.footer, { paddingBottom: insets.bottom + space.sm, backgroundColor: colors.background, borderTopColor: colors.border }]}>
              <View style={[styles.stepper, { backgroundColor: colors.surfaceAlt }]}>
                <Pressable
                  onPress={() => {
                    haptics.light();
                    setQuantity((q) => Math.max(1, q - 1));
                  }}
                  style={styles.stepBtn}
                  accessibilityLabel="−"
                  disabled={quantity <= 1}
                >
                  <Ionicons name="remove" size={20} color={quantity <= 1 ? colors.muted : colors.foreground} />
                </Pressable>
                <Text style={[styles.qty, { color: colors.foreground }]}>{quantity}</Text>
                <Pressable
                  onPress={() => {
                    haptics.light();
                    setQuantity((q) => Math.min(50, q + 1));
                  }}
                  style={styles.stepBtn}
                  accessibilityLabel="+"
                >
                  <Ionicons name="add" size={20} color={colors.foreground} />
                </Pressable>
              </View>
              <PressableScale onPress={handleAdd} style={[styles.addBtn, { backgroundColor: colors.primary }]} accessibilityRole="button">
                <Text style={styles.addText}>{addLabel ?? t('customize.addToBasket')}</Text>
                <Text style={styles.addText}>€{totalPrice.toFixed(2)}</Text>
              </PressableScale>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '92%', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, overflow: 'hidden' },
  imageWrap: { width: '100%', aspectRatio: 16 / 10 },
  close: { position: 'absolute', top: space.md, right: space.md },
  body: { padding: space.md, paddingTop: space.lg },
  group: { marginHorizontal: space.md, paddingVertical: space.md, borderTopWidth: StyleSheet.hairlineWidth },
  groupHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, marginBottom: space.xs },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  tagText: { fontSize: 11, fontFamily: font.bold },
  choice: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 12 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  input: {
    minHeight: 72,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: font.medium,
    textAlignVertical: 'top',
    outlineStyle: 'none',
  } as any,
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', height: 52, borderRadius: radius.pill, paddingHorizontal: 4 },
  stepBtn: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  qty: { minWidth: 22, textAlign: 'center', fontSize: 16, fontFamily: font.bold },
  addBtn: {
    flex: 1,
    height: 52,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
  },
  addText: { color: '#fff', fontSize: 16, fontFamily: font.bold },
});
