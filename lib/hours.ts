import type { OpeningHours, DayHours } from '@/data/mockData';

/**
 * Opening hours, always in Kosovo time (Europe/Belgrade), whatever the
 * phone's own time zone. The same rules run in the database
 * (public.is_open_at in supabase/launch-features.sql).
 *
 * Hours: weekday ('0' = Sunday) → { open: 'HH:MM', close: 'HH:MM' }.
 * A missing day is closed. close earlier than open = closes after midnight.
 * No hours at all = always open.
 */

export const TIME_ZONE = 'Europe/Belgrade';
const SLOT_MINUTES = 15;
const DAY_KEYS = ['0', '1', '2', '3', '4', '5', '6'] as const;

const partsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const WEEKDAY: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Weekday (0 = Sunday) and minutes since midnight in Kosovo. */
export function kosovoTime(date: Date): { dow: number; minutes: number } {
  const parts = partsFormatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '0';
  return { dow: WEEKDAY[get('weekday')] ?? 0, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};

function dayHours(hours: OpeningHours, dow: number): DayHours | undefined {
  return hours[String(dow) as (typeof DAY_KEYS)[number]];
}

export function isOpenAt(hours: OpeningHours | undefined | null, date: Date): boolean {
  if (!hours) return true;
  const { dow, minutes } = kosovoTime(date);

  const today = dayHours(hours, dow);
  if (today) {
    const o = toMinutes(today.open);
    const c = toMinutes(today.close);
    if (o < c && minutes >= o && minutes < c) return true;
    if (o >= c && minutes >= o) return true;
  }
  const yesterday = dayHours(hours, (dow + 6) % 7);
  if (yesterday) {
    const o = toMinutes(yesterday.open);
    const c = toMinutes(yesterday.close);
    if (o >= c && minutes < c) return true;
  }
  return false;
}

/** Round up to the next 15-minute mark. */
function roundUp(date: Date): Date {
  const step = SLOT_MINUTES * 60_000;
  return new Date(Math.ceil(date.getTime() / step) * step);
}

/** The next moment the restaurant opens (within 7 days), or null. */
export function nextOpening(hours: OpeningHours | undefined | null, from: Date = new Date()): Date | null {
  if (!hours) return null;
  let t = roundUp(from);
  const end = from.getTime() + 7 * 24 * 60 * 60_000;
  while (t.getTime() <= end) {
    if (isOpenAt(hours, t)) return t;
    t = new Date(t.getTime() + SLOT_MINUTES * 60_000);
  }
  return null;
}

/** When it closes next, if open now. */
export function nextClosing(hours: OpeningHours | undefined | null, from: Date = new Date()): Date | null {
  if (!hours || !isOpenAt(hours, from)) return null;
  let t = roundUp(new Date(from.getTime() + 60_000));
  const end = from.getTime() + 2 * 24 * 60 * 60_000;
  while (t.getTime() <= end) {
    if (!isOpenAt(hours, t)) return t;
    t = new Date(t.getTime() + SLOT_MINUTES * 60_000);
  }
  return null;
}

/**
 * Delivery times customers can pick: every 15 minutes while open, from
 * `leadMinutes` from now, for up to 7 days.
 */
export function scheduleSlots(
  hours: OpeningHours | undefined | null,
  from: Date = new Date(),
  leadMinutes = 30,
  days = 7
): Date[] {
  const slots: Date[] = [];
  let t = roundUp(new Date(from.getTime() + leadMinutes * 60_000));
  const end = from.getTime() + days * 24 * 60 * 60_000;
  while (t.getTime() <= end) {
    if (isOpenAt(hours, t)) slots.push(t);
    t = new Date(t.getTime() + SLOT_MINUTES * 60_000);
  }
  return slots;
}

const timeFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** "14:30" in Kosovo time. */
export function formatKosovoTime(date: Date): string {
  return timeFormatter.format(date);
}

/** Kosovo calendar day as "YYYY-MM-DD", for grouping slots by day. */
export function kosovoDayKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export type OpenStatus =
  | { open: true; closesAt: Date | null }
  | { open: false; opensAt: Date | null };

export function openStatus(hours: OpeningHours | undefined | null, now: Date = new Date()): OpenStatus {
  if (isOpenAt(hours, now)) return { open: true, closesAt: nextClosing(hours, now) };
  return { open: false, opensAt: nextOpening(hours, now) };
}

/** Hours for the admin editor: a sensible default week, 10:00–23:00. */
export const DEFAULT_HOURS: OpeningHours = Object.fromEntries(
  DAY_KEYS.map((d) => [d, { open: '10:00', close: '23:00' }])
) as OpeningHours;
