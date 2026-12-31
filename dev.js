// Запуск на своєму комп'ютері: node dev.js → http://localhost:3000
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import handler from './api/room.js';
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/room') {
    let raw = '';
    for await (const c of req) raw += c;
    try { req.body = raw ? JSON.parse(raw) : undefined; } catch { req.body = undefined; }
    req.query = Object.fromEntries(url.searchParams);
    res.status = (c) => ((res.statusCode = c), res);
    res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
    return handler(req, res);
  }
  if (url.pathname === '/sw.js') {
    res.setHeader('Content-Type', 'text/javascript');
    return res.end(await readFile(new URL('./public/sw.js', import.meta.url)));
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(await readFile(new URL('./public/index.html', import.meta.url)));
}).listen(3000, () => console.log('http://localhost:3000'));
