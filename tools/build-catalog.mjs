// Builds the server-side price list from the site's own data files, so the checkout function
// charges exactly what the shop shows and never trusts a price sent by a browser.
//
//   node tools/build-catalog.mjs
//
// Run it (and redeploy the functions) whenever data/products.js or the delivery settings change.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ctx = { window: {} };
vm.createContext(ctx);
for (const f of ['data/config.js', 'data/artists.js', 'data/products.js']) vm.runInContext(readFileSync(join(root, f), 'utf8'), ctx);
const { SITE, ARTISTS, PRODUCTS } = ctx.window;

const artist = slug => (ARTISTS.find(a => a.slug === slug) || {}).name || slug;
const products = {};
for (const p of PRODUCTS) {
  products[p.id] = { name: p.name, artist: artist(p.artist), price: p.price, cur: p.cur || SITE.currency, opts: p.opts || null, img: p.img };
}
const catalog = {
  products,
  shipping: { SGD: SITE.shippingSG, USD: SITE.shippingUSD, freeOverSGD: SITE.freeShippingOver, usdToSgd: SITE.usdToSgd },
};
const out = join(root, 'supabase/functions/_shared/catalog.json');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(catalog, null, 1) + '\n');
console.log(`catalog: ${Object.keys(products).length} products -> ${out}`);
