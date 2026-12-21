import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import type { Plugin, Rollup } from 'vite';

export const LOCAL_CSP = "default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

interface LocalBuildOptions {
  base: string;
  name: string;
  id: string;
  description: string;
  themeColor?: string;
}

function checksum(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(checksum(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, crc]);
}

// Three ranked bars on the rust accent, kept inside the safe area for masked
// app icons. The longest bar is the strongest signal.
function appIcon(size: number): Buffer {
  const rust = [154, 52, 18];
  const paper = [242, 240, 237];
  const bars = [[0.2, 0.27, 0.6], [0.2, 0.45, 0.42], [0.2, 0.63, 0.26]];
  const pixels = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const px = (x + 0.5) / size;
      const py = (y + 0.5) / size;
      const mark = bars.some(([left, top, length]) => px >= left && px <= left + length && py >= top && py <= top + 0.1);
      const color = mark ? paper : rust;
      const offset = y * (size * 4 + 1) + 1 + x * 4;
      for (let channel = 0; channel < 3; channel += 1) pixels[offset + channel] = color[channel];
      pixels[offset + 3] = 255;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(pixels)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function listPublicFiles(directory: string, prefix = ''): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listPublicFiles(join(directory, entry.name), `${prefix}${entry.name}/`) : [`${prefix}${entry.name}`]
  );
}

function assetBytes(asset: Rollup.OutputAsset | Rollup.OutputChunk): string | Uint8Array {
  return asset.type === 'chunk' ? asset.code : asset.source;
}

function serviceWorker(cachePrefix: string, version: string, base: string, files: string[]): string {
  return `const CACHE_PREFIX = ${JSON.stringify(cachePrefix)};
const CACHE_NAME = CACHE_PREFIX + ${JSON.stringify(version)};
const BASE = ${JSON.stringify(base)};
const PRECACHE = ${JSON.stringify(files)};

// 'pass' leaves the request alone, 'network-first' is for the app page, 'cache-first' for fixed built files.
function strategyFor(request, url) {
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return 'pass';
  return request.mode === 'navigate' ? 'network-first' : 'cache-first';
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then(async (cache) => {
    try {
      // 'reload' skips the HTTP cache, so a new worker never stores a stale page.
      await cache.addAll(PRECACHE.map((file) => new Request(file, { cache: 'reload' })));
    } catch (error) {
      await caches.delete(CACHE_NAME);
      throw error;
    }
  }));
});

// A waiting worker takes over only when the page asks, so unsaved input is never lost to an automatic reload.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then(async (keys) => {
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  }));
});

async function networkFirst(request) {
  try {
    return await fetch(request.url, { cache: 'no-cache', credentials: 'same-origin' });
  } catch (error) {
    const cache = await caches.open(CACHE_NAME);
    const page = await cache.match(BASE + 'index.html');
    if (page) return page;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  // Built assets are fixed files; server CORS negotiation headers do not change them.
  const cached = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
  return cached || fetch(request);
}

self.addEventListener('fetch', (event) => {
  const strategy = strategyFor(event.request, new URL(event.request.url));
  if (strategy === 'pass') return;
  event.respondWith(strategy === 'network-first' ? networkFirst(event.request) : cacheFirst(event.request));
});
`;
}

export function localFirstBuild(options: LocalBuildOptions): Plugin {
  const { base, name, id, description, themeColor = '#f2f0ed' } = options;
  if (!base.startsWith('/') || !base.endsWith('/')) throw new Error('Local app base must begin and end with /.');

  let publicDir = '';

  return {
    name: 'local-first-build',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      publicDir = config.publicDir || '';
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return {
          html: html.replace(/\s*<meta\b(?=[^>]*\bproperty=["']og:url["'])[^>]*>/gi, ''),
          tags: [
            { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: LOCAL_CSP }, injectTo: 'head-prepend' },
            { tag: 'link', attrs: { rel: 'manifest', href: `${base}manifest.webmanifest` }, injectTo: 'head' },
          ],
        };
      },
    },
    generateBundle: {
      order: 'post',
      handler(_outputOptions, bundle) {
        const generated: Record<string, string | Buffer> = {
          'manifest.webmanifest': JSON.stringify({
            id: base,
            name,
            short_name: name,
            description,
            start_url: base,
            scope: base,
            display: 'standalone',
            background_color: themeColor,
            theme_color: themeColor,
            icons: [192, 512].map((size) => ({ src: `${base}icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any maskable' })),
          }, null, 2),
          'icon-192.png': appIcon(192),
          'icon-512.png': appIcon(512),
        };
        // Files copied as-is from the public folder (the favicon) are not part of the bundle.
        const publicFiles = publicDir && existsSync(publicDir) ? listPublicFiles(publicDir) : [];
        const digest = createHash('sha256');
        for (const [fileName, asset] of Object.entries(bundle).sort(([left], [right]) => left.localeCompare(right))) {
          digest.update(fileName);
          digest.update(assetBytes(asset));
        }
        for (const [fileName, source] of Object.entries(generated)) {
          digest.update(fileName);
          digest.update(source);
          this.emitFile({ type: 'asset', fileName, source });
        }
        for (const fileName of publicFiles) {
          digest.update(fileName);
          digest.update(readFileSync(join(publicDir, fileName)));
        }
        const files = [...new Set([base, ...publicFiles.map((fileName) => `${base}${fileName}`), ...Object.keys(bundle).map((fileName) => `${base}${fileName}`), ...Object.keys(generated).map((fileName) => `${base}${fileName}`), `${base}sw.js`])].sort();
        const prefix = `${id}-offline-${base.replace(/[^a-zA-Z0-9]/g, '_')}-`;
        digest.update(serviceWorker(prefix, '', base, files));
        const version = digest.digest('hex').slice(0, 16);
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: serviceWorker(prefix, version, base, files) });
      },
    },
  };
}
