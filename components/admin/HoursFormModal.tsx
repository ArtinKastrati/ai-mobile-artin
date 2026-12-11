import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Switch, Pressable, StyleSheet, Platform } from 'react-native';
import { Alert } from '@/lib/alert';
import { haptics } from '@/lib/haptics';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import type { OpeningHours } from '@/data/mockData';
import { DEFAULT_HOURS } from '@/lib/hours';
import { font, radius, space, type } from '@/constants/theme';
import { FormModal, SwitchRow } from './FormModal';

type Props = {
  visible: boolean;
  restaurantName: string;
  hours: OpeningHours | undefined;
  onClose: () => void;
  onSave: (hours: OpeningHours | null) => void;
};

type Row = { on: boolean; open: string; close: string };
const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;

const normalise = (v: string) => {
  const m = v.trim().match(TIME);
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
};

function TimeInput({ value, onChange, label, colors }: { value: string; onChange: (v: string) => void; label: string; colors: ReturnType<typeof useColors> }) {
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder="10:00"
      placeholderTextColor={colors.muted}
      keyboardType="numbers-and-punctuation"
      maxLength={5}
      accessibilityLabel={label}
      style={[styles.time, { color: colors.foreground, backgroundColor: colors.surfaceAlt }]}
    />
  );
}

/** Weekly opening hours. Times are Kosovo time; a close earlier than open means after midnight. */
export function HoursFormModal({ visible, restaurantName, hours, onClose, onSave }: Props) {
  const colors = useColors();
  const { t } = usePreferences();
  const [alwaysOpen, setAlwaysOpen] = useState(true);
  const [rows, setRows] = useState<Record<number, Row>>({});

  useEffect(() => {
    if (!visible) return;
    const source = hours ?? DEFAULT_HOURS;
    setAlwaysOpen(!hours);
    setRows(
      Object.fromEntries(
        ORDER.map((d) => {
          const h = source[String(d) as '0'];
          return [d, { on: !!h, open: h?.open ?? '10:00', close: h?.close ?? '23:00' }];
        })
      )
    );
  }, [visible, hours]);

  const update = (d: number, patch: Partial<Row>) => setRows((prev) => ({ ...prev, [d]: { ...prev[d], ...patch } }));

  const copyMonday = () => {
    haptics.light();
    const mon = rows[1];
    setRows(Object.fromEntries(ORDER.map((d) => [d, { ...mon }])));
  };

  const submit = () => {
    if (alwaysOpen) return onSave(null);
    const result: OpeningHours = {};
    for (const d of ORDER) {
      const r = rows[d];
      if (!r?.on) continue;
      const open = normalise(r.open);
      const close = normalise(r.close);
      if (!open || !close || open === close) {
        Alert.alert(t('common.error'), t('hours.invalidTime', { day: t(`hours.dayLong${d}`) }));
        return;
      }
      result[String(d) as '0'] = { open, close };
    }
    onSave(result);
  };

  return (
    <FormModal visible={visible} title={`${t('hours.title')} · ${restaurantName}`} submitLabel={t('common.save')} onClose={onClose} onSubmit={submit}>
      <SwitchRow label={t('hours.alwaysOpen')} value={alwaysOpen} onChange={setAlwaysOpen} />
      {!alwaysOpen && (
        <View style={{ gap: 6 }}>
          <Text style={[type.caption, { color: colors.mutedForeground }]}>{t('hours.editorHint')}</Text>
          {ORDER.map((d) => {
            const r = rows[d];
            if (!r) return null;
            return (
              <View key={d} style={[styles.row, { borderBottomColor: colors.border }]}>
                <Text style={[type.bodyBold, styles.day, { color: r.on ? colors.foreground : colors.mutedForeground }]}>{t(`hours.dayShort${d}`)}</Text>
                <Switch
                  value={r.on}
                  onValueChange={(on) => update(d, { on })}
                  thumbColor="#fff"
                  trackColor={{ true: colors.primary, false: colors.border }}
                  accessibilityLabel={t(`hours.dayLong${d}`)}
                  {...(Platform.OS === 'web' ? ({ activeThumbColor: '#fff' } as any) : {})}
                />
                {r.on ? (
                  <View style={styles.times}>
                    <TimeInput colors={colors} value={r.open} onChange={(v) => update(d, { open: v })} label={`${t(`hours.dayLong${d}`)} ${t('hours.opens')}`} />
                    <Text style={{ color: colors.mutedForeground }}>–</Text>
                    <TimeInput colors={colors} value={r.close} onChange={(v) => update(d, { close: v })} label={`${t(`hours.dayLong${d}`)} ${t('hours.closes')}`} />
                  </View>
                ) : (
                  <Text style={[type.small, { color: colors.mutedForeground, flex: 1, textAlign: 'right' }]}>{t('hours.closedDay')}</Text>
                )}
              </View>
            );
          })}
          <Pressable onPress={copyMonday} accessibilityRole="button" style={[styles.copy, { backgroundColor: colors.primaryLight }]}>
            <Text style={[type.smallBold, { color: colors.primary }]}>{t('hours.copyMonday')}</Text>
          </Pressable>
        </View>
      )}
    </FormModal>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  day: { width: 40 },
  times: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  time: { width: 64, height: 38, borderRadius: radius.md, textAlign: 'center', fontFamily: font.semibold, fontSize: 15 },
  copy: { alignSelf: 'flex-start', paddingHorizontal: 12, height: 34, borderRadius: radius.pill, justifyContent: 'center', marginTop: 4 },
});
