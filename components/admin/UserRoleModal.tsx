import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { haptics } from '@/lib/haptics';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import type { Profile, UserRole } from '@/context/AuthContext';
import type { Restaurant } from '@/data/mockData';
import { FormModal } from './FormModal';
import { ChipSelect } from './ChipSelect';
import { adminStyles as styles } from './styles';

const PURPLE = '#7C3AED';

type Props = {
  visible: boolean;
  user: Profile | null;
  restaurants: Restaurant[];
  onClose: () => void;
  /** restaurantId is set only for restaurant managers and employees */
  onSave: (role: UserRole, restaurantId: string | null) => void;
};

export function UserRoleModal({ visible, user, restaurants, onClose, onSave }: Props) {
  const colors = useColors();
  const { t } = usePreferences();
  const [role, setRole] = useState<UserRole>('client');
  const [restaurantId, setRestaurantId] = useState('');

  useEffect(() => {
    if (!visible) return;
    setRole(user?.role ?? 'client');
    setRestaurantId(user?.restaurant_id || restaurants[0]?.id || '');
  }, [visible, user, restaurants]);

  const worksAtRestaurant = role === 'restaurant_admin' || role === 'employee';

  return (
    <FormModal
      visible={visible}
      title={t('admin.manageUserRole')}
      submitLabel={t('admin.saveChanges')}
      accent={PURPLE}
      onClose={onClose}
      onSubmit={() => { haptics.heavy(); onSave(role, worksAtRestaurant ? restaurantId : null); }}
    >
      <View style={styles.formGroup}>
        <Text style={[styles.formLabel, { color: colors.mutedForeground }]}>{t('admin.userDetails')}</Text>
        <Text style={{ fontSize: 15, fontFamily: 'Nunito_700Bold', color: colors.foreground }}>
          {user?.full_name || t('admin.noName')}
        </Text>
        <Text style={{ fontSize: 13, fontFamily: 'Nunito_400Regular', color: colors.muted }}>{user?.email}</Text>
      </View>

      <ChipSelect<UserRole>
        label={t('admin.selectRole')}
        options={[
          { label: t('admin.roleSuperAdmin'), value: 'admin' },
          { label: t('admin.roleRestaurantAdmin'), value: 'restaurant_admin' },
          { label: t('admin.roleEmployee'), value: 'employee' },
          { label: t('admin.roleClient'), value: 'client' },
        ]}
        selected={role}
        onSelect={setRole}
        activeColor={PURPLE}
      />

      {worksAtRestaurant && (
        <ChipSelect
          label={t('admin.assignRestaurant')}
          options={restaurants.map((r) => ({ label: r.name, value: r.id }))}
          selected={restaurantId}
          onSelect={setRestaurantId}
          activeColor={PURPLE}
        />
      )}
    </FormModal>
  );
}
