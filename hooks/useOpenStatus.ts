import type { OpeningHours } from '@/data/mockData';
import { usePreferences } from '@/context/PreferencesContext';
import { formatKosovoTime, kosovoDayKey, kosovoTime, openStatus } from '@/lib/hours';
import { useNow } from './useNow';

/**
 * Whether a restaurant is open now, with a short label such as
 * "Open until 23:00", "Closes at 22:30", "Opens 11:00" or "Opens Fri 18:00".
 */
export function useOpenStatus(hours: OpeningHours | undefined) {
  const now = useNow();
  const { t } = usePreferences();
  const status = openStatus(hours, now);

  if (status.open) {
    if (!hours || !status.closesAt) return { open: true, label: t('hours.open'), closingSoon: false };
    const soon = status.closesAt.getTime() - now.getTime() <= 45 * 60_000;
    return {
      open: true,
      closingSoon: soon,
      label: t(soon ? 'hours.closesAt' : 'hours.openUntil', { time: formatKosovoTime(status.closesAt) }),
    };
  }

  const at = status.opensAt;
  if (!at) return { open: false, label: t('hours.closed'), closingSoon: false };
  const time = formatKosovoTime(at);
  const today = kosovoDayKey(now);
  const tomorrow = kosovoDayKey(new Date(now.getTime() + 24 * 60 * 60_000));
  const day = kosovoDayKey(at);
  const label =
    day === today
      ? t('hours.opensAt', { time })
      : day === tomorrow
      ? t('hours.opensTomorrow', { time })
      : t('hours.opensOn', { day: t(`hours.dayShort${kosovoTime(at).dow}`), time });
  return { open: false, label, closingSoon: false };
}

/** "Today 14:30", "Tomorrow 12:00" or "Sat 12:30" (Kosovo time). */
export function formatWhen(iso: string, t: (key: string, vars?: Record<string, string | number>) => string, now: Date = new Date()): string {
  const d = new Date(iso);
  const k = kosovoDayKey(d);
  const day =
    k === kosovoDayKey(now)
      ? t('hours.today')
      : k === kosovoDayKey(new Date(now.getTime() + 86_400_000))
      ? t('hours.tomorrow')
      : t(`hours.dayShort${kosovoTime(d).dow}`);
  return `${day} ${formatKosovoTime(d)}`;
}
