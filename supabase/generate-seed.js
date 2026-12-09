// Generates supabase/seed.sql from data/mockData.ts.
// Usage:  node supabase/generate-seed.js
// Then run supabase/seed.sql in the Supabase SQL Editor.
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'data', 'mockData.ts'), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const mod = { exports: {} };
new Function('module', 'exports', 'require', js)(mod, mod.exports, require);
const { RESTAURANTS, MENU_ITEMS } = mod.exports;

// Marks a value that must be stored as a jsonb column (e.g. modifier_groups),
// so arrays of objects are not mistaken for text[] columns.
const json = (v) => ({ __json: v });

const q = (v) => {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'object' && '__json' in v) {
    return v.__json == null ? 'null' : `${q(JSON.stringify(v.__json))}::jsonb`;
  }
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return `array[${v.map(q).join(', ')}]::text[]`;
  if (typeof v === 'object') return `${q(JSON.stringify(v))}::jsonb`;
  return `'${String(v).replace(/'/g, "''")}'`;
};

const REVIEWS = [
  { id: 'rev1', restaurantId: '1', userName: 'John Doe', rating: 5, comment: 'Best burgers in town! Wagyu beef was cooked to perfection.', date: '2 days ago' },
  { id: 'rev2', restaurantId: '1', userName: 'Sarah Jenkins', rating: 4, comment: 'Loved the bacon stack, but fries were a bit cold.', date: '1 week ago' },
  { id: 'rev3', restaurantId: '2', userName: 'Luca Rossi', rating: 5, comment: 'Real wood-fired Neapolitan pizza. Sauce is sweet and authentic.', date: '3 days ago' },
  { id: 'rev4', restaurantId: '2', userName: 'Elena D.', rating: 4, comment: 'Very tasty Margherita, took slightly longer than expected.', date: '5 days ago' },
];

let out = `-- FoodRush seed data — generated from data/mockData.ts by supabase/generate-seed.js
-- Run in Supabase SQL Editor AFTER security-fix.sql. Safe to run again:
-- it adds missing rows and updates catalogue text/prices/photos, but never
-- deletes anything and never touches ratings (those come from real reviews).

insert into public.restaurants
  (id, name, cuisine, delivery_time, delivery_fee, min_order, image_url, categories, featured, price_range, description)
values
${RESTAURANTS.map((r) => `  (${[r.id, r.name, r.cuisine, r.deliveryTime, r.deliveryFee, r.minOrder, r.imageUrl, r.categories, r.featured ?? false, r.priceRange, r.description].map(q).join(', ')})`).join(',\n')}
on conflict (id) do update set
  name = excluded.name, cuisine = excluded.cuisine, delivery_time = excluded.delivery_time,
  delivery_fee = excluded.delivery_fee, min_order = excluded.min_order, image_url = excluded.image_url,
  categories = excluded.categories, featured = excluded.featured, price_range = excluded.price_range,
  description = excluded.description;

insert into public.menu_items
  (id, restaurant_id, name, description, price, image_url, category, popular, modifier_groups)
values
${MENU_ITEMS.map((m) => `  (${[m.id, m.restaurantId, m.name, m.description, m.price, m.imageUrl, m.category, m.popular ?? false, json(m.modifierGroups ?? null)].map(q).join(', ')})`).join(',\n')}
on conflict (id) do update set
  restaurant_id = excluded.restaurant_id, name = excluded.name, description = excluded.description,
  price = excluded.price, image_url = excluded.image_url, category = excluded.category,
  popular = excluded.popular, modifier_groups = excluded.modifier_groups;

insert into public.reviews (id, restaurant_id, user_name, rating, comment, date)
values
${REVIEWS.map((r) => `  (${[r.id, r.restaurantId, r.userName, r.rating, r.comment, r.date].map(q).join(', ')})`).join(',\n')}
on conflict (id) do nothing;

select public.refresh_restaurant_rating(id) from public.restaurants;
`;

fs.writeFileSync(path.join(__dirname, 'seed.sql'), out);
console.log(`Wrote supabase/seed.sql: ${RESTAURANTS.length} restaurants, ${MENU_ITEMS.length} menu items, ${REVIEWS.length} reviews`);
