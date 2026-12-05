import assert from 'node:assert/strict';
import { Resolver } from 'node:dns/promises';
import { EventEmitter } from 'node:events';
import https from 'node:https';
import { Readable } from 'node:stream';
import test from 'node:test';
import { detectFromText, detectSector } from './sector.mjs';

const sectors = ['Apparel', 'Food & beverage', 'Skincare', 'Sneakers & footwear', 'Software'];

test('uses specific sector evidence, including sectors outside the catalogue', () => {
  assert.equal(detectFromText('Shop handcrafted running shoes and sneakers', sectors), 'Sneakers & footwear');
  assert.equal(detectFromText('Same-day flower delivery and fresh bouquets', sectors), 'Flowers & gifting');
  assert.equal(detectFromText('Glassblowing classes at our studio', [...sectors, 'Glassblowing']), 'Glassblowing');
  assert.equal(detectFromText('Welcome | Official home', sectors), null);
});

test('uses the primary industry when the metadata lists a secondary category', () => {
  assert.equal(detectFromText('Allbirds: Comfortable Shoes & Apparel | Shoes, flats and clothing made with natural materials | The world’s most comfortable shoes', sectors), 'Sneakers & footwear');
  assert.equal(detectFromText('Fashion & lifestyle store for bags, wallets and luggage | Bags, wallets, footwear and accessories', sectors), 'Bags & luggage');
});

function reply(callback, statusCode, headers, body = '') {
  const req = new EventEmitter();
  const res = Readable.from([Buffer.from(body)]);
  Object.assign(res, { statusCode, headers });
  queueMicrotask(() => callback(res));
  return req;
}

test('reads metadata through a pinned public address and caches the result', async t => {
  const resolve = t.mock.method(Resolver.prototype, 'resolve4', async () => ['93.184.216.34']);
  const request = t.mock.method(https, 'get', (options, callback) => {
    assert.equal(options.hostname, '93.184.216.34');
    assert.equal(options.servername, 'flowers-brand.com');
    assert.equal(options.headers.Host, 'flowers-brand.com');
    assert.equal(options.port, 443);
    return reply(callback, 200, { 'content-type': 'text/html' },
      '<head><title>Studio Rose</title><meta content="Fresh bouquets &amp; flower delivery" name="description"></head>');
  });
  const expected = { sector: 'Flowers & gifting', source: 'website' };
  assert.deepEqual(await detectSector('flowers-brand.com', sectors), expected);
  assert.deepEqual(await detectSector('flowers-brand.com', sectors), expected);
  assert.equal(resolve.mock.callCount(), 1);
  assert.equal(request.mock.callCount(), 1);
});

test('never connects to a private IPv4 redirect or uses IPv6 DNS results', async t => {
  t.mock.method(Resolver.prototype, 'resolve4', async host => {
    if (host === 'front-brand.com') return ['93.184.216.34'];
    if (host === 'redirect-target.com') return ['169.254.169.254'];
    return ['::ffff:127.0.0.1'];
  });
  const request = t.mock.method(https, 'get', (options, callback) => {
    assert.equal(options.servername, 'front-brand.com');
    return reply(callback, 302, { location: 'https://redirect-target.com/' });
  });
  const fallback = { sector: 'General', source: 'fallback' };
  assert.deepEqual(await detectSector('front-brand.com', sectors), fallback);
  assert.deepEqual(await detectSector('ipv6-brand.com', sectors), fallback);
  assert.equal(await detectSector('127.0.0.1', sectors), null);
  assert.equal(await detectSector('example.com:444', sectors), null);
  assert.equal(request.mock.callCount(), 1);
});

test('uses the structured AI result when local metadata has no match', async t => {
  const previous = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-only-key';
  t.after(() => {
    if (previous === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previous;
  });
  t.mock.method(Resolver.prototype, 'resolve4', async () => ['93.184.216.34']);
  t.mock.method(https, 'get', (_, callback) => reply(callback, 200, { 'content-type': 'text/html' },
    '<head><title>Crafted by hand with clay</title></head>'));
  const api = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.headers.Authorization, 'Bearer test-only-key');
    const payload = JSON.parse(options.body);
    assert.equal(payload.store, false);
    assert.equal(payload.text.format.type, 'json_schema');
    assert.deepEqual(JSON.parse(payload.input), { sampleLabels: sectors, websiteMetadata: 'Crafted by hand with clay' });
    return Response.json({ status: 'completed', output: [
      { type: 'message', content: [{ type: 'output_text', text: '{"brand":"Clay Brand","sector":"Ceramics"}' }] }
    ] });
  });
  assert.deepEqual(await detectSector('clay-brand.com', sectors), { sector: 'Ceramics', source: 'ai', brand: 'Clay Brand' });
  assert.equal(api.mock.callCount(), 1);
});
