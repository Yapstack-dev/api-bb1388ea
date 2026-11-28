const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const STATUSES = ['to-do', 'in-progress', 'done'];
let pool = null;
let ready = false;

async function connectLoop() {
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    let p;
    try {
      p = new Pool({ connectionString: process.env.DATABASE_URL });
      p.on('error', () => {});
      await p.query(
        'CREATE TABLE IF NOT EXISTS tasks (id SERIAL PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL DEFAULT \'to-do\', created TIMESTAMPTZ NOT NULL DEFAULT NOW())'
      );
      pool = p;
      ready = true;
      console.log('database ready');
      return;
    } catch (e) {
      console.error('database not ready: ' + e.message);
      if (p) p.end().catch(() => {});
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  console.error('gave up connecting to database');
}

function requireDb(req, res, next) {
  if (!ready) return res.status(503).json({ error: 'database not ready' });
  next();
}

app.get('/health', (req, res) => {
  if (ready) return res.status(200).json({ ok: true });
  res.status(503).json({ ok: false });
});

app.get('/', (req, res) => {
  res.json({
    service: 'api',
    description: 'Simple task tracker',
    endpoints: [
      { method: 'GET', path: '/' },
      { method: 'GET', path: '/health' },
      { method: 'GET', path: '/tasks' },
      { method: 'POST', path: '/tasks' },
      { method: 'PATCH', path: '/tasks/{id}' }
    ]
  });
});

const cols = 'id, title, status, created';

app.get('/tasks', requireDb, async (req, res) => {
  try {
    const r = await pool.query('SELECT ' + cols + ' FROM tasks ORDER BY id');
    res.json(r.rows);
  } catch (e) {
    res.status(500).json({ error: 'internal error' });
  }
});

app.post('/tasks', requireDb, async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'body must be a JSON object' });
  }
  const { title } = body;
  const status = body.status === undefined ? 'to-do' : body.status;
  if (typeof title !== 'string' || title.trim() === '') {
    return res.status(400).json({ error: 'title must be a non-empty string' });
  }
  if (!STATUSES.includes(status)) {
    return res.status(400).json({ error: 'status must be one of ' + STATUSES.join(', ') });
  }
  try {
    const r = await pool.query(
      'INSERT INTO tasks (title, status) VALUES ($1, $2) RETURNING ' + cols,
      [title.trim(), status]
    );
    res.status(201).json(r.rows[0]);
  } catch (e) {
    res.status(500).json({ error: 'internal error' });
  }
});

app.patch('/tasks/:id', requireDb, async (req, res) => {
  if (!/^\d+$/.test(req.params.id) || Number(req.params.id) > 2147483647) {
    return res.status(400).json({ error: 'id must be a positive integer' });
  }
  const body = req.body;
  if (!body || typeof body !== 'object' || !STATUSES.includes(body.status)) {
    return res.status(400).json({ error: 'status must be one of ' + STATUSES.join(', ') });
  }
  try {
    const r = await pool.query(
      'UPDATE tasks SET status = $1 WHERE id = $2 RETURNING ' + cols,
      [body.status, Number(req.params.id)]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: 'task not found' });
    res.json(r.rows[0]);
  } catch (e) {
    res.status(500).json({ error: 'internal error' });
  }
});

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'invalid JSON' });
  }
  res.status(500).json({ error: 'internal error' });
});

const port = process.env.PORT || 3000;
app.listen(port, '0.0.0.0', () => console.log('listening on ' + port));
connectLoop();
