<div align="center">

<img src="public/icons/icon-192.png" width="96" height="96" alt="FoodRush icon" />

# FoodRush

**Food delivery for Kosovo: fast to order from, fair to pay for, and easy to run a restaurant on.**

[![CI](https://github.com/ArtinKastrati/ai-mobile-artin/actions/workflows/ci.yml/badge.svg)](https://github.com/ArtinKastrati/ai-mobile-artin/actions/workflows/ci.yml)
![Expo SDK 54](https://img.shields.io/badge/Expo-SDK%2054-000020?logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React%20Native-0.81-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3FCF8E?logo=supabase&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-live-000?logo=vercel&logoColor=white)

### [Open the live app →](https://ai-mobile-artin.vercel.app)

One codebase for **iPhone, Android and the web**, in **English and Albanian**, light and dark.

</div>

<br />

<table>
  <tr>
    <td align="center" width="25%"><img src="docs/screenshots/home.jpg" alt="Discover screen" /><br /><sub><b>Discover</b></sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/restaurant.jpg" alt="Restaurant page" /><br /><sub><b>Restaurant</b></sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/stats.jpg" alt="Restaurant stats" /><br /><sub><b>Stats</b></sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/stats-more.jpg" alt="Busy hours and best sellers" /><br /><sub><b>Busy hours & best sellers</b></sub></td>
  </tr>
</table>

---

## Contents

- [What it does](#what-it-does)
- [How it fits together](#how-it-fits-together)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Database setup](#database-setup)
- [Push notifications](#push-notifications)
- [Deployment](#deployment)
- [Checks](#checks)
- [Android & iPhone apps](#android--iphone-apps)

---

## What it does

### For customers

| | |
|---|---|
| 🔎 **Search that forgives** | Restaurants and dishes, accent-free (`qofte` finds *Qoftë*), with categories, filters (free delivery, under 20 min, 4.5★+) and recent searches |
| 🧺 **Basket & checkout** | Dish options (sizes, sauces, extras), notes for the kitchen, saved addresses on a map, cash on delivery |
| 🕒 **Order now or later** | Restaurants have real opening hours in Kosovo time; when one is closed you pick a time and it's prepared for then |
| 📍 **Live order tracking** | Follow your driver on a live map with an arrival estimate that counts down, from pickup to your door |
| 🔔 **Notifications** | Web push in the browser and native push on phones, the moment an order changes |
| 🔑 **Hand-over code** | A 4-digit code on your order page that the driver enters at your door, so nobody else can mark it delivered |
| 💬 **Quick messages** | One-tap messages with your driver: *I'm coming down*, *Leave it at the door*, *I'm outside* |
| 👥 **Order Together** | Share a link, friends add their own food to one live basket, the host checks out once |
| 🎡 **Rush Roulette** | Can't decide? Pick a mood, spin, and it chooses a dish for you |
| ⭐ **Your usual & ratings** | The order you repeat most is one tap away; after delivery you're asked to rate it |
| 🎁 **Invite a friend** | Each person gets a code; when a friend's first order is delivered, both get free delivery |
| 🏷️ **Promo codes** | `FAST20` and `FREE`, each usable once per customer |

### For drivers

| | |
|---|---|
| 🛵 **One shared driver pool** | Every waiting order shows up instantly with distance, travel time, delivery fee and cash to collect. First to accept gets it |
| 🗺️ **Guided delivery** | A map with restaurant and customer, one-tap directions in Google or Apple Maps, then *Picked up* → *Delivered* |
| 🟢 **Online / offline** | Only online drivers get new-delivery alerts and can take orders |
| ⏱️ **Kitchen timing** | Each job shows when the food will be ready, with a "Food is ready" alert, so drivers don't wait at the counter |
| 🔔 **New-job alerts** | A push notification for every new delivery, plus a running total of today's deliveries and fees |
| 🔒 **Location only while working** | Shared only during a delivery with the screen open, visible only to that customer and the restaurant, and deleted when the order is done |

### For restaurants

| | |
|---|---|
| 📋 **Live order board** | New orders arrive instantly with an on-screen alert and a push notification; one tap moves each to the next step |
| ⏱️ **Preparation time** | Start cooking with an estimate (10–45 min) and tap *Food is ready*; drivers and customers see the countdown |
| 📊 **Stats** | Sales, order count and average order with the change from the previous period, sales per day, a busy-hours heatmap and the best-selling dishes, for the last 7 or 30 days |
| 🍔 **Menu editor** | Add and edit dishes, option groups and prices; mark a dish **sold out** in one tap and customers see it immediately |
| ⏰ **Opening hours** | A week editor, including hours that run past midnight |
| 👤 **Roles** | `admin` runs the platform, `restaurant_admin` runs one restaurant, `employee` handles its orders, `driver` delivers, `client` orders food |

### Under the hood

- **The database sets every price.** Dish and option prices, minimum order, promo codes and delivery credits are checked in Postgres. An order with a tampered total is refused, so the app is ready for card payments.
- **Row-level security everywhere.** Customers only ever see their own orders; staff only their restaurant's.
- **Works offline-first on the web.** Installable to the home screen; a service worker caches the app shell.
- **Error monitoring** with Sentry on web and phones, loaded lazily so it doesn't slow the first page.
- **Automatic checks** on every push: type check, unit tests and a full production build.

---

## How it fits together

```mermaid
flowchart LR
    subgraph Clients
        A[iPhone & Android<br/>Expo app]
        W[Web app / PWA<br/>Vercel]
    end
    subgraph Supabase
        DB[(Postgres<br/>RLS · triggers · RPCs)]
        RT[Realtime]
        AU[Auth]
        FN[Edge Function<br/>notify-order]
    end
    A & W -- sign in --> AU
    A & W -- read / place orders --> DB
    DB -- changes --> RT -- live updates --> A & W
    DB -- webhook on orders --> FN
    FN -- Expo push --> A
    FN -- Web Push --> W
    D[Driver's phone<br/>GPS] -- position --> DB
    A & W -. errors .-> S[Sentry]
```

When an order is placed, a database trigger checks the restaurant is open, nothing is sold out, and the price is right, then rewrites the total from the real menu. A webhook then calls `notify-order`, which alerts the restaurant's staff. Every status change after that goes back to the customer, live on screen and as a push notification.

---

## Tech stack

| Layer | Technology |
|---|---|
| App | React Native 0.81 · Expo SDK 54 · TypeScript |
| Navigation | Expo Router v6 (file-based, typed routes) |
| Backend | Supabase: Postgres, Auth, Realtime, Edge Functions (Deno) |
| Notifications | Web Push (VAPID) + Expo push |
| Monitoring | Sentry (`@sentry/react-native`, `@sentry/browser`) |
| Animation | React Native Reanimated |
| Type | Plus Jakarta Sans |
| Hosting | Vercel (web) · EAS Build (phones) |
| CI | GitHub Actions |

---

## Project structure

```text
app/
  (tabs)/            Discover, Search, Orders, Profile
  restaurant/[id]    Restaurant page and menu
  orders/[id]        Live order tracking
  group/[code]       Order Together basket
  profile/           Addresses, payment, invite a friend, help, legal
  checkout.tsx       Checkout, scheduling and promo codes
  order-success.tsx  Order celebration
  admin.tsx          Dashboard: orders, stats, menu, restaurants, users
  driver.tsx         Driver mode: waiting deliveries, live map, pickup and drop-off
components/          UI pieces; admin/ holds the dashboard forms and StatsView
context/             Auth, cart, data, notifications, preferences
hooks/               Theme colours, opening status, push, clock
lib/                 Supabase client, search, hours, pricing, stats, push, monitoring
constants/           Colours, type scale, English and Albanian texts
data/                Bundled catalogue (used to seed the database and as a fallback)
public/              Web manifest, service worker, install icons
supabase/            SQL to set up the database, and the notify-order function
scripts/             Unit tests, icon generator
docs/screenshots/    Images for this README
```

---

## Getting started

**You need** Node.js 20+ and a free [Supabase](https://supabase.com) project.

```bash
git clone https://github.com/ArtinKastrati/ai-mobile-artin.git
cd ai-mobile-artin
npm install
cp .env.example .env      # then fill in your Supabase URL and anon key
```

`.env`:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
# optional: your own Sentry project
# EXPO_PUBLIC_SENTRY_DSN=https://your-key@your-org.ingest.sentry.io/your-project
```

Set up the database (next section), then:

```bash
npm run web       # in the browser at http://localhost:8081
npm start         # scan the QR code with Expo Go on a phone
```

If Supabase can't be reached, the app shows the bundled catalogue from `data/mockData.ts`, so it's always browsable.

---

## Database setup

In Supabase go to **SQL Editor → New query** and run these in order. Every file is safe to run again.

| Step | Run | What it sets up |
|:-:|---|---|
| 1 | The base tables below | Profiles, restaurants, menu, orders, reviews, favourites, addresses |
| 2 | [`supabase/security-fix.sql`](supabase/security-fix.sql) | Access rules for every role; ratings kept in sync from reviews |
| 3 | [`supabase/realtime.sql`](supabase/realtime.sql) | Live order updates |
| 4 | [`supabase/seed.sql`](supabase/seed.sql) | Restaurants, dishes and sample reviews |
| 5 | [`supabase/group-orders.sql`](supabase/group-orders.sql) | Order Together |
| 6 | [`supabase/launch-features.sql`](supabase/launch-features.sql) | Sold out, opening hours, order for later, invites, push tokens |
| 7 | [`supabase/order-pricing.sql`](supabase/order-pricing.sql) | Server-side pricing and once-per-customer promo codes |
| 8 | [`supabase/drivers.sql`](supabase/drivers.sql) | Drivers, map positions and live delivery tracking |
| 9 | [`supabase/delivery-flow.sql`](supabase/delivery-flow.sql) | Preparation time, hand-over codes, quick messages, drivers online/offline |

Make someone a driver from **Dashboard → Users**, or with `update public.profiles set role = 'driver' where email = '…';`.

Then make yourself an admin:

```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

<details>
<summary><b>Step 1: base tables</b> (click to open)</summary>

```sql
-- Profiles & sign-up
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
  return exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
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

-- Restaurants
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
alter table public.restaurants enable row level security;

-- Menu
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
alter table public.menu_items enable row level security;

-- Orders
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

-- Reviews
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
create policy "Public read" on public.reviews for select using (true);

-- Favourites
create table public.user_favorites (
  user_id uuid references auth.users(id) on delete cascade,
  restaurant_id text references public.restaurants(id) on delete cascade,
  primary key (user_id, restaurant_id)
);
alter table public.user_favorites enable row level security;
create policy "Users manage own favorites" on public.user_favorites
  for all using (auth.uid() = user_id);

-- Addresses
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

</details>

After editing `data/mockData.ts`, regenerate the seed with `node supabase/generate-seed.js`.

---

## Push notifications

Optional. Without this the app works the same, just without push alerts.

1. **Keys.** Run `npx web-push generate-vapid-keys`. Put the public key in [`lib/pushConfig.ts`](lib/pushConfig.ts). Keep the private key out of git (for example in `.env.push.local`, which is ignored).
2. **Function.** Deploy it with the [Supabase CLI](https://supabase.com/docs/guides/cli):
   ```bash
   npx supabase functions deploy notify-order --project-ref YOUR-PROJECT-REF --no-verify-jwt
   ```
3. **Secrets.** In **Edge Functions → Secrets** add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:` plus your email) and `WEBHOOK_SECRET` (any long random text).
4. **Webhook.** In **Database → Webhooks**, create one on `public.orders` for **Insert** and **Update** that calls the `notify-order` function, with the HTTP header `x-webhook-secret` set to the same `WEBHOOK_SECRET`.

Web push only works on the production build (the service worker isn't used by the dev server).

---

## Deployment

The web app is deployed on **Vercel** from `main` ([`vercel.json`](vercel.json)):

- **Build:** `npm run build:web` → `dist/`
- Every route falls back to `index.html`, so links like `/restaurant/10` work.
- Add `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` under **Project → Settings → Environment Variables**. They're built into the app, so redeploy after changing them.

Try the production build locally:

```bash
npm run build:web
npx serve -s dist
```

**Install it like an app.** On iPhone use *Share → Add to Home Screen*; on Android/Chrome use *Install app*. [`public/manifest.json`](public/manifest.json) describes it and [`public/sw.js`](public/sw.js) caches the app code and fonts and receives push notifications. Menus, photos and orders always come live from the network.

---

## Checks

```bash
npm run typecheck   # TypeScript
npm test            # search, opening hours, "your usual", order errors, stats
```

GitHub runs both plus a full web build on every push and pull request ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)). A red ❌ on a commit means it would have broken the site.

---

## Android & iPhone apps

Native builds use [EAS Build](https://docs.expo.dev/build/introduction/). Profiles are in [`eas.json`](eas.json):

| Profile | What you get |
|---|---|
| `preview` | Android `.apk` to install directly on a phone; iOS simulator build |
| `production` | Android App Bundle for Google Play; iOS build for the App Store (needs an Apple Developer account) |

One-time setup:

```bash
npm install -g eas-cli
eas login
eas init
eas env:create --name EXPO_PUBLIC_SUPABASE_URL --value https://YOUR-PROJECT.supabase.co --environment preview --environment production --visibility plaintext
eas env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value YOUR-ANON-KEY --environment preview --environment production --visibility plaintext
```

Build an Android test app:

```bash
eas build --profile preview --platform android
```

- **Maps on Android** need a [Google Maps API key](https://developers.google.com/maps/documentation/android-sdk/get-api-key): `eas env:create --name GOOGLE_MAPS_API_KEY --value ... --environment preview --environment production --visibility sensitive`. Without it, customers type their address instead. iPhone uses Apple Maps and needs no key.
- **App icons** are generated with `python scripts/generate-icons.py` (needs Pillow).

---

<div align="center">
<sub>FoodRush · made in Prishtina · © ArtinKastrati</sub>
</div>
