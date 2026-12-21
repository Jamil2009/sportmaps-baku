import basicSsl from '@vitejs/plugin-basic-ssl';
import react from '@vitejs/plugin-react';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import type { IncomingMessage } from 'node:http';
import path from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Content-Security-Policy for the built site (GitHub Pages can't send headers, so it goes in a
 * meta tag). The map (style, vector tiles, fonts, icons) comes from OpenFreeMap, street addresses
 * from OSM's Nominatim; all code comes from this origin. MapLibre draws in a web worker
 * (same-origin file) and turns map icons into blob: images. Not applied in development, where Vite injects inline scripts.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  // Supabase (suggestions, moderation, online venues) when it is configured.
  "connect-src 'self' https://tiles.openfreemap.org https://nominatim.openstreetmap.org https://*.supabase.co",
  "img-src 'self' data: blob: https://tiles.openfreemap.org https://*.supabase.co",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const contentSecurityPolicy = (): Plugin => ({
  name: 'sportmaps-csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace(
      '<meta charset="UTF-8" />',
      `<meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
    ),
});

/** Link-preview and search tags for the app's home page (absolute URLs, as scrapers need). */
const SITE = (process.env.SITE_URL || (JSON.parse(readFileSync('package.json', 'utf8')) as { homepage: string }).homepage).replace(/\/?$/, '/');
const seoHead = (): Plugin => ({
  name: 'sportmaps-seo-head',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace(
      '</head>',
      `  <link rel="canonical" href="${SITE}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="SportMaps Baku" />
    <meta property="og:title" content="SportMaps Baku — Bakının idman yerləri · Спортивные места Баку" />
    <meta property="og:description" content="Futbol meydançaları, boks, güləş, fitnes zalları və üzgüçülük — bir xəritədə. Футбольные поля, бокс, борьба, залы и бассейны Баку на одной карте." />
    <meta property="og:url" content="${SITE}" />
    <meta property="og:image" content="${SITE}og.png" />
    <meta name="twitter:card" content="summary_large_image" />
  </head>`,
    ),
});

const readBody = (req: IncomingMessage, limit = 25 * 1024 * 1024) =>
  new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) reject(new Error('too large'));
      else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });

const PHOTO_FILE = /^p_[a-z0-9_]+\.jpg$/;

interface Entry {
  id: string;
  updatedAt: string;
  createdAt: string;
  deleted?: boolean;
  photos?: string[];
  photo?: string;
}

const photosOf = (e: Entry) => [...(e.photos ?? []), ...(e.photo ? [e.photo] : [])];

async function readList(file: string, key: string): Promise<Entry[]> {
  // A broken file must stop the publish, not be treated as empty.
  const data = JSON.parse(await readFile(file, 'utf8').catch(() => '{}')) as Record<string, unknown>;
  const list = data[key] ?? [];
  if (!Array.isArray(list)) throw new Error(`${file}: "${key}" is not a list`);
  return list as Entry[];
}

/**
 * Applies drafts to the published list. A draft older than what is published is skipped;
 * deleting your own entry removes it, deleting an imported OSM venue keeps a tombstone.
 */
function mergeDrafts(published: Entry[], drafts: Entry[]) {
  const byId = new Map(published.map((e) => [e.id, e]));
  const skipped: string[] = [];
  const dropped: string[] = [];
  let applied = 0;
  for (const d of drafts) {
    if (typeof d?.id !== 'string' || typeof d.updatedAt !== 'string') continue;
    const old = byId.get(d.id);
    if (old && old.updatedAt > d.updatedAt) {
      skipped.push(d.id);
      continue;
    }
    if (old) dropped.push(...photosOf(old));
    if (d.deleted && !d.id.startsWith('osm-')) byId.delete(d.id);
    else byId.set(d.id, d);
    applied++;
  }
  const list = [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return { list, skipped, dropped, applied };
}

/**
 * Development only: lets the app write its drafts into public/data (venues.json + photos), so
 * publishing is "press the button, then git commit + push". Never part of the built site.
 */
const publishToRepo = (): Plugin => ({
  name: 'sportmaps-publish',
  apply: 'serve',
  configureServer(server) {
    const dataDir = path.resolve(server.config.root, 'public/data');
    const photoDir = path.join(dataDir, 'photos');
    // Writes need this code: a web page on another site cannot read it (no CORS), and it is
    // handed out automatically only to this computer. A phone on the Wi-Fi (npm run phone)
    // types it in once, from the terminal.
    const code = randomBytes(3).toString('hex').toUpperCase();
    server.httpServer?.once('listening', () =>
      setTimeout(() => server.config.logger.info(`\n  SportMaps publish code for the phone: ${code}\n`), 300),
    );
    const isLocal = (req: IncomingMessage) => /^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(req.socket.remoteAddress ?? '');
    server.middlewares.use('/__sportmaps', (req, res) => {
      const send = (code: number, body: unknown) => {
        res.statusCode = code;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(body));
      };
      void (async () => {
        try {
          const url = req.url ?? '';
          if (req.method === 'GET' && url === '/ping') return send(200, { ok: true, ...(isLocal(req) ? { code } : {}) });
          if (req.method !== 'POST') return send(405, { error: 'POST only' });
          // Reject cross-site requests and anything without the code.
          const origin = req.headers.origin;
          if (origin && new URL(origin).host !== req.headers.host) return send(403, { error: 'foreign origin' });
          if (req.headers['x-sportmaps-code'] !== code) return send(403, { error: 'wrong code' });
          const photo = /^\/photo\/([^/]+)$/.exec(url);
          if (photo) {
            const name = photo[1] ?? '';
            if (!PHOTO_FILE.test(name)) return send(400, { error: 'bad photo name' });
            await mkdir(photoDir, { recursive: true });
            await writeFile(path.join(photoDir, name), await readBody(req));
            return send(200, { ok: true });
          }
          if (url === '/publish') {
            const body = JSON.parse((await readBody(req)).toString('utf8')) as { venues?: Entry[]; coaches?: Entry[] };
            if (!Array.isArray(body.venues) || !Array.isArray(body.coaches)) return send(400, { error: 'drafts missing' });
            // Merge on the server, against the files on disk: a page that loaded stale or
            // empty data can never wipe what is already published.
            const venues = await readList(path.join(dataDir, 'venues.json'), 'venues');
            const coaches = await readList(path.join(dataDir, 'coaches.json'), 'coaches');
            const v = mergeDrafts(venues, body.venues);
            const c = mergeDrafts(coaches, body.coaches);
            const generatedAt = new Date().toISOString();
            await writeFile(path.join(dataDir, 'venues.json'), JSON.stringify({ generatedAt, venues: v.list }, null, 1) + '\n');
            await writeFile(path.join(dataDir, 'coaches.json'), JSON.stringify({ generatedAt, coaches: c.list }, null, 1) + '\n');
            // Delete only photos that the published entries replaced in this publish and that
            // nothing uses any more.
            const used = new Set([...v.list, ...c.list].flatMap(photosOf));
            let removed = 0;
            for (const id of new Set([...v.dropped, ...c.dropped])) {
              if (used.has(id)) continue;
              for (const f of [`${id}.jpg`, `${id}_t.jpg`]) {
                if (!PHOTO_FILE.test(f)) continue;
                await unlink(path.join(photoDir, f)).then(() => removed++, () => {});
              }
            }
            return send(200, { ok: true, applied: v.applied + c.applied, skipped: [...v.skipped, ...c.skipped], removed });
          }
          return send(404, { error: 'unknown' });
        } catch (e) {
          send(500, { error: String(e) });
        }
      })();
    });
  },
});

export default defineConfig(({ mode }) => ({
  // Relative base: works on GitHub Pages under /sportmaps-baku/ and on a custom domain.
  base: './',
  plugins: [react(), contentSecurityPolicy(), seoHead(), publishToRepo(), ...(mode === 'phone' ? [basicSsl()] : [])],
  define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
  build: { target: 'es2022' },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
}));
