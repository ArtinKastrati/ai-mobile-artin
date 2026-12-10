# 🍔 FoodRush

A modern food delivery mobile app built with **React Native + Expo**, featuring restaurant discovery, menu browsing, cart management, and user authentication with role-based access. All data is persisted live in **Supabase**.

## Features

- **Discover** — Browse featured and categorized restaurants (live from Supabase)
- **Search** — Restaurants and dishes, accent-insensitive ("qofte" finds "Qoftë"), categories, filters (free delivery, under 20 min, 4.5★+), recent searches
- **Cart** — Add items with customization modifiers, adjust quantities, checkout flow
- **Orders** — View order history and live status tracking (synced to Supabase)
- **Reviews** — Post restaurant reviews and ratings (stored in Supabase)
- **Favorites** — Bookmark restaurants (persisted per user in Supabase)
- **Addresses** — Manage saved delivery addresses (synced to Supabase)
- **Auth** — Sign up / sign in with email & password (Supabase Auth)
- **Roles** — `client`, `admin`, `restaurant_admin`, and `employee`
- **Admin Panel** — Manage users, restaurants, menu items, and order status by role
- **Installable web app** — Add to home screen from the browser; opens offline
- **English & Albanian**, light & dark theme

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | React Native + Expo SDK 54 |
| Navigation | Expo Router v6 (file-based) |
| Backend / Auth / DB | Supabase (PostgreSQL) |
| Animations | React Native Reanimated |
| Fonts | Google Fonts – Nunito |
| Storage | Supabase + AsyncStorage fallback |

## Project Structure

```
app/
  (tabs)/          # Bottom tab screens: Discover, Search, Orders, Profile
  restaurant/[id]  # Dynamic restaurant detail page
  auth.tsx         # Sign in / Sign up modal
  checkout.tsx     # Checkout modal
  admin.tsx        # Admin dashboard (admin role only)
components/        # Reusable UI components
  admin/           # Admin forms (dish, restaurant, user role) and their parts
context/           # Auth, cart, data, notification, and preferences contexts
hooks/             # useColors (theme)
lib/               # Supabase client, search, image sizing, alerts, haptics
data/              # Seed data (restaurants, menu items)
public/            # Web: index.html, manifest, service worker, install icons
scripts/           # Icon generator, search tests
supabase/          # Security rules, seed data and its generator
```

## Getting Started

### Prerequisites
- Node.js 20+
- A [Supabase](https://supabase.com) project

### Environment Variables

Create a `.env` file in the project root:

```
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

### Supabase Setup

Run all of the following SQL blocks in your Supabase **SQL Editor** (Dashboard → SQL Editor → New Query).

#### 1. Profiles & Auth

```sql
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  full_name text,
  email text,
  role text not null default 'client'
    check (role in ('client', 'admin', 'restaurant_admin', 'employee')),
  restaurant_id text,
  created_at timestamptz default now()
);

alter table public.profiles enable row level security;

create or replace function public.is_admin()
returns boolean security definer as $$
begin
  return exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
end;
$$ language plpgsql;

create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id or public.is_admin());

create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id or public.is_admin());

create policy "Users can insert own profile" on public.profiles
  for insert with check (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (new.id, new.raw_user_meta_data->>'full_name', new.email, 'client');
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
```

#### 2. Restaurants

```sql
create table public.restaurants (
  id text primary key,
  name text not null,
  cuisine text,
  rating numeric default 0,
  review_count int default 0,
  delivery_time text,
  delivery_fee numeric default 0,
  min_order numeric default 0,
  image_url text,
  categories text[],
  featured boolean default false,
  price_range text,
  description text
);

-- Access rules (public read, admin-only write) are added in step 8
alter table public.restaurants enable row level security;
```

#### 3. Menu Items

```sql
create table public.menu_items (
  id text primary key,
  restaurant_id text references public.restaurants(id) on delete cascade,
  name text not null,
  description text,
  price numeric,
  image_url text,
  category text,
  popular boolean default false,
  modifier_groups jsonb
);

-- Access rules (public read, admin / restaurant manager write) are added in step 8
alter table public.menu_items enable row level security;
```

#### 4. Orders

```sql
create table public.orders (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  restaurant_id text references public.restaurants(id),
  items text[],
  items_raw jsonb,
  reviewed boolean default false,
  total numeric,
  status text default 'pending',
  date text,
  address_label text,
  address_details text,
  discount_applied numeric,
  promo_code_used text,
  payment_method text,
  created_at timestamptz default now()
);

alter table public.orders enable row level security;

create policy "Users see own orders" on public.orders
  for select using (auth.uid() = user_id or public.is_admin());

create policy "Users insert own orders" on public.orders
  for insert with check (auth.uid() = user_id);

create policy "Users update own orders" on public.orders
  for update using (auth.uid() = user_id or public.is_admin());
```

#### 5. Reviews

```sql
create table public.reviews (
  id text primary key,
  restaurant_id text references public.restaurants(id) on delete cascade,
  user_id uuid references auth.users(id),
  user_name text,
  rating int,
  comment text,
  date text,
  created_at timestamptz default now()
);

alter table public.reviews enable row level security;

create policy "Public read" on public.reviews
  for select using (true);

-- Insert rule (signed-in users post as themselves) is added in step 8
```

#### 6. Favorites

```sql
create table public.user_favorites (
  user_id uuid references auth.users(id) on delete cascade,
  restaurant_id text references public.restaurants(id) on delete cascade,
  primary key (user_id, restaurant_id)
);

alter table public.user_favorites enable row level security;

create policy "Users manage own favorites" on public.user_favorites
  for all using (auth.uid() = user_id);
```

#### 7. Addresses

```sql
create table public.user_addresses (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  label text,
  details text,
  notes text
);

alter table public.user_addresses enable row level security;

create policy "Users manage own addresses" on public.user_addresses
  for all using (auth.uid() = user_id);
```

#### 8. Security rules (required)

Run the whole of [`supabase/security-fix.sql`](supabase/security-fix.sql) in the SQL Editor. It:

- stops users from changing their own `role` (only admins can)
- makes restaurants / menu items read-only except for admins and that restaurant's manager
- makes reviews post under the signed-in user only, and keeps each restaurant's rating and review count in sync automatically
- lets customers only mark their own orders as reviewed; status changes are for admins and that restaurant's staff
- lets restaurant managers and employees see their restaurant's orders

It is safe to run again, and it also fixes a database created with an older version of this README.

Then run [`supabase/realtime.sql`](supabase/realtime.sql). It turns on live updates for orders, so customers see status changes (Preparing, On the way, Delivered…) and get a notification without reloading. Customers only receive their own orders.

#### 9. Seed data

Run [`supabase/seed.sql`](supabase/seed.sql) in the SQL Editor to add the restaurants, menu items and sample reviews. After changing `data/mockData.ts`, regenerate it with `node supabase/generate-seed.js`.

#### 10. Promote a user to Admin

```sql
update public.profiles set role = 'admin' where email = 'your@email.com';
```

### Run

```bash
npm install
npx expo start --web --port 8081
# or for mobile
npx expo start
```

The app only reads the catalogue from Supabase; it never writes seed data itself. If Supabase can't be reached, it shows the bundled catalogue from `data/mockData.ts` so the app is still browsable.

## Deployment

The app is deployed to Vercel as a static web SPA. `vercel.json` sets the build:

- **Build command:** `npm run build:web` (runs `expo export --platform web`)
- **Output directory:** `dist`
- All routes are rewritten to `index.html`, so links like `/restaurant/10` work.

In **Vercel → Project → Settings → Environment Variables**, add
`EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` (same values as your `.env`).
They are baked into the app at build time, so redeploy after changing them.

To test the production build locally:

```bash
npm run build:web
npx serve -s dist
```

### Installable web app

The site can be installed to a phone's home screen ("Add to Home Screen" on
iPhone, "Install app" on Android/Chrome) and opens without a connection.
`public/manifest.json` describes the app, and `public/sw.js` (the service
worker) caches the app code and fonts. Restaurant data and photos always come
live from the network. The service worker only runs on the production build,
never on `npx expo start`.

## Checks

```bash
npm run typecheck   # TypeScript
npm test            # search tests (scripts/test-search.js)
```

GitHub runs these plus a full web build on every push and pull request
(`.github/workflows/ci.yml`). A red ❌ on a commit means it would have broken
the site.

## Android & iPhone apps

Native builds use [EAS Build](https://docs.expo.dev/build/introduction/)
(Expo's build service; free tier available). Profiles are in `eas.json`:

| Profile | What you get |
|---|---|
| `preview` | Android `.apk` you can install directly on a phone; iOS simulator build |
| `production` | Android App Bundle for Google Play; iOS build for the App Store (needs an Apple Developer account) |

One-time setup:

```bash
npm install -g eas-cli
eas login
eas init                      # links this project to your Expo account
eas env:create --name EXPO_PUBLIC_SUPABASE_URL --value https://YOUR-PROJECT.supabase.co --environment preview --environment production --visibility plaintext
eas env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value YOUR-ANON-KEY --environment preview --environment production --visibility plaintext
```

Build an Android test app:

```bash
eas build --profile preview --platform android
```

**Address map on Android:** the map uses Google Maps, which needs an API key
([Google Cloud → Maps SDK for Android](https://developers.google.com/maps/documentation/android-sdk/get-api-key)).
Add it with `eas env:create --name GOOGLE_MAPS_API_KEY --value ... --environment preview --environment production --visibility sensitive`.
Without it the app still works: the map is replaced by a note to type the
address. iPhone uses Apple Maps and needs no key.

**App icons** are generated from the Ionicons fast-food glyph:
`python scripts/generate-icons.py` (needs Pillow).

---

Built with Expo + Supabase · FoodRush v1.0.0
