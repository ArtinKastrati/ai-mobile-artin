import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { MapPicker } from '@/components/MapPicker';
import { Alert } from '@/lib/alert';
import { haptics } from '@/lib/haptics';
import { priceRangeLabel } from '@/lib/format';
import { usePreferences } from '@/context/PreferencesContext';
import { CATEGORIES, Restaurant } from '@/data/mockData';
import { FormModal, SwitchRow } from './FormModal';
import { FormField } from './FormField';
import { ChipSelect } from './ChipSelect';

const DEFAULT_RESTAURANT_IMAGE = 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400&auto=format&fit=crop';
// Categories a restaurant can belong to (the same ones search and the home page filter by)
const CATEGORY_IDS = CATEGORIES.map((c) => c.id).filter((id) => id !== 'all');
type PriceRange = '$' | '$$' | '$$$';

type Props = {
  visible: boolean;
  /** The restaurant being edited, or null to add a new one */
  restaurant: Restaurant | null;
  onClose: () => void;
  onSave: (restaurant: Omit<Restaurant, 'id'>, id?: string) => void;
};

export function RestaurantFormModal({ visible, restaurant, onClose, onSave }: Props) {
  const { t } = usePreferences();

  const [name, setName] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [priceRange, setPriceRange] = useState<PriceRange>('$$');
  const [deliveryTime, setDeliveryTime] = useState('20-30 min');
  const [deliveryFee, setDeliveryFee] = useState('');
  const [minOrder, setMinOrder] = useState('');
  const [image, setImage] = useState('');
  const [description, setDescription] = useState('');
  const [featured, setFeatured] = useState(false);
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const colors = useColors();

  // Fill the form each time it opens
  useEffect(() => {
    if (!visible) return;
    setName(restaurant?.name ?? '');
    setCuisine(restaurant?.cuisine ?? '');
    setCategories((restaurant?.categories ?? []).filter((c) => CATEGORY_IDS.includes(c)));
    setPriceRange((restaurant?.priceRange as PriceRange) ?? '$$');
    setDeliveryTime(restaurant?.deliveryTime ?? '20-30 min');
    setDeliveryFee(restaurant ? String(restaurant.deliveryFee) : '');
    setMinOrder(restaurant ? String(restaurant.minOrder) : '');
    setImage(restaurant?.imageUrl ?? '');
    setDescription(restaurant?.description ?? '');
    setFeatured(!!restaurant?.featured);
    setPin(restaurant?.lat != null && restaurant?.lng != null ? { lat: restaurant.lat, lng: restaurant.lng } : null);
  }, [visible, restaurant]);

  const toggleCategory = (id: string) =>
    setCategories((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));

  const submit = () => {
    if (!name.trim() || !cuisine.trim() || categories.length === 0) {
      Alert.alert(t('common.error'), t('auth.fillAllFields'));
      return;
    }
    haptics.heavy();
    onSave(
      {
        name,
        cuisine,
        // rating and review count come from real reviews (database trigger)
        rating: restaurant?.rating ?? 0,
        reviewCount: restaurant?.reviewCount ?? 0,
        deliveryTime,
        deliveryFee: parseFloat(deliveryFee) || 0,
        minOrder: parseFloat(minOrder) || 0,
        imageUrl: image.trim() || DEFAULT_RESTAURANT_IMAGE,
        categories,
        priceRange,
        description,
        featured,
        ...(pin ? { lat: pin.lat, lng: pin.lng } : {}),
      },
      restaurant?.id
    );
  };

  return (
    <FormModal
      visible={visible}
      title={restaurant ? t('admin.editRestaurant') : t('admin.addRestaurant')}
      submitLabel={t('admin.saveRestaurant')}
      onClose={onClose}
      onSubmit={submit}
    >
      <FormField label={t('admin.restaurantName')} value={name} onChangeText={setName} />
      <FormField label={t('admin.cuisineTag')} value={cuisine} onChangeText={setCuisine} placeholder={t('admin.cuisinePlaceholder')} />
      <ChipSelect
        label={t('admin.restaurantCategories')}
        options={CATEGORY_IDS.map((id) => ({ label: t(('home.categories.' + id) as any), value: id }))}
        selected={categories}
        onSelect={toggleCategory}
      />
      <FormField label={t('admin.deliveryTime')} value={deliveryTime} onChangeText={setDeliveryTime} placeholder={t('admin.deliveryTimePlaceholder')} />
      <FormField label={t('admin.deliveryFee')} value={deliveryFee} onChangeText={setDeliveryFee} keyboardType="numeric" />
      <FormField label={t('admin.minOrder')} value={minOrder} onChangeText={setMinOrder} keyboardType="numeric" />
      <FormField label={t('admin.imageUrl')} value={image} onChangeText={setImage} autoCapitalize="none" />
      <FormField label={t('admin.description')} value={description} onChangeText={setDescription} multiline numberOfLines={2} />
      <ChipSelect
        label={t('admin.priceRange')}
        options={(['$', '$$', '$$$'] as PriceRange[]).map((p) => ({ label: priceRangeLabel(p), value: p }))}
        selected={priceRange}
        onSelect={setPriceRange}
      />
      <View style={styles.group}>
        <Text style={[styles.label, { color: colors.mutedForeground }]}>{t('driver.restaurantLocation')}</Text>
        {visible ? (
          <MapPicker
            key={restaurant?.id ?? 'new'}
            initial={restaurant?.lat != null && restaurant?.lng != null ? { lat: restaurant.lat, lng: restaurant.lng } : undefined}
            onLocationChange={(lat, lng) => setPin({ lat, lng })}
          />
        ) : null}
        <Text style={[styles.hint, { color: colors.muted }]}>{t('driver.restaurantLocationHint')}</Text>
      </View>
      <SwitchRow label={t('admin.featuredRestaurant')} value={featured} onChange={setFeatured} />
    </FormModal>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8, marginBottom: 16 },
  label: { fontSize: 13, fontFamily: 'App-SemiBold' },
  hint: { fontSize: 12, fontFamily: 'App-Medium' },
});
