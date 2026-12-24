const express = require('express'), bcrypt = require('bcryptjs'), crypto = require('crypto');
const rateLimit = require('express-rate-limit'), { Pool } = require('pg');
const db = new Pool({ connectionString: process.env.DATABASE_URL });
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '30mb' }));

const fs = require('fs');
const path = require('path');

// Add live desktop downloads to the landing page without editing the large editor UI.
app.get(['/', '/index.html'], (req, res, next) => {
  fs.readFile(path.join(__dirname, 'public', 'index.html'), 'utf8', (err, html) => {
    if (err) return next(err);
    const heroStart = html.indexOf('<section id="hero"');
    const heroEnd = heroStart < 0 ? -1 : html.indexOf('</section>', heroStart);
    if (heroStart < 0 || heroEnd < 0) return res.type('html').send(html);
    const downloads = `
<section id="downloads" class="px-6 py-12 text-center border-y border-[var(--line)]">
  <p class="text-sm uppercase tracking-widest text-[var(--mute)]">Halide for desktop</p>
  <h2 class="text-3xl md:text-4xl font-extrabold mt-2">Take your editing further.</h2>
  <p id="download-version" class="mt-2 text-[var(--mute)]" aria-live="polite">Finding the latest release…</p>
  <div class="flex flex-wrap justify-center gap-3 mt-6">
    <a id="download-windows" class="halide-download" href="https://github.com/Nyx-s3z/Halide-Releases/releases" aria-label="Download Halide for Windows">Windows <span>.exe</span></a>
    <a id="download-mac" class="halide-download" href="https://github.com/Nyx-s3z/Halide-Releases/releases" aria-label="Download Halide for macOS">macOS <span>.dmg</span></a>
  </div>
  <a class="inline-block mt-4 text-sm underline text-[var(--mute)]" href="https://github.com/Nyx-s3z/Halide-Releases/releases">View all releases</a>
</section>`;
    html = html.slice(0, heroEnd + '</section>'.length) + downloads + html.slice(heroEnd + '</section>'.length);
    html = html.replace('</head>', '<link rel="stylesheet" href="/downloads.css">\n</head>');
    html = html.replace('</body>', '<script defer src="/downloads.js"></script>\n</body>');
    res.type('html').send(html);
  });
});

app.use(express.static('public'));
app.use(['/api/login', '/api/signup'], rateLimit({ windowMs: 15 * 60000, max: 30, message: { error: 'Too many tries. Wait a few minutes.' } }));

const sha = t => crypto.createHash('sha256').update(t).digest('hex');
const tokenOf = req => /(?:^|; )sid=([a-f0-9]+)/.exec(req.headers.cookie || '')?.[1] || '';
const wrap = fn => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(500).json({ error: 'Something went wrong.' }); });
const auth = fn => wrap(async (req, res) => {
  const { rows } = await db.query('select u.* from sessions s join users u on u.id=s.user_id where s.token=$1 and s.expires>now()', [sha(tokenOf(req))]);
  if (!rows[0]) return res.status(401).json({ error: 'Please sign in.' });
  req.user = rows[0];
  await fn(req, res);
});
async function signIn(res, u) {
  const token = crypto.randomBytes(32).toString('hex');
  await db.query("insert into sessions values($1,$2,now()+interval '30 days')", [sha(token), u.id]);
  res.cookie('sid', token, { httpOnly: true, sameSite: 'lax', secure: !!process.env.RAILWAY_ENVIRONMENT, maxAge: 30 * 864e5 });
  res.json({ email: u.email, name: u.username });
}
app.post('/api/signup', wrap(async (req, res) => {
  const { username = '', password = '' } = req.body, email = String(req.body.email || '').toLowerCase();
  const bad = error => res.status(400).json({ error });
  if (!/^\w{3,16}$/.test(username)) return bad('Use 3 to 16 letters, numbers or underscores for your username.');
  if (!/^\S+@\S+\.\S+$/.test(email)) return bad('Enter an email address.');
  if (password.length < 8 || password.length > 72 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[^A-Za-z0-9\s]/.test(password))
    return bad('Your password needs 8 to 72 characters, with an uppercase letter, a lowercase letter and a symbol.');
  try {
    const { rows } = await db.query('insert into users(username,email,hash) values($1,$2,$3) returning *', [username, email, await bcrypt.hash(password, 12)]);
    await signIn(res, rows[0]);
  } catch (e) {
    if (e.code !== '23505') throw e;
    bad('That username or email is already taken.');
  }
}));
app.post('/api/login', wrap(async (req, res) => {
  const id = String(req.body.email || '').toLowerCase();
  const { rows } = await db.query('select * from users where email=$1 or lower(username)=$1', [id]);
  if (!rows[0] || !(await bcrypt.compare(String(req.body.password || ''), rows[0].hash)))
    return res.status(401).json({ error: 'That username, email or password doesn’t match.' });
  await signIn(res, rows[0]);
}));
app.post('/api/logout', wrap(async (req, res) => {
  await db.query('delete from sessions where token=$1', [sha(tokenOf(req))]);
  res.clearCookie('sid').json({});
}));
app.get('/api/me', auth(async (req, res) => res.json({ email: req.user.email, name: req.user.username })));
app.get('/api/projects', auth(async (req, res) => {
  const { rows } = await db.query('select data from projects where user_id=$1 order by id', [req.user.id]);
  res.json(rows.map(r => ({ ...r.data, email: req.user.email })));
}));
app.put('/api/projects/:id', auth(async (req, res) => {
  if (!/^\d{1,15}$/.test(req.params.id)) return res.status(400).json({ error: 'Bad project.' });
  const { base, paint, thumb, s } = req.body;
  await db.query('insert into projects values($1,$2,$3) on conflict(user_id,id) do update set data=$3',
    [req.user.id, req.params.id, { id: Number(req.params.id), base, paint, thumb, s }]);
  res.json({});
}));

db.query(`
  create table if not exists users(id serial primary key, username text not null, email text not null unique, hash text not null);
  create unique index if not exists users_name on users(lower(username));
  create table if not exists sessions(token text primary key, user_id int references users on delete cascade, expires timestamptz not null);
  create table if not exists projects(user_id int references users on delete cascade, id bigint, data jsonb not null, primary key(user_id,id));
`).then(() => app.listen(process.env.PORT || 3000, () => console.log('Halide is running')))
  .catch(e => { console.error(e); process.exit(1); });
