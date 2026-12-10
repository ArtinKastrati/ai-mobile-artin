/**
 * Price ranges are stored as '$', '$$' or '$$$' (cheap → expensive).
 * The app prices everything in euros, so show them with € instead.
 */
export function priceRangeLabel(range: string | undefined | null): string {
  return (range ?? '').replace(/\$/g, '€');
}

type Translate = (key: string) => string;

const LOCALES: Record<string, string> = { en: 'en-GB', sq: 'sq-AL' };

/**
 * Formats a database timestamp for display, relative to today:
 * "Today, 14:05", "Yesterday, 09:30" or "3 Dec 2026, 18:20".
 * With no timestamp (older local data), falls back to the stored text.
 */
export function formatDateTime(
  iso: string | undefined | null,
  fallback: string,
  t: Translate,
  language: string,
  withTime = true
): string {
  if (!iso) return fallback;
  const date = new Date(iso);
  if (isNaN(date.getTime())) return fallback;

  const locale = LOCALES[language] ?? undefined;
  const time = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86_400_000);

  let day: string;
  if (days === 0) day = t('common.today');
  else if (days === 1) day = t('common.yesterday');
  else
    day = date.toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}),
    });

  return withTime ? `${day}, ${time}` : day;
}
