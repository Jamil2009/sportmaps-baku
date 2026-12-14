import basicSsl from '@vitejs/plugin-basic-ssl';
import react from '@vitejs/plugin-react';
import { mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import type { IncomingMessage } from 'node:http';
import path from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Content-Security-Policy for the built site (GitHub Pages can't send headers, so it goes in a
 * meta tag). Map tiles come from openstreetmap.org, street addresses from OSM's Nominatim; all
 * code comes from this origin. Not applied in development, where Vite injects inline scripts.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "connect-src 'self' https://nominatim.openstreetmap.org",
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  "worker-src 'self'",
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
    server.middlewares.use('/__sportmaps', (req, res) => {
      const send = (code: number, body: unknown) => {
        res.statusCode = code;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(body));
      };
      void (async () => {
        try {
          const url = req.url ?? '';
          if (req.method === 'GET' && url === '/ping') return send(200, { ok: true });
          if (req.method !== 'POST') return send(405, { error: 'POST only' });
          const photo = /^\/photo\/([^/]+)$/.exec(url);
          if (photo) {
            const name = photo[1] ?? '';
            if (!PHOTO_FILE.test(name)) return send(400, { error: 'bad photo name' });
            await mkdir(photoDir, { recursive: true });
            await writeFile(path.join(photoDir, name), await readBody(req));
            return send(200, { ok: true });
          }
          if (url === '/venues') {
            const data = JSON.parse((await readBody(req)).toString('utf8')) as {
              generatedAt: string;
              venues: { photos?: string[] }[];
              coaches?: { photo?: string }[];
            };
            if (!Array.isArray(data.venues)) return send(400, { error: 'venues missing' });
            const { generatedAt, venues, coaches } = data;
            await writeFile(path.join(dataDir, 'venues.json'), JSON.stringify({ generatedAt, venues }, null, 1) + '\n');
            if (Array.isArray(coaches))
              await writeFile(path.join(dataDir, 'coaches.json'), JSON.stringify({ generatedAt, coaches }, null, 1) + '\n');
            // Remove photos that nothing uses any more (deleted venues or coaches, removed photos).
            const used = new Set([
              ...venues.flatMap((v) => v.photos ?? []),
              ...(coaches ?? []).flatMap((c) => (c.photo ? [c.photo] : [])),
            ]);
            let removed = 0;
            for (const f of await readdir(photoDir)) {
              if (!PHOTO_FILE.test(f)) continue;
              if (!used.has(f.replace(/(_t)?\.jpg$/, ''))) {
                await unlink(path.join(photoDir, f));
                removed++;
              }
            }
            return send(200, { ok: true, removed });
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
  plugins: [react(), contentSecurityPolicy(), publishToRepo(), ...(mode === 'phone' ? [basicSsl()] : [])],
  define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
  build: { target: 'es2022' },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
}));
