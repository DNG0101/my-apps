import http from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
const root = path.resolve('_site');
const port = Number(process.env.PORT || 4173);
const base = process.env.SITE_BASE_PATH || '/';
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
http.createServer(async (req, res) => {
  try {
    const requested = new URL(req.url, 'http://localhost').pathname;
    if (!requested.startsWith(base)) throw new Error('Outside preview base');
    const pathname = '/' + decodeURIComponent(requested.slice(base.length));
    let target = path.resolve(root, '.' + pathname);
    if (target !== root && !target.startsWith(root + path.sep)) throw new Error('Invalid path');
    if ((await fs.stat(target)).isDirectory()) target = path.join(target, 'index.html');
    const data = await fs.readFile(target); res.writeHead(200, { 'Content-Type': types[path.extname(target)] || 'application/octet-stream' }); res.end(data);
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`Preview: http://127.0.0.1:${port}${base}`));
