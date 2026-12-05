import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectReel } from './reel.mjs';

const withInstagram = async (fn) => {
  const before = [process.env.INSTAGRAM_USER_ID, process.env.INSTAGRAM_ACCESS_TOKEN];
  process.env.INSTAGRAM_USER_ID = '17841400000000000';
  process.env.INSTAGRAM_ACCESS_TOKEN = 'test-token';
  const fetchBefore = globalThis.fetch;
  try { await fn(); }
  finally {
    if (before[0] === undefined) delete process.env.INSTAGRAM_USER_ID;
    else process.env.INSTAGRAM_USER_ID = before[0];
    if (before[1] === undefined) delete process.env.INSTAGRAM_ACCESS_TOKEN;
    else process.env.INSTAGRAM_ACCESS_TOKEN = before[1];
    globalThis.fetch = fetchBefore;
  }
};

test('matches the code only in the configured professional account media', async () => {
  await withInstagram(async () => {
    globalThis.fetch = async (url, options) => {
      assert.equal(new URL(url).hostname, 'graph.instagram.com');
      assert.equal(new URL(url).pathname, '/v27.0/17841400000000000/media');
      assert.equal(new URL(url).searchParams.get('limit'), '50');
      assert.equal(new URL(url).searchParams.get('access_token'), 'test-token');
      assert.equal(options.redirect, 'manual');
      assert.equal(options.headers.Accept, 'application/json');
      return Response.json({ data: [
        { shortcode: 'elsewhere', username: 'brand', caption: 'wrong reel' },
        { shortcode: 'ABC123', username: 'brand', caption: 'A reel caption' }
      ] });
    };
    assert.deepEqual(await inspectReel('ABC123'), { handle: 'brand', text: 'A reel caption' });
  });
});

test('returns null when credentials, the reel, or API response are unavailable', async () => {
  await withInstagram(async () => {
    globalThis.fetch = () => assert.fail('must not call API for invalid codes');
    assert.equal(await inspectReel('../secret'), null);
    delete process.env.INSTAGRAM_ACCESS_TOKEN;
    assert.equal(await inspectReel('ABC123'), null);

    process.env.INSTAGRAM_ACCESS_TOKEN = 'test-token';
    globalThis.fetch = async () => Response.json({ data: [
      { permalink: 'https://www.instagram.com/reel/OTHER/', username: 'brand' }
    ] });
    assert.equal(await inspectReel('ABC123'), null);
    globalThis.fetch = async () => { throw new Error('network unavailable'); };
    assert.equal(await inspectReel('ABC123'), null);
  });
});
