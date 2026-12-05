import { detectSector, detectFromText } from './sector.mjs';
import { inspectReel } from './reel.mjs';

export function parseInput(value, type) {
  if (!['website', 'reel'].includes(type)) throw new Error('Choose Website or Reel.');
  const raw = (value || '').trim();
  if (!raw || raw.length > 2048 || /[\s\\]/.test(raw)) throw new Error('Enter a valid website or reel link.');
  let url;
  try {
    url = new URL(/^[a-z][a-z\d+.\-]*:/i.test(raw) ? raw : 'https://' + raw);
  } catch {
    throw new Error('Check the link and try again.');
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port ||
      !/^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,63}$/.test(host) ||
      /\.(?:local|localhost|internal|test|invalid)$/.test(host)) {
    throw new Error('Enter a public website or Instagram reel link.');
  }
  if (type === 'website') {
    if (host === 'instagram.com' || host.endsWith('.instagram.com')) throw new Error('Choose Reel and paste the link to an Instagram reel.');
    return { host };
  }
  const reel = /^\/(?:(?<handle>[a-z\d._]{1,30})\/)?reels?\/(?<code>[\w-]{3,40})\/?$/i.exec(url.pathname);
  if (!['instagram.com', 'm.instagram.com'].includes(host) || !reel)
    throw new Error('Paste an Instagram reel link like instagram.com/reel/ABC123/.');
  return { host, ...reel.groups };
}

function demoHash(key) {
  let value = 2166136261;
  for (const char of key.toLowerCase()) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return value >>> 0;
}

export function scoreBrand(brand, sector, key, catalogue) {
  // shortcut: seeded demo placements until the team approves a measured sector benchmark.
  const rank = 10 + demoHash(sector + '/' + key) % 11;
  const peersInSector = catalogue
    .filter(peer => peer.sector === sector && peer.domain !== key)
    .sort((a, b) => demoHash(a.domain) - demoHash(b.domain));
  const scoreAt = position => 100 - position - Math.floor(position / 3);
  const score = scoreAt(rank);
  const peers = Array.from({ length: 5 }, (_, index) => {
    const otherRank = rank - 2 + index;
    const peerIndex = index < 2 ? index : index - 1;
    const peer = index === 2 ? undefined : peersInSector[peerIndex];
    // Each row has a distinct score range, with a seeded variation for catalogue peers.
    return { rank: otherRank, score: peer ? scoreAt(otherRank) + (demoHash(peer.domain) % 9) / 10 : scoreAt(otherRank) };
  });
  const preceding = peers[1].score;
  return { demo: true, brand, sector, rank, score, peers,
    gap: Math.floor(100 * (preceding - score) / score) + 1,
    percentileGap: rank - 1 };
}

export async function rankInput(params, brands, { website = detectSector, reel = inspectReel } = {}) {
  const input = parseInput(params.get('url'), params.get('type'));
  const sectors = [...new Set(brands.map(b => b.sector))];
  let brand, known, sector, source;
  if (input.code) {
    const byHandle = handle => handle && brands.find(b =>
      (b.instagram || b.domain.split('.')[0]).toLowerCase() === handle.toLowerCase());
    known = byHandle(input.handle);
    if (!known) {
      const metadata = await reel(input.code);
      const handle = metadata?.handle || input.handle;
      known = byHandle(handle);
      brand = handle ? '@' + handle : 'Your reel';
      sector = detectFromText(metadata?.text || '', sectors);
      source = sector ? 'instagram' : 'fallback';
    }
  } else {
    known = brands.find(b => input.host === b.domain || input.host.endsWith('.' + b.domain));
    if (!known) {
      const found = await website(input.host, sectors);
      sector = found?.sector;
      source = found?.source || 'fallback';
      brand = found?.brand || input.host;
    }
  }
  const data = scoreBrand(known?.name || brand, known?.sector || sector || 'General',
    known?.domain || input.code || input.host, brands);
  return { ...data, sectorSource: known ? 'catalogue' : source };
}
