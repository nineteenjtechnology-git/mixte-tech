import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve, relative, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const port = Number(process.env.PORT) || 8080;

const headersFile = join(root, '_headers');

const SEC = existsSync(headersFile)
  ? Object.fromEntries(
      readFileSync(headersFile, 'utf8')
        .split(/\r?\n\r?\n/)[0]
        .split(/\r?\n/)
        .slice(1)
        .map((line) => line.trim().split(/: (.+)/).slice(0, 2))
        .filter(([key, value]) => key && value)
    )
  : {};

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon'
};

function respond(res, status, message) {
  res.writeHead(status, {
    ...SEC,
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store'
  });

  res.end(message);
}

createServer((req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method)) {
      return respond(res, 405, 'Method Not Allowed');
    }

    const url = new URL(req.url, 'http://localhost');
    const rawPath = url.pathname;

    // Refuser les chemins suspects.
    if (
      /%2f|%5c/i.test(rawPath) ||
      rawPath.includes('\\')
    ) {
      return respond(res, 400, 'Invalid path');
    }

    let pathname = decodeURIComponent(rawPath);

    if (
      pathname.includes('\0') ||
      pathname.includes('\\') ||
      pathname.split('/').includes('..')
    ) {
      return respond(res, 400, 'Invalid path');
    }

    // Convertir le chemin URL en chemin local.
    let filePath = resolve(root, '.' + pathname);

    // Empêcher tout accès en dehors de public/.
    const rel = relative(root, filePath);

    if (
      rel === '..' ||
      rel.startsWith('..' + sep) ||
      resolve(root, rel) !== filePath
    ) {
      return respond(res, 403, 'Forbidden');
    }

    if (existsSync(filePath) && statSync(filePath).isDirectory()) {
      if (!pathname.endsWith('/')) {
        res.writeHead(301, {
          ...SEC,
          Location: pathname + '/' + url.search
        });

        return res.end();
      }

      filePath = join(filePath, 'index.html');
    }

    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      const notFound = join(root, '404.html');

      if (existsSync(notFound)) {
        res.writeHead(404, {
          ...SEC,
          'Content-Type': TYPES['.html']
        });

        return res.end(req.method === 'HEAD' ? undefined : readFileSync(notFound));
      }

      return respond(res, 404, 'Not Found');
    }

    const contentType = TYPES[extname(filePath).toLowerCase()]
      || 'application/octet-stream';

    res.writeHead(200, {
      ...SEC,
      'Content-Type': contentType,
      'Cache-Control': pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache'
    });

    if (req.method === 'HEAD') {
      return res.end();
    }

    res.end(readFileSync(filePath));

  } catch (error) {
    if (error instanceof URIError) {
      return respond(res, 400, 'Malformed URL');
    }

    console.error('Server error:', error);
    respond(res, 500, 'Internal Server Error');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Mixte-Tech disponible sur http://localhost:${port}/`);
});