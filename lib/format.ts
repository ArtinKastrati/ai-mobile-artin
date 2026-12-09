/**
 * Price ranges are stored as '$', '$$' or '$$$' (cheap → expensive).
 * The app prices everything in euros, so show them with € instead.
 */
export function priceRangeLabel(range: string | undefined | null): string {
  return (range ?? '').replace(/\$/g, '€');
}
