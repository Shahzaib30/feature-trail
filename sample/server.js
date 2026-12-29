// A tiny notes app. Start it with: node sample/server.js
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const store = require('./store');

const port = process.env.PORT || 3000;
const pages = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
};

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

function readNote(body) {
  try {
    const { text } = JSON.parse(body);
    return typeof text === 'string' ? text.trim() : '';
  } catch {
    return '';
  }
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/notes') {
    sendJson(res, 200, store.all());
  } else if (req.method === 'POST' && req.url === '/notes') {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      const text = readNote(body);
      if (!text) return sendJson(res, 400, { error: 'Write something first.' });
      store.add(text);
      sendJson(res, 201, { text });
    });
  } else if (req.method === 'GET' && Object.hasOwn(pages, req.url)) {
    const [name, type] = pages[req.url];
    res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
    res.end(fs.readFileSync(path.join(__dirname, 'public', name)));
  } else {
    sendJson(res, 404, { error: 'Not found' });
  }
});

server.listen(port, '127.0.0.1', () => console.log(`Notes app on http://localhost:${port}`));
