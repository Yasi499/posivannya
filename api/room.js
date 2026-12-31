// Одна кімната = один hash у Redis. Поле = під'їзд (b:), квартира (f:), візит кожного (v:) учасник (p:), поверх (e:), черга (q:), склад під'їзду (c:)
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const TTL = 60 * 60 * 24 * 30; // через 30 днів після останнього запису все видаляється само
const MAX_FIELDS = 3000;
const ROOM = /^[a-z0-9]{12}$/;
const FIELD = /^(q:main|[bc]:[a-z0-9]{6}|p:[a-z0-9]{6}|e:[a-z0-9]{6}:\d{1,2}|f:[a-z0-9]{6}:\d{1,4}|v:[a-z0-9]{6}:\d{1,4}:[a-z0-9]{6})$/;
const memory = new Map(); // тільки для запуску на своєму комп'ютері

async function redis(commands) {
  const r = await fetch(URL_ + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!r.ok) throw new Error('redis ' + r.status);
  const out = await r.json();
  const bad = out.find((x) => x.error);
  if (bad) throw new Error(bad.error);
  return out.map((x) => x.result);
}

async function read(room) {
  if (!URL_) return Object.fromEntries(memory.get(room) || []);
  const [flat] = await redis([['HGETALL', 'room:' + room]]);
  const data = {};
  for (let i = 0; i < flat.length; i += 2) data[flat[i]] = JSON.parse(flat[i + 1]);
  return data;
}

async function write(room, changes) {
  const set = changes.filter(([, v]) => v !== null);
  const del = changes.filter(([, v]) => v === null).map(([k]) => k);
  if (!URL_) {
    const m = memory.get(room) || new Map();
    set.forEach(([k, v]) => m.set(k, v));
    del.forEach((k) => m.delete(k));
    memory.set(room, m);
    return;
  }
  const key = 'room:' + room;
  const cmds = [];
  if (set.length) cmds.push(['HSET', key, ...set.flatMap(([k, v]) => [k, JSON.stringify(v)])]);
  if (del.length) cmds.push(['HDEL', key, ...del]);
  cmds.push(['EXPIRE', key, TTL]);
  await redis(cmds);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (process.env.VERCEL && (!URL_ || !TOKEN)) return res.status(503).json({ error: 'no-db' });
  const room = String(req.query.room || '');
  if (!ROOM.test(room)) return res.status(400).json({ error: 'bad-room' });
  try {
    if (req.method === 'POST') {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const changes = Object.entries(body.set || {});
      const ok = changes.length > 0 && changes.length <= 500 && changes.every(([k, v]) =>
        FIELD.test(k) && (v === null || (typeof v === 'object' && !Array.isArray(v) && JSON.stringify(v).length <= 1000)));
      if (!ok) return res.status(400).json({ error: 'bad-data' });
      if (Object.keys(await read(room)).length + changes.length > MAX_FIELDS) return res.status(413).json({ error: 'full' });
      await write(room, changes);
    } else if (req.method !== 'GET') {
      return res.status(405).json({ error: 'method' });
    }
    return res.status(200).json({ data: await read(room) });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'server' });
  }
}
