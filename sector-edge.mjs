import { blockedIPv4, classifyWebsite, eligible, general, validWebsiteURL } from './sector-common.mjs';
export { detectFromText } from './sector-common.mjs';

function addressNumber(address) {
  return address.split('.').reduce((value, part) => (value << 8) | Number(part), 0);
}

const blocked = blockedIPv4.map(([address, prefix]) => [addressNumber(address), 32 - prefix]);

function isPublicIPv4(address) {
  if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(address) || address.split('.').some(part => Number(part) > 255)) return false;
  const value = addressNumber(address);
  return !blocked.some(([network, shift]) => value >>> shift === network >>> shift);
}

function isPublicIPv6(address) {
  if (!/^[23][a-f\d]{3}:[a-f\d:]*$/i.test(address)) return false;
  const [first, second] = address.split(':').map(part => parseInt(part || '0', 16));
  return first !== 0x2002 && !(first === 0x2001 && (second < 0x200 || second === 0xdb8)) &&
    !(first === 0x3fff && second < 0x1000);
}

async function records(host, type, signal) {
  const endpoint = new URL('https://dns.google/resolve');
  endpoint.search = new URLSearchParams({ name: host, type });
  const response = await fetch(endpoint, {
    signal, redirect: 'manual', headers: { Accept: 'application/dns-json' }
  });
  if (!response.ok) {
    console.warn('Sector DNS status', response.status);
    await response.body?.cancel();
    throw new Error('dns-http-' + response.status);
  }
  const data = await response.json();
  if (data.Status !== 0) { console.warn('Sector DNS response', data.Status); return null; }
  return (data.Answer || []).filter(answer => answer.type === (type === 'A' ? 1 : 28)).map(answer => answer.data);
}

async function isPublicHost(host, signal) {
  const [ipv4, ipv6] = await Promise.all([records(host, 'A', signal), records(host, 'AAAA', signal)]);
  return ipv4 && ipv6 && ipv4.length + ipv6.length > 0 && ipv4.every(isPublicIPv4) && ipv6.every(isPublicIPv6);
}

async function readHTML(response) {
  const limit = 96 * 1024;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let html = '';
  let size = 0;
  try {
    while (size < limit) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value.subarray(0, limit - size);
      size += chunk.byteLength;
      html += decoder.decode(chunk, { stream: true });
      if (/<\/head>|<body[\s>]/i.test(html)) break;
    }
    return html + decoder.decode();
  } finally {
    await reader.cancel();
  }
}

async function readWebsite(host, env) {
  const signal = AbortSignal.timeout(2600);
  const ownHost = env.PUBLIC_ORIGIN ? new URL(env.PUBLIC_ORIGIN).hostname : '';
  let previousHost = '';
  let target = new URL('https://' + host);
  for (let hop = 0; hop < 3; hop++) {
    if (!validWebsiteURL(target) || target.hostname === ownHost || signal.aborted) return '';
    if (target.hostname !== previousHost && !await isPublicHost(target.hostname, signal)) {
      if (hop !== 0 || target.hostname.startsWith('www.')) throw new Error('dns-unavailable');
      target = new URL('https://www.' + host);
      continue;
    }
    previousHost = target.hostname;
    // Workers resolve the name again. Deployment requires global_fetch_strictly_public and no private egress.
    const response = await fetch(target, {
      signal, redirect: 'manual', headers: { Accept: 'text/html', 'User-Agent': 'JammieBrandStandings/1.0' }
    });
    const location = response.headers.get('location');
    if ([301, 302, 303, 307, 308].includes(response.status) && location) {
      await response.body?.cancel();
      target = new URL(location, target);
      continue;
    }
    if (response.status === 200 && response.body && /^(?:text\/html|application\/xhtml\+xml)\b/i.test(response.headers.get('content-type') || '')) {
      return readHTML(response);
    }
    await response.body?.cancel();
    throw new Error('homepage-http-' + response.status);
  }
  return '';
}

const cache = new Map();
let active = 0;

export async function detectSector(host, sectors = [], env = {}) {
  if (!eligible(host)) return null;
  host = host.toLowerCase();
  const key = JSON.stringify([host, sectors]);
  const cached = cache.get(key);
  if (cached?.expires > Date.now()) return cached.result;
  if (active >= 12) return general;
  active++;
  let result;
  try {
    result = await classifyWebsite(await readWebsite(host, env), sectors, env.OPENAI_API_KEY);
  } catch (error) {
    console.warn('Sector lookup failed', error.name, String(error.message).slice(0,140));
    result = { ...general, reason: String(error.message).slice(0,120) };
  } finally {
    active--;
  }
  // Cache settled values only because Worker request I/O belongs to its initiating request.
  cache.delete(key);
  if (cache.size >= 192) cache.delete(cache.keys().next().value);
  cache.set(key, { result, expires: Date.now() + (result.source === 'fallback' ? 60 : 300) * 1000 });
  return result;
}
