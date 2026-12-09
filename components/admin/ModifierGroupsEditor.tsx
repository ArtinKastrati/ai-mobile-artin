import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import type { ModifierGroup } from '@/data/mockData';
import { adminStyles as styles } from './styles';

type Props = {
  groups: ModifierGroup[];
  onChange: (groups: ModifierGroup[]) => void;
};

/**
 * Edits a dish's option groups (e.g. "Choose your sauce"): title,
 * required / multi-select, and the choices with their extra price.
 */
export function ModifierGroupsEditor({ groups, onChange }: Props) {
  const colors = useColors();
  const { t } = usePreferences();

  const update = (idx: number, changes: Partial<ModifierGroup>) =>
    onChange(groups.map((g, i) => (i === idx ? { ...g, ...changes } : g)));
  const addGroup = () =>
    onChange([...groups, { title: '', required: false, multiSelect: false, choices: [] }]);
  const removeGroup = (idx: number) => onChange(groups.filter((_, i) => i !== idx));
  const addChoice = (gi: number) =>
    update(gi, { choices: [...groups[gi].choices, { name: '', price: 0 }] });
  const updateChoice = (gi: number, ci: number, changes: { name?: string; price?: number }) =>
    update(gi, { choices: groups[gi].choices.map((c, i) => (i === ci ? { ...c, ...changes } : c)) });
  const removeChoice = (gi: number, ci: number) =>
    update(gi, { choices: groups[gi].choices.filter((_, i) => i !== ci) });

  const toggle = (active: boolean, label: string, onPress: () => void) => (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: active }}
      style={[
        styles.modToggleBtn,
        {
          backgroundColor: active ? `${colors.primary}18` : colors.background,
          borderColor: active ? colors.primary : colors.border,
        },
      ]}
    >
      <Ionicons name={active ? 'checkmark-circle' : 'ellipse-outline'} size={15} color={active ? colors.primary : colors.muted} />
      <Text style={[styles.modToggleLabel, { color: active ? colors.primary : colors.muted }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.formGroup}>
      <View style={styles.modGroupHeader}>
        <Text style={[styles.formLabel, { color: colors.mutedForeground }]}>{t('admin.customizationOptions')}</Text>
        <TouchableOpacity onPress={addGroup} style={styles.addGroupBtn}>
          <Ionicons name="add-circle" size={18} color={colors.primary} />
          <Text style={[styles.addGroupBtnText, { color: colors.primary }]}>{t('admin.addGroup')}</Text>
        </TouchableOpacity>
      </View>

      {groups.length === 0 ? (
        <TouchableOpacity onPress={addGroup} style={[styles.emptyGroupBtn, { borderColor: colors.border }]}>
          <Ionicons name="options-outline" size={22} color={colors.muted} />
          <Text style={[styles.emptyGroupText, { color: colors.muted }]}>{t('admin.modifiersHint')}</Text>
        </TouchableOpacity>
      ) : (
        groups.map((group, gi) => (
          <View key={gi} style={[styles.modGroupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.modGroupTitleRow}>
              <TextInput
                style={[styles.modGroupTitleInput, { color: colors.foreground, backgroundColor: colors.background, borderColor: colors.border }]}
                placeholder={t('admin.groupTitlePlaceholder')}
                placeholderTextColor={colors.muted}
                value={group.title}
                onChangeText={(v) => update(gi, { title: v })}
              />
              <TouchableOpacity onPress={() => removeGroup(gi)} style={{ padding: 4 }} accessibilityLabel={t('common.delete')}>
                <Ionicons name="trash-outline" size={18} color={colors.error} />
              </TouchableOpacity>
            </View>

            <View style={styles.modToggleRow}>
              {toggle(group.required, t('customize.required'), () => update(gi, { required: !group.required }))}
              {toggle(group.multiSelect, t('admin.multiSelect'), () => update(gi, { multiSelect: !group.multiSelect }))}
            </View>

            {group.choices.map((choice, ci) => (
              <View key={ci} style={styles.choiceRow}>
                <TextInput
                  style={[styles.choiceNameInput, { color: colors.foreground, backgroundColor: colors.background, borderColor: colors.border }]}
                  placeholder={t('admin.optionNamePlaceholder')}
                  placeholderTextColor={colors.muted}
                  value={choice.name}
                  onChangeText={(v) => updateChoice(gi, ci, { name: v })}
                />
                <TextInput
                  style={[styles.choicePriceInput, { color: colors.foreground, backgroundColor: colors.background, borderColor: colors.border }]}
                  placeholder="+€0"
                  placeholderTextColor={colors.muted}
                  value={choice.price > 0 ? String(choice.price) : ''}
                  onChangeText={(v) => updateChoice(gi, ci, { price: parseFloat(v) || 0 })}
                  keyboardType="numeric"
                />
                <TouchableOpacity onPress={() => removeChoice(gi, ci)} accessibilityLabel={t('common.delete')}>
                  <Ionicons name="close-circle-outline" size={20} color={colors.error} />
                </TouchableOpacity>
              </View>
            ))}

            <TouchableOpacity onPress={() => addChoice(gi)} style={styles.addChoiceBtn}>
              <Ionicons name="add" size={15} color={colors.primary} />
              <Text style={[styles.addChoiceBtnText, { color: colors.primary }]}>{t('admin.addOption')}</Text>
            </TouchableOpacity>
          </View>
        ))
      )}
    </View>
  );
}
