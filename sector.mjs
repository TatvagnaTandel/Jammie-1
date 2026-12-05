import { Resolver } from 'node:dns/promises';
import https from 'node:https';
import { BlockList, isIPv4 } from 'node:net';

import { blockedIPv4, classifyWebsite, eligible, general, validWebsiteURL } from './sector-common.mjs';
export { detectFromText } from './sector-common.mjs';

const blocked = new BlockList();
for (const [address, prefix] of blockedIPv4) blocked.addSubnet(address, prefix);

async function lookup(host, signal) {
  if (signal.aborted) return null;
  const resolver = new Resolver({ timeout: 850, tries: 1 });
  const cancel = () => resolver.cancel();
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const addresses = await resolver.resolve4(host);
    return addresses.find(address => isIPv4(address) && !blocked.check(address)) || null;
  } catch {
    return null;
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

function requestPageHead(target, address, signal) {
  return new Promise(resolve => {
    // Connect to the vetted IP while verifying the certificate for the public hostname.
    const request = https.get({
      hostname: address, port: 443, servername: target.hostname, rejectUnauthorized: true,
      path: target.pathname + target.search, agent: false, signal, maxHeaderSize: 16 * 1024,
      headers: { Host: target.hostname, Accept: 'text/html', 'Accept-Encoding': 'identity', 'User-Agent': 'JammieBrandStandings/1.0' }
    }, response => {
      const { statusCode, headers } = response;
      response.on('error', () => resolve(null));
      response.on('aborted', () => resolve(null));
      if ([301, 302, 303, 307, 308].includes(statusCode) && headers.location) {
        resolve({ location: headers.location });
        response.destroy();
        return;
      }
      if (statusCode !== 200 || !/^(?:text\/html|application\/xhtml\+xml)\b/i.test(headers['content-type'] || '') ||
          (headers['content-encoding'] && headers['content-encoding'] !== 'identity')) {
        resolve(null);
        response.destroy();
        return;
      }
      const limit = 96 * 1024;
      const chunks = [];
      let size = 0;
      let tail = '';
      const finish = () => resolve({ html: Buffer.concat(chunks, size).toString('utf8') });
      response.on('data', chunk => {
        const part = chunk.subarray(0, limit - size);
        chunks.push(part);
        size += part.length;
        const probe = tail + part.toString('latin1');
        if (size === limit || /<\/(?:head)>|<body[\s>]/i.test(probe)) {
          finish();
          response.destroy();
        }
        tail = probe.slice(-8);
      });
      response.on('end', finish);
    });
    request.on('error', () => resolve(null));
  });
}

function redirectURL(location, target) {
  try {
    return new URL(location, target);
  } catch {
    return null;
  }
}

async function readWebsite(host) {
  const signal = AbortSignal.timeout(2300);
  let target = new URL('https://' + host);
  for (let hop = 0; hop < 3 && target && !signal.aborted; hop++) {
    if (!validWebsiteURL(target)) return '';
    const address = await lookup(target.hostname, signal);
    if (!address && hop === 0 && !target.hostname.startsWith('www.')) {
      target = new URL('https://www.' + host);
      continue;
    }
    if (!address || signal.aborted) return '';
    const response = await requestPageHead(target, address, signal);
    if (!response?.location) return response?.html || '';
    target = redirectURL(response.location, target);
  }
  return '';
}

const cache = new Map();
let active = 0;

export async function detectSector(host, sectors = []) {
  if (!eligible(host)) return null;
  host = host.toLowerCase();
  const key = JSON.stringify([host, sectors]);
  const cached = cache.get(key);
  if (cached?.expires > Date.now()) return cached.result;
  if (active >= 12) return general;
  active++;
  const pending = (async () => {
    try {
      return await classifyWebsite(await readWebsite(host), sectors, process.env.OPENAI_API_KEY);
    } catch {
      return general;
    } finally {
      active--;
    }
  })();
  cache.delete(key);
  if (cache.size >= 192) cache.delete(cache.keys().next().value);
  const entry = { result: pending, expires: Date.now() + 5 * 60 * 1000 };
  cache.set(key, entry);
  const result = await pending;
  if (result.source === 'fallback') entry.expires = Date.now() + 60 * 1000;
  return result;
}
