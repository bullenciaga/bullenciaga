import {isRetired,fixture} from './retired-assets.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = name => fs.readFileSync(isRetired(name)?fixture(name):new URL('../site/' + name, import.meta.url), 'utf8');
const script = read('thedrop-buy.js');
const html = read('thedrop.html');
const mint = 'BULLENxRbvuwjo4DLBKBbh23cNQ4ZbpDeQKuoVXL7exN';
const sol = 'So11111111111111111111111111111111111111112';
const fallback = 'https://jup.ag/swap?buy=' + mint + '&sell=' + sol;
for (const asset of ['/mobile-buy.css', '/mobile-buy.js', '/thedrop-buy.js', '/bullen-ui.css', 'https://plugin.jup.ag/plugin-v1.js']) assert(html.includes(asset), asset);
assert(html.indexOf('src="/mobile-buy.js"') < html.indexOf('src="/thedrop-buy.js"'));
assert(html.includes('href="' + fallback.replace('&', '&amp;') + '"'), 'static buy fallback must retain both token mints');
assert(read('bullen-ui.css').includes('--jupiter-plugin-primary: 199, 168, 105'));
assert.match(html, /#jupiter-plugin-instance\{ position:absolute; top:0; left:0; right:0;/, 'modal host must not inherit the centered flex static position');
const pickerCss = read('mobile-buy.css');
const titleCss = pickerCss.match(/\.bullen-mobile-buy__title\s*\{([^}]+)\}/)[1];
for (const rule of ['color: var(--mobile-buy-ink)', 'font-weight: 700', 'text-transform: none']) {
  assert(titleCss.includes(rule), `picker title must preserve the home-page ${rule}`);
}
for (const page of ['index.html', 'tape.html', 'thedrop.html']) {
  const fontSheet = read(page).match(/data-bullen-fonts[^>]+href="([^" ]+)"/)[1];
  assert.match(read(fontSheet.replace(/^\//, '')), /font-family: 'Poppins';\s+font-style: normal;\s+font-weight: 700;/, `${page} must load the canonical bold picker font`);
}

function setup({ mobile = false, plugin = true, picker = true, button = true } = {}) {
  const swaps = [], opens = [], choices = []; let handler; let prevented = 0;
  const window = { open: (...args) => opens.push(args) };
  if (plugin) window.Jupiter = { init: options => swaps.push(JSON.parse(JSON.stringify(options))) };
  if (picker) window.BullenMobileBuy = { request: options => { choices.push(options); return mobile; } };
  vm.runInNewContext(script, { window, document: { getElementById: () => button ? { addEventListener: (_, fn) => { handler = fn; } } : null } });
  return { swaps, opens, choices, click: (extra = {}) => handler({ preventDefault: () => prevented++, ...extra }), prevented: () => prevented };
}
const desktop = setup();
assert.equal(desktop.swaps.length, 0, 'never open or connect on page load');
desktop.click();
assert.equal(desktop.prevented(), 1);
assert.equal(desktop.swaps.length, 1);
assert.equal(desktop.opens.length, 0);
const tape = read('tape.html');
let tapeConfig;
new Function('window', 'SOL_MINT', 'BULLEN_MINT', 'JUPITER_FALLBACK', tape.slice(tape.indexOf('  function openJupiterSwap(){'), tape.indexOf('  function openBullenSwap(){')) + '\nopenJupiterSwap();')({ Jupiter: { init: value => tapeConfig = value } }, sol, mint, fallback);
assert.deepEqual(desktop.swaps[0], tapeConfig, 'same desktop modal configuration as The Tape');
const mobile = setup({ mobile: true }); mobile.click();
assert.equal(mobile.swaps.length, 0, 'mobile opens wallet picker first');
assert.equal(mobile.choices[0].mint, mint);
assert.equal(mobile.choices[0].jupiterUrl, fallback);
mobile.choices[0].continueWithJupiter();
assert.deepEqual(mobile.swaps[0], tapeConfig, 'in-wallet continuation retains swap settings');
const unavailable = setup({ plugin: false }); unavailable.click();
assert.deepEqual(unavailable.opens, [[fallback, '_blank', 'noopener,noreferrer']]);
const noPicker = setup({ picker: false }); noPicker.click(); assert.equal(noPicker.swaps.length, 1);
const modifier = setup(); modifier.click({ metaKey: true });
assert.equal(modifier.prevented(), 0); assert.equal(modifier.swaps.length, 0);
setup({ button: false });
console.log('Drop buy flow: shared modal parity, mobile handoff, fallback and navigation checks passed');
