import assert from 'node:assert/strict';
import fs from 'node:fs';
import worker from '../src/website.mjs';
import {groups} from './header-data.mjs';
import {fixture} from './retired-assets.mjs';
const root=new URL('../site/',import.meta.url);
for(const key of Object.keys(JSON.parse(fs.readFileSync(new URL('./retired-fixtures/sha256.json',import.meta.url))))) fixture(key);
assert.deepEqual(groups.flatMap(([,links])=>links),['bullensaga','objects','patchnotes','whitepaper','buy','otc','stats','lock','tfr','rooms','refer','giveaways']);
for(const file of fs.readdirSync(root).filter(name=>/\.(html|m?js)$/.test(name))){
 let source=fs.readFileSync(new URL(file,root),'utf8');
 if(/^patchnotes-00[2345]\.html$/.test(file)){
   assert(source.includes('class="archive-context"'));
   assert(!source.includes('/thedrop'));
   source=source.slice(0,source.indexOf('<!-- BULLEN_SHELL_END -->')).split('<!-- BULLEN_SHELL_START')[1];
 }
 assert(!/\bthe drop\b|\bthedrop\b|living ledger|wallet passport|href=["'](?:https:\/\/bullenciaga\.com)?\/(?:curve|ledger|passport|unlock)(?:\.html)?(?:["'?#/])/i.test(source),file+' still advertises a retired tool');
 if(file==='stats.html'||file==='buy.html') for(const dest of ['chart','tape'])assert(source.includes('href="/'+dest+'"'));
}
const origin='https://bullenciaga.com';
for(const [from,to] of Object.entries({curve:'lock',proof:'lock',ledger:'patchnotes',passport:'objects',thedrop:null,unlock:null})){
 for(const suffix of ['','/','.html'])for(const method of ['GET','HEAD']){
  const res=await worker.fetch(new Request(origin+'/'+from+suffix+'?wallet=private',{method}),{},{});
  assert.equal(res.status,to?301:410);
  assert.equal(res.headers.get('Location'),to?origin+'/'+to:null);
 }
}
console.log('Retired tools, directory, trading shortcuts and old URLs verified.');
