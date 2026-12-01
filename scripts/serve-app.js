'use strict';

/**
 * Minimal static server for the app under test.
 *
 * Why it exists: the dummy app calls fetch('/api/send-message') with a relative URL,
 * which does not work from file:// and can't be intercepted reliably there. Serving it
 * over http://127.0.0.1 gives the app a real origin so page.route() can mock the API.
 *
 * Design choices (zero dependencies, nothing to patch, nothing to misconfigure):
 *  - Binds to loopback only, never to the network.
 *  - Allow-list of exactly one file; no path is ever joined from user input, so path
 *    traversal is impossible by construction.
 *  - There is deliberately NO backend: any /api/* call that a test forgot to mock gets a
 *    404 with an explanatory message instead of silently passing.
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT) || 4173;
const APP_FILE = path.join(__dirname, '..', 'app', 'dummy-messaging-app.html');
const APP_PATHS = new Set(['/', '/index.html', '/dummy-messaging-app.html']);

const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

function send(res, status, contentType, body) {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': contentType });
  res.end(body);
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = new URL(req.url ?? '/', `http://${HOST}`).pathname;
  } catch {
    return send(res, 400, 'text/plain; charset=utf-8', 'Bad request');
  }

  if (!APP_PATHS.has(pathname)) {
    return send(
      res,
      404,
      'text/plain; charset=utf-8',
      `Not found: ${pathname}\nThis server only serves the app. API calls must be mocked with page.route().`,
    );
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return send(res, 405, 'text/plain; charset=utf-8', 'Method not allowed');
  }

  fs.readFile(APP_FILE, (error, html) => {
    if (error) {
      return send(res, 500, 'text/plain; charset=utf-8', 'Could not read the app file');
    }
    send(res, 200, 'text/html; charset=utf-8', req.method === 'HEAD' ? undefined : html);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`App under test: http://${HOST}:${PORT}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
