import {isRetired,fixture} from './retired-assets.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const site = path.join(root, 'site');
const expectedIndexHash = 'aacc935f64f1c7fb80ed58301a4b3f925c96f6aa51782e159f3da1011a7848da';
const prohibited = ['.DS_Store', 'index.html.bak', 'make-prize-reel.sh', 't_devfilter.mjs', 'proof.html'];
const required = [
  'what-if-i-held.html', 'what-if-i-held.css', 'what-if-i-held.js', 'holding-math.js', 'holding-study.json', 'assets/social/what-if-i-held.jpg',
  'buy.html', 'buy-page.css', 'buy-page.js', 'index.html', '_redirects', 'stats.html', 'deepdive.html', 'deepdive.css', 'deepdive.js', 'deepdive-snapshot.json', 'chart.html', 'curve.html',
  'transparency.html', 'whitepaper.pdf',
  'bullen-header.css', 'bullen-header.js', 'bullen-ui.css', 'bullen-ui.js', 'bullen-layout.css', 'bullen-navigation.js', 'bullen-focus.css', 'bullen-focus.js', 'giveaways.html', 'giveaways.json', 'follow500.js', 'follow500.css',
  'objects.html', 'objects.css', 'objects.js', 'bullen-wallet-chooser.js',
  'tape.html', 'favicons/tape.svg',
  'patchnotes.html', 'patchnotes-001.html', 'patchnotes-002.html', 'patchnotes-003.html', 'patchnotes-004.html', 'patchnotes-005.html', 'patchnotes-006.html', 'house-record.js', 'house-record.css', 'favicons/patchnotes.svg', 'lock.html', 'favicons/lock.svg',
  'ledger.html', 'favicons/ledger.svg', 'house-ledger.js', 'ledger-preview.json',
  'passport.html', 'favicons/passport.svg', 'wallet-passport.js', 'house-intelligence.css',
  'collector-tools.js', 'collector-tools.css', 'assets/collection-originals/promise-nft.png', 'assets/collection-originals/triad-nft.png',
  'house-burn-registry.js', 'market-surfaces.css', 'mobile-buy.css', 'mobile-buy.js',
  'giveaway-snapshot-2.json', 'giveaway-result-2.json',
];
const failures = [];

const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(site, 'index.html'))).digest('hex');
if (hash !== expectedIndexHash) failures.push(`index.html hash ${hash} does not match production authority`);
for (const name of required) if (!fs.existsSync(isRetired(name)?fixture(name):path.join(site, name))) failures.push(`missing site/${name}`);
for (const name of prohibited) if (fs.existsSync(path.join(site, name))) failures.push(`prohibited internal file site/${name}`);

const htmlFiles = fs.readdirSync(site).filter(name => name.endsWith('.html'));
const localAsset = /(?:src|href)=["'](?!https?:|data:|#|\/\/|mailto:|javascript:)([^"'?#]+)(?:[?#][^"']*)?["']/gi;
for (const name of htmlFiles) {
  const text = fs.readFileSync(path.join(site, name), 'utf8');
  for (const match of text.matchAll(localAsset)) {
    const ref = match[1].replace(/^\.\//, '').replace(/^\//, '');
    // Dynamic template expressions are resolved by the page at runtime and are
    // not static asset paths that can be verified on disk.
    if (ref.includes('${')) continue;
    // The collection film is served by the Goods Worker, outside static site assets.
    if (['goods/assets/videos/goods-showcase-v1-1080.mp4','goods/assets/videos/goods-showcase-v2-poster-1920.webp'].includes(ref)) continue;
    if (!ref || ref.endsWith('/') || !path.extname(ref)) continue;
    if (!fs.existsSync(path.join(site, ref))) failures.push(`${name} references missing ${ref}`);
  }
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`site authority: ok (${htmlFiles.length} HTML files)`);
