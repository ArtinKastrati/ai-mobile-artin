/**
 * The database refuses some orders on purpose (supabase/launch-features.sql,
 * supabase/order-pricing.sql). Its messages start with a code; this turns
 * them into a translation key.
 */
const CODES: [string, string][] = [
  ['SOLD_OUT', 'checkout.errorSoldOut'],
  ['CLOSED', 'checkout.errorClosed'],
  ['SCHEDULE', 'checkout.errorSchedule'],
  ['CREDIT', 'checkout.errorCredit'],
  ['PRICE_CHANGED', 'checkout.errorPriceChanged'],
  ['PROMO_INVALID', 'checkout.invalidPromoCode'],
  ['PROMO_USED', 'checkout.errorPromoUsed'],
  ['MIN_ORDER', 'checkout.errorMinOrder'],
  ['OPTIONS', 'checkout.errorOptions'],
  ['ITEM', 'checkout.errorItem'],
  ['QUANTITY', 'checkout.errorQuantity'],
  ['EMPTY', 'checkout.errorEmpty'],
];

export function orderErrorKey(message: string): string | null {
  for (const [code, key] of CODES) if (message.startsWith(code + ':') || message.includes(code + ':')) return key;
  return null;
}
