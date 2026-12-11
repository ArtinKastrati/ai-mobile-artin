import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { OpeningHours } from '@/data/mockData';
import { useColors } from '@/hooks/useColors';
import { useNow } from '@/hooks/useNow';
import { usePreferences } from '@/context/PreferencesContext';
import { formatKosovoTime, isOpenAt, kosovoDayKey, kosovoTime, scheduleSlots } from '@/lib/hours';
import { haptics } from '@/lib/haptics';
import { font, radius, space, type } from '@/constants/theme';

type Props = {
  hours: OpeningHours | undefined;
  deliveryTime: string;
  /** ISO time, or null for as soon as possible. */
  value: string | null;
  onChange: (iso: string | null) => void;
};

/** Checkout's "When" section: as soon as possible, or a 15-minute slot within opening hours. */
export function WhenPicker({ hours, deliveryTime, value, onChange }: Props) {
  const colors = useColors();
  const { t } = usePreferences();
  const now = useNow();
  const openNow = isOpenAt(hours, now);
  const slots = useMemo(() => scheduleSlots(hours, now), [hours, now]);

  // slots grouped by Kosovo day
  const days = useMemo(() => {
    const map = new Map<string, Date[]>();
    for (const s of slots) {
      const k = kosovoDayKey(s);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(s);
    }
    return [...map.entries()];
  }, [slots]);

  const [mode, setMode] = useState<'asap' | 'later'>(openNow ? 'asap' : 'later');
  const [dayKey, setDayKey] = useState<string | null>(null);

  // closed now: scheduling is the only choice, and the first slot is picked for you
  useEffect(() => {
    if (!openNow && mode === 'asap') setMode('later');
  }, [openNow, mode]);
  useEffect(() => {
    if (mode === 'later' && !value && slots[0]) onChange(slots[0].toISOString());
    if (mode === 'asap' && value) onChange(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const selectedDay = dayKey ?? (value ? kosovoDayKey(new Date(value)) : days[0]?.[0] ?? null);
  const daySlots = days.find(([k]) => k === selectedDay)?.[1] ?? [];

  const todayKey = kosovoDayKey(now);
  const tomorrowKey = kosovoDayKey(new Date(now.getTime() + 86_400_000));
  const dayLabel = (k: string, sample: Date) =>
    k === todayKey ? t('hours.today') : k === tomorrowKey ? t('hours.tomorrow') : t(`hours.dayShort${kosovoTime(sample).dow}`);

  const Option = ({ id, icon, title, sub, disabled }: { id: 'asap' | 'later'; icon: React.ComponentProps<typeof Ionicons>['name']; title: string; sub: string; disabled?: boolean }) => {
    const selected = mode === id;
    return (
      <Pressable
        onPress={() => {
          if (disabled) return;
          haptics.selection();
          setMode(id);
        }}
        disabled={disabled}
        accessibilityRole="radio"
        accessibilityState={{ checked: selected, disabled }}
        style={[
          styles.option,
          { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primaryLight : colors.background, opacity: disabled ? 0.5 : 1 },
        ]}
      >
        <View style={[styles.optionIcon, { backgroundColor: selected ? colors.primary : colors.surfaceAlt }]}>
          <Ionicons name={icon} size={18} color={selected ? '#fff' : colors.foreground} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[type.bodyBold, { color: colors.foreground }]}>{title}</Text>
          <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={1}>{sub}</Text>
        </View>
        <View style={[styles.radio, { borderColor: selected ? colors.primary : colors.border }]}>
          {selected && <View style={[styles.radioDot, { backgroundColor: colors.primary }]} />}
        </View>
      </Pressable>
    );
  };

  const chosen = value ? new Date(value) : null;

  return (
    <View style={{ gap: space.sm }}>
      <Option id="asap" icon="flash" title={t('hours.asap')} sub={openNow ? deliveryTime : t('hours.closedNow')} disabled={!openNow} />
      <Option
        id="later"
        icon="calendar"
        title={t('hours.later')}
        sub={chosen ? `${dayLabel(kosovoDayKey(chosen), chosen)} · ${formatKosovoTime(chosen)}` : t('hours.pickTime')}
      />

      {mode === 'later' &&
        (slots.length === 0 ? (
          <Text style={[type.small, { color: colors.mutedForeground }]}>{t('hours.noSlots')}</Text>
        ) : (
          <View style={{ gap: space.xs }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {days.map(([k, list]) => {
                const on = k === selectedDay;
                return (
                  <Pressable
                    key={k}
                    onPress={() => {
                      haptics.selection();
                      setDayKey(k);
                      onChange(list[0].toISOString());
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={[styles.dayChip, { backgroundColor: on ? colors.foreground : colors.surfaceAlt }]}
                  >
                    <Text style={[type.smallBold, { color: on ? colors.background : colors.foreground }]}>{dayLabel(k, list[0])}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.grid}>
              {daySlots.map((d) => {
                const iso = d.toISOString();
                const on = value === iso;
                return (
                  <Pressable
                    key={iso}
                    onPress={() => {
                      haptics.selection();
                      onChange(iso);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={[styles.timeChip, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : colors.background }]}
                  >
                    <Text style={[styles.timeText, { color: on ? colors.onPrimary : colors.foreground }]}>{formatKosovoTime(d)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.lg, borderWidth: 1.5 },
  optionIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  chips: { gap: space.xs },
  dayChip: { paddingHorizontal: 14, height: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  timeChip: { width: 72, height: 38, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  timeText: { fontSize: 14, fontFamily: font.semibold },
});
