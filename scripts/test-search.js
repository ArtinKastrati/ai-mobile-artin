// Checks lib/search.ts against the real menu data.
// Usage: npm test
const fs = require('fs');
const path = require('path');
const dir = path.resolve(__dirname, '..');
const ts = require(path.join(dir, 'node_modules', 'typescript'));
// '@/lib/x' imports load lib/x.ts too; other '@/' imports become empty stubs.
const load = (rel) => {
  const js = ts.transpileModule(fs.readFileSync(path.join(dir, rel), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const mod = { exports: {} };
  const req = (m) => {
    if (!m.startsWith('@/')) return require(m);
    const file = m.slice(2) + '.ts';
    return m.startsWith('@/lib/') && fs.existsSync(path.join(dir, file)) ? load(file) : {};
  };
  new Function('module', 'exports', 'require', js)(mod, mod.exports, req);
  return mod.exports;
};
const { RESTAURANTS, MENU_ITEMS } = load('data/mockData.ts');
const s = load('lib/search.ts');
const label = (id) => ({ traditional: 'Traditional', burger: 'Burgers', salad: 'Healthy' }[id] || id);
let fail = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fail++; };
const run = (q, cat = null, f = s.NO_FILTERS) => s.search(RESTAURANTS, MENU_ITEMS, q, cat, f, label);

check('"qofte" finds Qoftë', run('qofte').dishes.some((d) => d.name.includes('Qoft')));
check('"cokollate" finds Çokollatë', run('cokollate').dishes.some((d) => d.name.includes('Çokollat')));
check('"chicken burger" finds both word orders', run('chicken burger').dishes.some((d) => d.name === 'Chicken Burger Crispy') && run('burger chicken').dishes.length === run('chicken burger').dishes.length);
check('"traditional" (English label) finds Tradicionale restaurants', run('traditional').restaurants.length === 2);
check('category "traditional" with no text lists 2 restaurants', run('', 'traditional').restaurants.length === 2);
check('category "kebab" lists 2 restaurants', run('', 'kebab').restaurants.length === 2);
check('free-delivery filter keeps only €0 delivery', run('', 'pizza', { ...s.NO_FILTERS, freeDelivery: true }).restaurants.every((r) => r.deliveryFee === 0));
check('fast filter keeps ≤20 min', run('a', null, { ...s.NO_FILTERS, fast: true }).restaurants.every((r) => s.maxDeliveryMinutes(r.deliveryTime) <= 20));
check('empty search returns nothing', run('   ').restaurants.length === 0 && run('').dishes.length === 0);
check('maxDeliveryMinutes("10-20 min") = 20', s.maxDeliveryMinutes('10-20 min') === 20);

// ── Opening hours (Kosovo time; December = UTC+1) ──
const h = load('lib/hours.ts');
const at = (iso) => new Date(iso);
const week = { '1': { open: '10:00', close: '23:00' }, '5': { open: '18:00', close: '02:00' } }; // Mon; Fri overnight
check('no hours = always open', h.isOpenAt(undefined, at('2026-12-07T03:00:00Z')));
check('Mon 12:00 Kosovo is open', h.isOpenAt(week, at('2026-12-07T11:00:00Z')));
check('Mon 09:59 Kosovo is closed', !h.isOpenAt(week, at('2026-12-07T08:59:00Z')));
check('Mon 23:00 Kosovo is closed (close is exclusive)', !h.isOpenAt(week, at('2026-12-07T22:00:00Z')));
check('Tue is closed (no hours)', !h.isOpenAt(week, at('2026-12-08T11:00:00Z')));
check('Fri 23:30 open (overnight)', h.isOpenAt(week, at('2026-12-11T22:30:00Z')));
check('Sat 01:30 still open from Friday', h.isOpenAt(week, at('2026-12-12T00:30:00Z')));
check('Sat 02:00 closed', !h.isOpenAt(week, at('2026-12-12T01:00:00Z')));
check('next opening after Mon close is Fri 18:00', h.nextOpening(week, at('2026-12-07T22:30:00Z')).toISOString() === '2026-12-11T17:00:00.000Z');
check('Mon closes at 23:00', h.formatKosovoTime(h.nextClosing(week, at('2026-12-07T11:00:00Z'))) === '23:00');
const slots = h.scheduleSlots(week, at('2026-12-07T20:50:00Z'));
check('first slot Mon 22:30 (30 min lead, rounded)', h.formatKosovoTime(slots[0]) === '22:30');
check('slots are all open times', slots.every((d) => h.isOpenAt(week, d)));
check('summer time handled (July = UTC+2)', h.isOpenAt(week, at('2026-07-06T08:00:00Z')) && !h.isOpenAt(week, at('2026-07-06T07:59:00Z')));

// ── "Your usual" ──
const u = load('lib/usual.ts');
const ord = (id, rid, items, days, status = 'delivered') => ({ id, restaurantId: rid, status, itemsRaw: items, createdAt: new Date(Date.UTC(2026, 11, 10) - days * 864e5).toISOString() });
const burger = [{ menuItemId: 'b1', quantity: 1 }];
const pizza = [{ menuItemId: 'p1', quantity: 2, selectedModifiers: [{ groupTitle: 'Size', choiceName: 'L' }] }];
const NOW = Date.UTC(2026, 11, 10);
check('repeated order wins', u.findUsual([ord('1', 'r1', burger, 1), ord('2', 'r2', pizza, 5), ord('3', 'r2', pizza, 9)], NOW).order.id === '2');
check('repeat count reported', u.findUsual([ord('2', 'r2', pizza, 5), ord('3', 'r2', pizza, 9)], NOW).times === 2);
check('cancelled orders ignored', u.findUsual([ord('1', 'r1', burger, 1, 'cancelled'), ord('2', 'r1', burger, 2, 'cancelled')], NOW) === null);
check('single recent order is the usual', u.findUsual([ord('1', 'r1', burger, 3)], NOW).times === 1);
check('single old order is not', u.findUsual([ord('1', 'r1', burger, 40)], NOW) === null);
check('options matter', u.orderSignature(ord('a', 'r', pizza, 0)) !== u.orderSignature(ord('b', 'r', [{ menuItemId: 'p1', quantity: 2 }], 0)));

// ── Database refusal messages → friendly texts ──
const oe = load('lib/orderErrors.ts');
check('PRICE_CHANGED mapped', oe.orderErrorKey('PRICE_CHANGED: the price is now €6.39') === 'checkout.errorPriceChanged');
check('PROMO_USED mapped', oe.orderErrorKey("PROMO_USED: you've already used this code") === 'checkout.errorPromoUsed');
check('SOLD_OUT not mistaken for ITEM', oe.orderErrorKey('SOLD_OUT: a dish in this order is sold out') === 'checkout.errorSoldOut');
check('ITEM mapped', oe.orderErrorKey("ITEM: a dish is not on this restaurant's menu") === 'checkout.errorItem');
check('unknown error → null', oe.orderErrorKey('network down') === null);

// ── Restaurant stats (Kosovo days; December = UTC+1) ──
const st = load('lib/stats.ts');
const menu = [{ id: 'b1', name: 'Burger', price: 5 }, { id: 'p1', name: 'Pizza', price: 8 }];
const so = (id, iso, total, items, status = 'delivered', rid = 'r1') => ({ id, restaurantId: rid, status, total, createdAt: iso, itemsRaw: items, items: [] });
const SNOW = Date.parse('2026-12-11T12:00:00Z'); // Fri 11 Dec, 13:00 Kosovo
const sOrders = [
  so('1', '2026-12-11T18:30:00Z', 10, [{ menuItemId: 'b1', quantity: 2 }]), // Fri 19:30
  so('2', '2026-12-10T18:10:00Z', 9, [{ menuItemId: 'p1', quantity: 1, selectedModifiers: [{ price: 1 }] }]), // Thu 19:10
  so('3', '2026-12-10T18:40:00Z', 5, [{ menuItemId: 'b1', quantity: 1 }]), // Thu 19:40
  so('4', '2026-12-09T10:00:00Z', 20, [{ menuItemId: 'p1', quantity: 2 }], 'cancelled'),
  so('5', '2026-12-04T23:30:00Z', 6, [{ menuItemId: 'b1', quantity: 1 }]), // Sat 5 Dec 00:30 Kosovo — in the 7 days
  so('6', '2026-12-04T22:30:00Z', 12, [], 'delivered'), // Fri 4 Dec 23:30 Kosovo — previous week
  so('7', '2026-11-20T10:00:00Z', 99, [], 'delivered'), // too old
];
const w = st.computeStats(sOrders, menu, 7, SNOW);
check('7 days ends today', w.daily.length === 7 && w.daily[6].key === '2026-12-11' && w.daily[0].key === '2026-12-05');
check('sales skip cancelled and old orders', w.sales === 30 && w.orders === 4);
check('average order', w.avgOrder === 7.5);
check('cancel rate 1 of 5', w.cancelled === 1 && Math.abs(w.cancelRate - 0.2) < 1e-9);
check('midnight order counts on Kosovo Saturday', w.daily[0].orders === 1 && w.daily[0].dow === 6);
check('change vs previous week (30 vs 12)', Math.abs(w.salesChange - 1.5) < 1e-9 && w.ordersChange === 3);
check('busy hour is Thu 19:00', w.peak.dow === 4 && w.peak.hour === 19 && w.peak.orders === 2);
check('best seller by quantity', w.topDishes[0].name === 'Burger' && w.topDishes[0].quantity === 4 && w.topDishes[0].revenue === 20);
check('option prices in dish revenue', w.topDishes[1].name === 'Pizza' && w.topDishes[1].revenue === 9);
check('nothing to compare = null change', st.computeStats(sOrders.slice(0, 3), menu, 7, SNOW).salesChange === null);
check('old orders: names read from text', st.parseLine('Classic Burger (Large, Cheese) [Notes: no onion] x3').name === 'Classic Burger' && st.parseLine('Classic Burger (Large, Cheese) [Notes: no onion] x3').quantity === 3);

// ── Delivery maps ──
const g = load('lib/geo.ts');
const center = { lat: 42.6629, lng: 21.1655 };
const km1North = { lat: 42.6629 + 1 / 111.2, lng: 21.1655 };
check('1 km north measures ~1 km', Math.abs(g.distanceKm(center, km1North) - 1) < 0.01);
check('same point is 0 km', g.distanceKm(center, center) === 0);
check('short trip has a 2 min floor', g.etaMinutes(center, center) === 2);
check('5 km ≈ 18 min (road factor, city speed)', g.etaMinutes(center, { lat: center.lat + 5 / 111.2, lng: center.lng }) === 18);
check('route through restaurant adds up', g.etaMinutes(center, km1North, center) > g.etaMinutes(center, km1North));
check('missing point = no estimate', g.etaMinutes(center, null) === null);
check('distance labels', g.formatDistance(0.83) === '850 m' && g.formatDistance(2.43) === '2.4 km');
check('toLatLng rejects nulls', g.toLatLng(null, 21) === null && g.toLatLng('42.6', '21.1').lat === 42.6);

const near = { lat: center.lat + 0.00005, lng: center.lng }; // ~5 m
const far = { lat: center.lat + 0.0005, lng: center.lng }; // ~55 m
check('first position always sent', g.shouldSendPosition(null, center, 0));
check('not again within 5 s', !g.shouldSendPosition({ at: 0, pos: center }, far, 3000));
check('moved 55 m after 6 s: sent', g.shouldSendPosition({ at: 0, pos: center }, far, 6000));
check('standing still after 6 s: not sent', !g.shouldSendPosition({ at: 0, pos: center }, near, 6000));
check('still sent every 20 s', g.shouldSendPosition({ at: 0, pos: center }, center, 20000));

// ── Delivery card texts ──
const dl = load('lib/delivery.ts');
check('portions count quantities', dl.portionCount({ items: [], itemsRaw: [{ quantity: 2 }, { quantity: 1 }] }) === 3);
check('portions from old order text', dl.portionCount({ items: ['Burger (Large) x2', 'Fries x1'] }) === 3);
check('address and note split', dl.splitAddress('Rruga A 15\nNote for the driver: 3rd floor').note === '3rd floor' && dl.splitAddress('Rruga A 15\nShënim: kati 3').address === 'Rruga A 15');
check('no note', dl.splitAddress('Rruga A 15').note === null);

const T0 = Date.parse('2026-12-11T18:00:00Z');
const inMin = (m) => new Date(T0 + m * 60000).toISOString();
const R = { lat: 42.6597, lng: 21.162 }, H = { lat: 42.6597 + 2 / 111.2, lng: 21.162 }; // home 2 km north: 7 min ride
check('ready in 8 min', dl.minutesUntilReady({ readyAt: inMin(7.5) }, T0) === 8);
check('food ready = 0', dl.minutesUntilReady({ readyAt: inMin(10), foodReadyAt: inMin(-1) }, T0) === 0);
check('late estimate never negative', dl.minutesUntilReady({ readyAt: inMin(-4) }, T0) === 0);
check('no estimate = null', dl.minutesUntilReady({}, T0) === null);
check('on the way: driver to home', dl.arrivalMinutes({ status: 'on_the_way' }, { driver: R, home: H }, T0) === 7);
check('driver waits for food: ready 12 + 1 + ride 7', dl.arrivalMinutes({ status: 'preparing', readyAt: inMin(12), driverId: 'd' }, { driver: R, restaurant: R, home: H }, T0) === 20);
check('no driver yet: at least 5 min to find one', dl.arrivalMinutes({ status: 'preparing', foodReadyAt: inMin(0) }, { restaurant: R, home: H }, T0) === 13);
check('nothing to go on = null', dl.arrivalMinutes({ status: 'pending' }, { restaurant: R, home: H }, T0) === null);

console.log(fail ? `${fail} FAILED` : 'all passed');
process.exit(fail ? 1 : 0);
