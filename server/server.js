const http = require('http');
const fs = require('fs');
const path = require('path');
const { Game } = require('./game');

const PUBLIC_DIRECTORY = path.join(__dirname, '..', 'public');
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(body);
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', chunk => {
      body += chunk;
      if (body.length > 65536) {
        const error = new Error('Anfrage ist zu groß.');
        error.status = 413;
        reject(error);
        request.destroy();
      }
    });
    request.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        error.status = 400;
        reject(error);
      }
    });
    request.on('error', reject);
  });
}

function serveStatic(request, response, pathname) {
  let relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const filename = path.resolve(PUBLIC_DIRECTORY, relative);
  if (!filename.startsWith(`${PUBLIC_DIRECTORY}${path.sep}`)) {
    sendJson(response, 403, { ok: false, error: 'Zugriff verweigert.' });
    return;
  }
  fs.readFile(filename, (error, content) => {
    if (error) {
      if (error.code === 'ENOENT' && !path.extname(relative)) {
        serveStatic(request, response, '/index.html');
        return;
      }
      sendJson(response, 404, { ok: false, error: 'Datei nicht gefunden.' });
      return;
    }
    const extension = path.extname(filename);
    const cacheControl = ['.html', '.css', '.js'].includes(extension) ? 'no-cache' : 'public, max-age=300';
    response.writeHead(200, {
      'Content-Type': MIME_TYPES[extension] || 'application/octet-stream',
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff'
    });
    response.end(content);
  });
}

function createApplication(options = {}) {
  const game = options.game || new Game({ dataFile: options.dataFile });
  const server = http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      if (url.pathname === '/api/health' && request.method === 'GET') {
        sendJson(response, 200, { ok: true, players: Object.keys(game.world.players).length, elapsed: game.world.elapsed });
        return;
      }
      if (url.pathname === '/api/config' && request.method === 'GET') {
        sendJson(response, 200, { ok: true, config: game.config() });
        return;
      }
      if (url.pathname === '/api/join' && request.method === 'POST') {
        const body = await readJson(request);
        const player = game.join(body);
        sendJson(response, 200, {
          ok: true,
          playerId: player.id,
          token: player.token,
          state: game.snapshot(player),
          config: game.config()
        });
        return;
      }
      if (url.pathname === '/api/state' && request.method === 'POST') {
        const body = await readJson(request);
        const player = game.authenticate(body.playerId, body.token);
        sendJson(response, 200, { ok: true, state: game.snapshot(player) });
        return;
      }
      if (url.pathname === '/api/command' && request.method === 'POST') {
        const body = await readJson(request);
        const result = game.command(body.playerId, body.token, body.command);
        sendJson(response, 200, result);
        return;
      }
      if (url.pathname.startsWith('/api/')) {
        sendJson(response, 404, { ok: false, error: 'API-Endpunkt nicht gefunden.' });
        return;
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'Methode nicht erlaubt.' });
        return;
      }
      serveStatic(request, response, url.pathname);
    } catch (error) {
      sendJson(response, error.status || 500, { ok: false, error: error.message || 'Interner Serverfehler.' });
    }
  });
  return { server, game };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  const dataFile = process.env.DATA_FILE || (process.env.DATA_DIR ? path.join(process.env.DATA_DIR, 'world.json') : undefined);
  const { server, game } = createApplication({ dataFile });
  let previousTick = Date.now();
  const ticker = setInterval(() => {
    const now = Date.now();
    game.tick((now - previousTick) / 1000);
    previousTick = now;
  }, 100);
  server.listen(port, host, () => {
    console.log(`MyLittleFarm läuft auf http://${host}:${port}`);
  });
  const shutdown = () => {
    clearInterval(ticker);
    game.close();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = { createApplication, sendJson, readJson, serveStatic };
