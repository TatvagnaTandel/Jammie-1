import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, extname, sep } from 'node:path';
import { rankInput } from './rank.mjs';
import { eventNames, record } from './storage.mjs';

const publicDir = fileURLToPath(new URL('./public', import.meta.url));
const brands = JSON.parse(await readFile(new URL('./demo.json', import.meta.url))).brands;
const types = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.png':'image/png', '.svg':'image/svg+xml', '.woff2':'font/woff2', '.webp':'image/webp', '.ico':'image/x-icon' };
const json = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
};
const attr = value => value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
function headExtras(req) {
  const origin = process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN).origin
    : new URL('http://' + (req.headers.host || 'localhost')).origin;
  const invite = attr(origin + '/?ref=share');
  const image = attr(origin + '/assets/share-preview.png');
  let tags = `<meta property="og:type" content="website"><meta property="og:title" content="How does your brand stack up?"><meta property="og:description" content="A founder challenged you. Check your brand on Jammie’s prototype leaderboard."><meta property="og:url" content="${invite}"><meta property="og:image" content="${image}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">`;
  const id = process.env.UMAMI_WEBSITE_ID;
  if (id && /^[\w-]+$/.test(id)) tags += `<script defer src="https://cloud.umami.is/script.js" data-website-id="${id}"></script>`;
  return tags;
}
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/rank' && req.method === 'GET') {
      try { return json(res, 200, await rankInput(url.searchParams, brands)); }
      catch (err) { return json(res, 400, { error: err.message }); }
    }
    if (url.pathname === '/api/events' && req.method === 'POST') {
      if (req.headers['sec-fetch-site'] === 'cross-site') return json(res, 403, {error:'Cross-site request.'});
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 500) return json(res, 413, {error:'Too large.'});
      }
      let event;
      try { event = JSON.parse(body)?.event; } catch {}
      if (!eventNames.includes(event)) return json(res, 400, {error:'Unknown event.'});
      record(event);
      res.writeHead(204); return res.end();
    }
    if (!['GET', 'HEAD'].includes(req.method)) return json(res, 405, {error:'Method unavailable.'});
    const requested = decodeURIComponent(url.pathname);
    const file = resolve(publicDir, '.' + (requested === '/' ? '/index.html' : requested));
    if (!file.startsWith(publicDir + sep) || !types[extname(file)]) return json(res,404,{error:'Page not found.'});
    const info = await stat(file);
    if (!info.isFile()) return json(res,404,{error:'Page not found.'});
    res.setHeader('Content-Type',types[extname(file)]);
    if (file === resolve(publicDir, 'index.html')) {
      const html = (await readFile(file, 'utf8')).replace('</head>', headExtras(req) + '</head>');
      res.end(req.method === 'HEAD' ? undefined : html);
    } else if (req.method === 'HEAD') res.end();
    else createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch (err) {
    const status = err.code === 'ENOENT' ? 404 : err instanceof URIError ? 400 : 500;
    return json(res, status, {error: status === 404 ? 'Page not found.' : 'Unable to handle this request.'});
  }
});
const port = Number(process.env.PORT || 4173);
server.listen(port, process.env.HOST || '127.0.0.1', () => console.log('Brand Standings listening on', server.address()));
