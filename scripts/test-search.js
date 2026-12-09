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
console.log(fail ? `${fail} FAILED` : 'all passed');
process.exit(fail ? 1 : 0);
