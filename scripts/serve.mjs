// 本地静态服务器，行为和 GitHub Pages 一样：子目录、目录首页、补斜杠、404.html、谁都可以来读。tls 给了证书就用 HTTPS
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createSecure } from 'node:https';
import { extname, join, normalize } from 'node:path';
import { createGzip } from 'node:zlib';

const TYPE = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
};

export function serve({ dir = 'dist', base = process.env.BASE_PATH ?? '/ski-coach/', port = 0, tls } = {}) {
  const answer = (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const send = (file, status = 200) => {
      const type = TYPE[extname(file)] ?? 'application/octet-stream';
      const zip = /text|javascript|json|svg|xml/.test(type) && /gzip/.test(req.headers['accept-encoding'] ?? '');
      res.writeHead(status, { 'content-type': type, 'cache-control': 'max-age=600', 'access-control-allow-origin': '*', ...(zip ? { 'content-encoding': 'gzip' } : {}) });
      const body = createReadStream(file);
      (zip ? body.pipe(createGzip()) : body).pipe(res);
    };
    if (!path.startsWith(base)) return path + '/' === base ? res.writeHead(301, { location: base }).end() : res.writeHead(404).end();
    const file = join(dir, normalize(path.slice(base.length)));
    if (!file.startsWith(normalize(dir))) return res.writeHead(403).end();
    if (existsSync(file)) {
      if (statSync(file).isFile()) return send(file);
      if (!path.endsWith('/')) return res.writeHead(301, { location: `${path}/` }).end();
      if (existsSync(join(file, 'index.html'))) return send(join(file, 'index.html'));
    }
    return send(join(dir, '404.html'), 404);
  };
  const server = tls ? createSecure(tls, answer) : createServer(answer);
  // 只叫 close，还没断的连接会接着回答，测试里“关掉”的旧网站就还活着
  const close = () => {
    server.close();
    server.closeAllConnections();
  };
  return new Promise((done) => server.listen(port, '127.0.0.1', () => done({ url: `http${tls ? 's' : ''}://127.0.0.1:${server.address().port}${base}`, close })));
}

if (process.argv[1]?.endsWith('serve.mjs')) console.log((await serve({ port: Number(process.env.PORT ?? 4173) })).url);
