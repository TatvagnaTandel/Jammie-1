import assert from 'node:assert/strict';
import test from 'node:test';
import { detectSector } from './sector-edge.mjs';

const dnsResponse = (type, address) => Response.json({ Status: 0, Answer: address ? [{ type, data: address }] : [] });

test('edge classifies the public page with the shared metadata rules', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input);
    if (url.hostname === 'dns.google') {
      const type = url.searchParams.get('type');
      assert.equal(url.searchParams.get('name'), 'edge-flowers.com');
      return type === 'A' ? dnsResponse(1, '93.184.216.34') : dnsResponse(28, '2606:4700::1');
    }
    assert.equal(url.href, 'https://edge-flowers.com/');
    assert.equal(options.redirect, 'manual');
    return new Response('<head><title>Fresh bouquets and flower delivery</title></head>', {
      headers: { 'Content-Type': 'text/html' }
    });
  });
  const expected = { sector: 'Flowers & gifting', source: 'website' };
  assert.deepEqual(await detectSector('edge-flowers.com', []), expected);
  assert.deepEqual(await detectSector('edge-flowers.com', []), expected);
  assert.equal(fetch.mock.callCount(), 3);
});

test('edge rejects literal, non-HTTPS and private resolved redirect destinations', async t => {
  const pages = [];
  t.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input);
    if (url.hostname === 'dns.google') {
      const type = url.searchParams.get('type');
      const host = url.searchParams.get('name');
      if (type === 'A') return dnsResponse(1, '93.184.216.34');
      return host === 'private-edge.com' ? dnsResponse(28, '::ffff:7f00:1') : dnsResponse(28, '');
    }
    pages.push(url.hostname);
    const targets = {
      'edge-one.com': 'http://edge-flowers.com/',
      'edge-two.com': 'https://127.0.0.1/',
      'edge-three.com': 'https://private-edge.com/'
    };
    return Response.redirect(targets[url.hostname]);
  });
  for (const host of ['edge-one.com', 'edge-two.com', 'edge-three.com']) {
    const result = await detectSector(host, []);
    assert.equal(result.sector, 'General');
    assert.equal(result.source, 'fallback');
  }
  assert.equal(await detectSector('127.0.0.1', []), null);
  assert.deepEqual(pages, ['edge-one.com', 'edge-two.com', 'edge-three.com']);
});
