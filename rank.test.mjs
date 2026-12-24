import assert from 'node:assert/strict';
import test from 'node:test';
import { rankInput } from './rank.mjs';
const brands = [{name:'Gully Labs', domain:'gullylabs.com', sector:'Sneakers & footwear'}];
const query = (url, type = 'website') => new URLSearchParams({url, type});

test('known sites and reel handles share a bounded illustrative ranking', async () => {
  const site = await rankInput(query('www.gullylabs.com/store'), brands);
  const reel = await rankInput(query('https://www.instagram.com/reel/abc123/', 'reel'), brands, {reel: async () => ({handle:'gullylabs',text:''})});
  assert.deepEqual(site,reel);
  assert.ok(site.demo && site.rank >= 10 && site.rank <= 20);
  assert.equal(site.peers.find(p => p.rank === site.rank).score, site.score);
});

test('unknown websites get an automatic sector without a form prompt', async () => {
  const result = await rankInput(query('botanical.example.com'), brands, {website: async host => {
    assert.equal(host, 'botanical.example.com'); return {sector:'Flowers & gifting',source:'website'};
  }});
  assert.equal(result.sector,'Flowers & gifting');
  assert.equal(result.sectorSource,'website');
});
test('unavailable reel gets a clearly identified general result without manual sector input', async () => {
  const result = await rankInput(query('instagram.com/reel/ABCdef/', 'reel'), brands, {reel:async () => null});
  assert.equal(result.sector,'General'); assert.equal(result.sectorSource,'fallback'); assert.equal(result.brand,'Your reel');
});
test('invalid links give actionable errors', async () => {
  for (const url of ['javascript:alert(1)', '127.0.0.1', 'http://user:pass@example.com']) await assert.rejects(rankInput(query(url), brands));
  await assert.rejects(rankInput(query('https://instagram.com.fake.com/reel/ABC','reel'), brands));
});

test('website input rejects internal and oversized hostnames before sector lookup', async () => {
  const website = async () => assert.fail('Unexpected website lookup');
  const label = 'a'.repeat(63);
  for (const url of ['store.lan', 'shop.corp', label + 'a.com', [label, label, label, label].join('.')]) {
    await assert.rejects(rankInput(query(url), brands, {website}), /Enter a public website/);
  }
});
