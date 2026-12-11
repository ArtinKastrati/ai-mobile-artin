// Checks lib/search.ts against the real menu data.
// Usage: npm test
const fs = require('fs');
const path = require('path');
const dir = path.resolve(__dirname, '..');
const ts = require(path.join(dir, 'node_modules', 'typescript'));
const load = (rel) => {
  const js = ts.transpileModule(fs.readFileSync(path.join(dir, rel), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', js)(mod, mod.exports, (m) => m.startsWith('@/') ? {} : require(m));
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

console.log(fail ? `${fail} FAILED` : 'all passed');
process.exit(fail ? 1 : 0);
