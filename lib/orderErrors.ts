/**
 * The database refuses some orders on purpose (see supabase/launch-features.sql).
 * Its messages start with a code; this turns them into a translation key.
 */
export function orderErrorKey(message: string): string | null {
  if (message.includes('SOLD_OUT')) return 'checkout.errorSoldOut';
  if (message.includes('CLOSED')) return 'checkout.errorClosed';
  if (message.includes('SCHEDULE')) return 'checkout.errorSchedule';
  if (message.includes('CREDIT')) return 'checkout.errorCredit';
  return null;
}
