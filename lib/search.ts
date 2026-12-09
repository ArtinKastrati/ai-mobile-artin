import type { MenuItem, Restaurant } from '@/data/mockData';

/**
 * Lower-cases text and removes accents, so "qofte" matches "Qoftë" and
 * "cokollate" matches "Çokollatë" (phone keyboards often skip ë/ç).
 */
export function normalize(text: string | undefined | null): string {
  return (text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** Splits a search into words; every word must appear somewhere in the text. */
export function matchesQuery(fields: (string | undefined | null)[], query: string): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  const haystack = normalize(fields.join(' '));
  return words.every((w) => haystack.includes(w));
}

/** Upper bound of a delivery time like "10-20 min" → 20 (NaN if unknown). */
export function maxDeliveryMinutes(deliveryTime: string | undefined | null): number {
  const nums = (deliveryTime ?? '').match(/\d+/g);
  return nums ? Number(nums[nums.length - 1]) : NaN;
}

export type SearchFilters = {
  freeDelivery: boolean;
  fast: boolean;      // arrives within 20 minutes
  topRated: boolean;  // 4.5★ or more, with at least one review
};

export const NO_FILTERS: SearchFilters = { freeDelivery: false, fast: false, topRated: false };

export function passesFilters(r: Restaurant, f: SearchFilters): boolean {
  if (f.freeDelivery && r.deliveryFee > 0) return false;
  if (f.fast && !(maxDeliveryMinutes(r.deliveryTime) <= 20)) return false;
  if (f.topRated && !(r.reviewCount > 0 && r.rating >= 4.5)) return false;
  return true;
}

/**
 * Finds restaurants and dishes for a text query and/or a category id.
 * Restaurants match on name, cuisine and category; dishes on name,
 * description and category. Filters apply to restaurants, and to dishes
 * through the restaurant that sells them.
 */
export function search(
  restaurants: Restaurant[],
  menuItems: MenuItem[],
  query: string,
  category: string | null,
  filters: SearchFilters,
  categoryLabel: (id: string) => string
) {
  const byId = new Map(restaurants.map((r) => [r.id, r]));
  const hasQuery = normalize(query).length > 0;

  const matchedRestaurants = restaurants.filter((r) => {
    if (!passesFilters(r, filters)) return false;
    if (category && !(r.categories ?? []).includes(category)) return false;
    if (!hasQuery) return category !== null;
    const catNames = (r.categories ?? []).map(categoryLabel);
    return matchesQuery([r.name, r.cuisine, ...(r.categories ?? []), ...catNames], query);
  });

  const matchedDishes = hasQuery
    ? menuItems.filter((m) => {
        const r = byId.get(m.restaurantId);
        if (!r || !passesFilters(r, filters)) return false;
        if (category && !(r.categories ?? []).includes(category)) return false;
        return matchesQuery([m.name, m.description, m.category], query);
      })
    : [];

  return { restaurants: matchedRestaurants, dishes: matchedDishes };
}
