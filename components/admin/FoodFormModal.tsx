import React, { useEffect, useState } from 'react';
import { TextInput } from 'react-native';
import { Alert } from '@/lib/alert';
import { haptics } from '@/lib/haptics';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import type { MenuItem, ModifierGroup, Restaurant } from '@/data/mockData';
import { FormModal, SwitchRow } from './FormModal';
import { FormField } from './FormField';
import { ChipSelect } from './ChipSelect';
import { ModifierGroupsEditor } from './ModifierGroupsEditor';
import { adminStyles as styles } from './styles';

const FOOD_CATEGORIES = [
  'Burgers', 'Pizzas', 'Chicken', 'Sides', 'Nigiri', 'Rolls', 'Bowls', 'Cakes', 'Coffee',
  'Pasta', 'Salads', 'Drinks', 'Desserts', 'Sandwiches', 'Seafood',
];
const DEFAULT_FOOD_IMAGE = 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400&auto=format&fit=crop';

type Props = {
  visible: boolean;
  /** The dish being edited, or null to add a new one */
  item: MenuItem | null;
  restaurants: Restaurant[];
  /** Restaurant managers can only add dishes to their own restaurant */
  lockedRestaurantId: string | null;
  onClose: () => void;
  onSave: (dish: Omit<MenuItem, 'id'>, id?: string) => void;
};

export function FoodFormModal({ visible, item, restaurants, lockedRestaurantId, onClose, onSave }: Props) {
  const colors = useColors();
  const { t } = usePreferences();

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState('');
  const [category, setCategory] = useState('Burgers');
  const [customCategory, setCustomCategory] = useState(false);
  const [restaurantId, setRestaurantId] = useState('');
  const [popular, setPopular] = useState(false);
  const [groups, setGroups] = useState<ModifierGroup[]>([]);

  // Fill the form each time it opens
  useEffect(() => {
    if (!visible) return;
    setName(item?.name ?? '');
    setPrice(item ? String(item.price) : '');
    setDescription(item?.description ?? '');
    setImage(item?.imageUrl ?? '');
    setCategory(item?.category ?? 'Burgers');
    setCustomCategory(!!item && !FOOD_CATEGORIES.includes(item.category));
    setRestaurantId(lockedRestaurantId ?? item?.restaurantId ?? restaurants[0]?.id ?? '');
    setPopular(!!item?.popular);
    setGroups(item?.modifierGroups ? JSON.parse(JSON.stringify(item.modifierGroups)) : []);
  }, [visible, item, lockedRestaurantId, restaurants]);

  const submit = () => {
    if (!name.trim() || !price.trim() || !restaurantId) {
      Alert.alert(t('common.error'), t('auth.fillAllFields'));
      return;
    }
    haptics.heavy();
    // Drop option groups / choices that were left empty
    const cleaned = groups
      .filter((g) => g.title.trim())
      .map((g) => ({
        ...g,
        title: g.title.trim(),
        choices: g.choices.filter((c) => c.name.trim()).map((c) => ({ ...c, name: c.name.trim() })),
      }));
    onSave(
      {
        restaurantId,
        name,
        description,
        price: parseFloat(price) || 0,
        imageUrl: image.trim() || DEFAULT_FOOD_IMAGE,
        category,
        popular,
        modifierGroups: cleaned.length > 0 ? cleaned : undefined,
      },
      item?.id
    );
  };

  return (
    <FormModal
      visible={visible}
      title={item ? t('admin.editFoodItem') : t('admin.addFoodItem')}
      submitLabel={t('admin.saveMenuItem')}
      onClose={onClose}
      onSubmit={submit}
    >
      <FormField label={t('admin.foodName')} value={name} onChangeText={setName} />
      <FormField label={t('admin.price')} value={price} onChangeText={setPrice} keyboardType="numeric" />
      <FormField label={t('admin.description')} value={description} onChangeText={setDescription} multiline numberOfLines={2} />
      <FormField label={t('admin.imageUrl')} value={image} onChangeText={setImage} autoCapitalize="none" />

      <ChipSelect
        label={t('admin.category')}
        options={FOOD_CATEGORIES.map((c) => ({ label: c, value: c }))}
        selected={customCategory ? null : category}
        onSelect={(c) => { setCategory(c); setCustomCategory(false); }}
        extra={{ label: t('admin.other'), active: customCategory, onPress: () => { setCustomCategory(true); setCategory(''); } }}
      />
      {customCategory && (
        <TextInput
          style={[styles.formInput, { color: colors.foreground, backgroundColor: colors.background, borderColor: colors.primary, marginTop: -6 }]}
          placeholder={t('admin.customCategoryPlaceholder')}
          placeholderTextColor={colors.muted}
          value={category}
          onChangeText={setCategory}
          autoFocus
        />
      )}

      {!lockedRestaurantId && (
        <ChipSelect
          label={t('admin.restaurantRequired')}
          options={restaurants.map((r) => ({ label: r.name, value: r.id }))}
          selected={restaurantId}
          onSelect={setRestaurantId}
        />
      )}

      <ModifierGroupsEditor groups={groups} onChange={setGroups} />
      <SwitchRow label={t('admin.markAsPopular')} value={popular} onChange={setPopular} />
    </FormModal>
  );
}
