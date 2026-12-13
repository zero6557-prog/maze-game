// Local play server for Lumen Labyrinth (Node 22, standard library
// only): `node serve.ts` serves game/ at http://localhost:8080 so the
// entry can be played in desktop Chrome with no build step. It refuses
// any path that climbs out of game/ and otherwise stays out of the way.

import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('./game', import.meta.url)));
const args = process.argv.slice(2);
const portFlag = args.indexOf('--port');
const asked = portFlag === -1 ? 8080 : Number(args[portFlag + 1]);
const port = Number.isInteger(asked) && asked > 0 && asked < 65536 ? asked : 8080;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

createServer(async (request, response) => {
  const url = new URL(request.url || '/', 'http://localhost');
  const wanted = url.pathname === '/' ? '/index.html' : url.pathname;
  const path = resolve(join(root, '.' + normalize(decodeURIComponent(wanted))));
  if (path !== root && !path.startsWith(root + sep)) {
    response.writeHead(403).end('outside game/');
    return;
  }
  try {
    const body = await readFile(path);
    response.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
    response.end(body);
  } catch {
    response.writeHead(404).end('not found');
  }
}).listen(port, () => {
  console.log('Lumen Labyrinth at http://localhost:' + port + '/');
});
