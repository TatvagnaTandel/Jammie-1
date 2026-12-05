import { renderShareCard } from './share-card.js';

const byId = (id) => document.getElementById(id);
const form = byId('rank-form');
const urlInput = byId('rank-url');
const submit = byId('rank-submit');
const submitLabel = byId('rank-submit-label');
const formError = byId('rank-error');
const landing = byId('landing');
const result = byId('result');
const resultTitle = byId('result-title');
const download = byId('share-download');
const whatsapp = byId('share-whatsapp');
const shareStatus = byId('share-status');
const friendUrl = new URL('/?ref=share', window.location.href);
const defaultSubmitLabel = submitLabel.textContent;
let currentResult;
let storyFile;
let inputRevision = 0;

function track(event) {
  fetch('/api/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event }),
    keepalive: true,
  }).catch(() => {});
  try {
    window.umami?.track(event);
    window.gtag?.('event', event);
  } catch {
    // A reporting integration must not interrupt the result or outbound link.
  }
}

function parseLink(value) {
  const input = value.trim();
  const link = new URL(input.includes('://') ? input : `https://${input}`);
  if (!['https:', 'http:'].includes(link.protocol) || !link.hostname.includes('.') ||
      link.username || link.password) {
    throw new Error('Enter a valid website or Instagram Reel link.');
  }
  return link;
}

function makeStanding(peer, data) {
  const isCurrent = peer.rank === data.rank;
  const row = document.createElement('div');
  row.className = isCurrent ? 'standing-row standing-row--current' : 'standing-row';
  for (const [key, text] of Object.entries({
    rank: `#${peer.rank}`,
    name: isCurrent ? data.brand : 'Anonymous brand',
    score: peer.score,
  })) {
    const cell = document.createElement('span');
    cell.className = `standing-${key}`;
    cell.textContent = String(text);
    row.append(cell);
  }
  if (peer.rank === data.rank - 1) {
    const detail = document.createElement('small');
    detail.className = 'standing-gap';
    detail.textContent = `+${data.gap}% in score to pass this brand`;
    row.append(detail);
  }
  return row;
}

async function showResult(data) {
  currentResult = data;
  resultTitle.textContent = data.brand;
  byId('result-sector').textContent = data.sector;
  const sourceNote = byId('sector-note');
  sourceNote.hidden = data.sectorSource !== 'fallback';
  sourceNote.textContent = data.sectorSource === 'fallback'
    ? 'We couldn’t verify the sector from this link, so these standings use a general comparison.'
    : '';
  byId('result-rank').textContent = `#${data.rank}`;
  byId('result-score').textContent = data.score;
  byId('result-percentile-gap').textContent = data.percentileGap;
  const standings = data.peers.filter((peer) => peer.rank !== data.rank);
  standings.push({ rank: data.rank, score: data.score });
  standings.sort((a, b) => a.rank - b.rank);
  byId('result-peers').replaceChildren(...standings.map((peer) => makeStanding(peer, data)));

  storyFile = undefined;
  byId('story-panel').hidden = true;
  download.removeAttribute('href');
  download.setAttribute('aria-disabled', 'true');
  whatsapp.href = `https://wa.me/?text=${encodeURIComponent(`${shareText(data)} ${friendUrl}`)}`;
  shareStatus.textContent = '';
  landing.hidden = true;
  result.hidden = false;
  resultTitle.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'instant' });
  track('result_made');

  try {
    const [cardUrl, storyUrl] = await Promise.all([
      renderShareCard(byId('share-card'), data, friendUrl, 'feed'),
      renderShareCard(document.createElement('canvas'), data, friendUrl, 'story')
    ]);
    const blob = await (await fetch(storyUrl)).blob();
    if (currentResult !== data) return;
    const slug = data.brand.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'brand';
    const filename = slug + '-brand-standings-story.png';
    storyFile = new File([blob], filename, {type: 'image/png'});
    for (const id of ['story-download', 'story-preview-link']) {
      byId(id).href = storyUrl;
      byId(id).download = filename;
    }
    byId('story-preview').src = storyUrl;
    byId('story-panel').hidden = false;
    download.href = cardUrl;
    download.removeAttribute('aria-disabled');
  } catch {
    if (currentResult === data) {
      shareStatus.textContent = 'The card is temporarily unavailable. You can still share the link.';
    }
  }
}

async function rankBrand(event) {
  event.preventDefault();
  if (submit.disabled) return;
  formError.textContent = '';
  urlInput.removeAttribute('aria-invalid');

  let url;
  try {
    url = parseLink(urlInput.value);
  } catch {
    formError.textContent = 'Enter a valid website or Instagram Reel link.';
    urlInput.setAttribute('aria-invalid', 'true');
    urlInput.focus();
    return;
  }

  const query = new URLSearchParams({ url: url.href, type: new FormData(form).get('type') || 'website' });
  const revision = inputRevision;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14000);
  submit.disabled = true;
  submitLabel.textContent = 'Finding your sector…';
  form.setAttribute('aria-busy', 'true');

  let data;
  try {
    const response = await fetch(`/api/rank?${query}`, { signal: controller.signal });
    data = await response.json();
    if (data.error || !response.ok) {
      if (revision === inputRevision) formError.textContent = data.error || 'Could not rank that link. Try again.';
      return;
    }
  } catch {
    if (revision === inputRevision) formError.textContent = 'Could not connect. Check your connection and try again.';
    return;
  } finally {
    clearTimeout(timeout);
    submit.disabled = false;
    submitLabel.textContent = defaultSubmitLabel;
    form.removeAttribute('aria-busy');
  }

  if (revision !== inputRevision) return;
  await showResult(data);
}

function shareText(data) {
  return `${data.brand} came in #${data.rank} on Jammie’s sample leaderboard. Check where your brand stands.`;
}

async function share() {
  if (!storyFile) return;
  const payload = { files: [storyFile] };
  if (navigator.canShare?.(payload)) {
    try {
      await navigator.share(payload);
      track('share_clicked');
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  byId('story-download').click();
  shareStatus.textContent = 'Open the saved PNG in Instagram Stories.';

}

function resetInputState() {
  inputRevision += 1;
  urlInput.removeAttribute('aria-invalid');
  formError.textContent = '';
}

form.addEventListener('submit', rankBrand);
urlInput.addEventListener('input', resetInputState);
form.addEventListener('change', (event) => {
  if (event.target.name === 'type') resetInputState();
});
byId('demo-button').addEventListener('click', () => {
  if (submit.disabled) return;
  form.elements.type.value = 'website';
  urlInput.value = 'gullylabs.com';
  resetInputState();
  form.requestSubmit();
});
byId('try-again').addEventListener('click', () => {
  currentResult = undefined;
  result.hidden = true;
  landing.hidden = false;
  urlInput.value = '';
  resetInputState();
  urlInput.focus();
});
byId('share-button').addEventListener('click', share);
byId('copy-link').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(friendUrl.href);
    shareStatus.textContent = 'Link copied. Paste it into a Story link sticker.';
    track('share_clicked');
  } catch {
    const link = document.createElement('a');
    link.href = friendUrl.href;
    link.textContent = friendUrl.href;
    shareStatus.replaceChildren('Copy this link for your Story sticker: ', link);
  }
});
for (const control of [whatsapp, download, byId('story-preview-link'), byId('story-download')]) {
  control.addEventListener('click', () => track('share_clicked'));
}
byId('waitlist-link').addEventListener('click', () => track('waitlist_clicked'));
byId('footer-waitlist')?.addEventListener('click', () => track('waitlist_clicked'));

if (new URL(window.location.href).searchParams.get('ref') === 'share') track('referred_visit');
