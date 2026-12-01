import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../site/lock.html', import.meta.url), 'utf8');
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const mint = 'BULLENxRbvuwjo4DLBKBbh23cNQ4ZbpDeQKuoVXL7exN';
const firstCliff = Date.parse('2027-01-31T20:00:00Z');
const lastCliff = Date.parse('2027-05-31T19:00:00Z');
const settle = () => new Promise(resolve => setImmediate(resolve));

function mount(at) {
  const state = {now:at, supply:null, price:null, supplyFailure:false, priceFailure:false, hidden:false};
  const elements = Object.fromEntries(['locked-total','locked-status','elapsed-cliffs'].map(id => [id,{textContent:'—'}]));
  const cliffs = [...html.matchAll(/data-cliff="([^"]+)"/g)].map(match => ({dataset:{cliff:match[1]},textContent:''}));
  const values = [...html.matchAll(/data-locked-bullen="([^"]+)"/g)].map(match => ({dataset:{lockedBullen:match[1]},textContent:''}));
  const intervals = new Map(), listeners = new Map();
  const document = {
    get hidden(){return state.hidden;},
    querySelectorAll:selector => selector === '[data-cliff]' ? cliffs : values,
    getElementById:id => elements[id],
    addEventListener:(event,fn) => listeners.set(event,fn),
  };
  const context = vm.createContext({
    document, Intl, AbortSignal,
    Date:class extends Date{static now(){return state.now;}},
    setInterval:(fn,delay) => intervals.set(fn,delay),
    fetch:async url => {
      if(url === '/supply') {
        if(state.supplyFailure) throw new Error('network unavailable');
        return {ok:true,json:async () => state.supply ?? {mint,nonCirculating:237500000,updatedAt:new Date(state.now).toISOString()}};
      }
      assert.equal(url,'/volume');
      if(state.priceFailure) throw new Error('price unavailable');
      return {ok:true,json:async () => state.price ?? {ok:true,price:0.0002,fetchedAt:state.now}};
    },
  });
  vm.runInContext(script,context);
  return {state,elements,cliffs,values,
    tick(){for(const [fn,delay] of intervals) if(delay === 1000) fn();},
    refresh(){listeners.get('visibilitychange')();},
  };
}

assert.match(html,/FaMtoSyRj3JT3BxqZsyJrBzqjndegsy1qPV3i9AsCwEA/);
assert.match(html,/4BUpNyDbepQfozwmn8m15QCNqCdxYxL84rYkUj3dKUR5/);
assert.match(html,/7n5rATwpymFWpwRnsWnTb3gNvSdgD2orH7ojhtgLbJVt/);
assert.match(html,/7TL64U86qmqrWq4HXPDtEwLsdHK6T2h2n4S2FkSEz173/);
assert.match(html,/31 Jan 2027 · 21:00 CET/,'January uses winter time in Warsaw');
assert.match(html,/31 May 2027 · 21:00 CEST/,'May uses summer time in Warsaw');
assert.deepEqual([...html.matchAll(/data-cliff="([^"]+)"/g)].map(match => Date.parse(match[1])), [firstCliff, lastCliff]);
assert.doesNotMatch(html,/G2J1d577cJiPjyE2jMzJzyVednFx9qDBBHZqZYsdyxLE|5uquyi4cQ4PV6bLUpBBp5rhuV3kMDjv8pGFKkKm4JmH1|2026-12-01T18:00:00Z/,'The December escrows are historical');
assert.doesNotMatch(html,/GDupLrHAWRDjRwRm1EbaZgUpokXTaet8V8Sx4YXLNbig|77ZDopFakotMNBkevreQWBQtFsuUPNsSQchG7vUgsA1G|2026-11-01T18:00:00Z/,'The claimed November escrow is not current');
assert.doesNotMatch(html,/GkrEDh76bcovVr3xPbxtUeXWEAJhfhTLQ2Z3oSVHCXB9|7Pz8CoXocwLEYgxhBTUfUx32TYjM62pwWoLK6EFiN89o|2026-10-04T17:00:00Z/,'Previous claimed escrow is not a current reserve');
assert.doesNotMatch(html,/A6TLCJ8Kasy53pqzKwt2TtJ68JqCZgCi8p6Jo5g7VkuM|84iH6gSnokn6eWLqQyZsa7otgurf8g76dvxVNQQjBeoW|2026-10-02T17:00:00Z/);
assert.doesNotMatch(html, /J6vSzqFLcTWYyg8aPfKSBpnMegvizygzvLKumEUhGATB|3EbJKQu31nVxHK9zAaRKpNLYAP7tkY1tHrSPPH2pACiw|2026-09-27T17:00:00Z/);
assert.doesNotMatch(html,/Next volume burn · 7D|seven-day window/);
assert.doesNotMatch(html,/tokens currently claimable/,'A schedule does not establish an unwithdrawn balance');
assert.match(html,/<b id="locked-total">—<\/b>/,'No-JavaScript view must not assert a perpetually locked total');

const page = mount(firstCliff-30000);
await settle();
assert.equal(page.elements['locked-total'].textContent,'237.5M');
assert.equal(page.elements['elapsed-cliffs'].textContent,'0');
assert.match(page.cliffs[0].textContent,/under 1m/);
assert.equal(page.values[0].textContent,'(≈ $5,000.00 USD)');
assert.equal(page.values[1].textContent,'(≈ $42,500.00 USD)');

// A still-fresh pre-cliff snapshot must disappear exactly at expiry, before
// the next network refresh, without claiming withdrawn tokens remain available.
page.state.now = firstCliff;
page.tick();
assert.equal(page.elements['locked-total'].textContent,'—');
assert.equal(page.elements['elapsed-cliffs'].textContent,'1');
assert.match(page.cliffs[1].textContent,/Hard cliff in/);
assert.match(page.cliffs[0].textContent,/Cliff reached/);
page.state.supply = {mint,nonCirculating:212500000,updatedAt:new Date(firstCliff).toISOString()};
page.refresh(); await settle();
assert.equal(page.elements['locked-total'].textContent,'212.5M');

page.state.now = lastCliff - 30000;
page.state.supply = {mint,nonCirculating:212500000,updatedAt:new Date(lastCliff - 30000).toISOString()};
page.refresh(); await settle();
assert.equal(page.elements['locked-total'].textContent,'212.5M');
page.state.now = lastCliff;
page.tick();
assert.equal(page.elements['locked-total'].textContent,'—');
assert.match(page.cliffs[1].textContent,/Cliff reached/);
page.state.supply = {mint,nonCirculating:0,updatedAt:new Date(lastCliff).toISOString()};
page.refresh(); await settle();
assert.equal(page.elements['locked-total'].textContent,'0','A confirmed zero differs from an unavailable balance');
assert.equal(page.elements['elapsed-cliffs'].textContent,'2');

page.state.supplyFailure = true;
page.refresh(); await settle();
assert.equal(page.elements['locked-total'].textContent,'—');
assert.match(page.elements['locked-status'].textContent,/unavailable/);
page.state.supplyFailure = false;
for(const invalid of [
  {mint,nonCirculating:null,updatedAt:new Date(lastCliff).toISOString()},
  {mint,nonCirculating:-1,updatedAt:new Date(lastCliff).toISOString()},
  {mint:'different-token',nonCirculating:1,updatedAt:new Date(lastCliff).toISOString()},
  {mint,nonCirculating:1,updatedAt:new Date(lastCliff-120001).toISOString()},
  {mint,nonCirculating:1,updatedAt:new Date(lastCliff+60001).toISOString()},
]) {
  page.state.supply = invalid;
  page.refresh(); await settle();
  assert.equal(page.elements['locked-total'].textContent,'—');
}
page.state.supply = {mint,nonCirculating:0,updatedAt:new Date(lastCliff).toISOString()};
page.refresh(); await settle();
page.state.now += 120001;
page.tick();
assert.equal(page.elements['locked-total'].textContent,'—','An idle page expires stale balances even without a response');
page.state.priceFailure = true;
page.refresh(); await settle();
assert.equal(page.values[0].textContent,'(USD unavailable)');
assert.equal(page.values[1].textContent,'(USD unavailable)');
console.log('Lock reserve: verified replacement, cliff transitions, live totals, stale/error states and USD estimates passed');

assert.doesNotMatch(html,/Fbw46U6eRhWwkEfABXFhNBR5yS4JVx7GU67Uhf9T6dLz|89tTxxVmubQgW84jYdV11NgUCCxvW3LEbrvGKHDkEZip|2026-10-11T17:00:00Z|weekly renewal cycle/,'Retired lock and cadence are not advertised as current');
