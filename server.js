const express = require('express');
const session = require('express-session');
const path = require('path');
const bcrypt = require('bcryptjs');
const { run, get, all, init } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'jiuzhou-forum-secret',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 24 * 7 },
  })
);

app.locals.siteName = '九州论坛';

app.use(async (req, res, next) => {
  res.locals.currentUser = null;
  if (req.session.userId) {
    try {
      const user = await get('SELECT id, username, display_name, avatar_url FROM users WHERE id = ?', [req.session.userId]);
      res.locals.currentUser = user;
    } catch (e) {}
  }
  next();
});

function ensureAuth(req, res, next) {
  if (!req.session.userId) return res.redirect('/login');
  next();
}

app.get('/', async (req, res) => {
  const posts = await all(
    `SELECT p.*, u.username, u.display_name, COALESCE(u.avatar_url, '') as avatar_url
     FROM posts p
     JOIN users u ON u.id = p.user_id
     ORDER BY p.created_at DESC
     LIMIT 50`
  );
  res.render('index', { posts });
});

// Auth
app.get('/register', (req, res) => {
  if (req.session.userId) return res.redirect('/');
  res.render('register', { error: null });
});

app.post('/register', async (req, res) => {
  const { username, password, display_name } = req.body;
  if (!username || !password) return res.render('register', { error: '请填写完整信息' });
  try {
    const hash = await bcrypt.hash(password, 10);
    const name = display_name && display_name.trim() ? display_name.trim() : username;
    const result = await run('INSERT INTO users (username, password_hash, display_name) VALUES (?, ?, ?)', [username.trim(), hash, name]);
    req.session.userId = result.id;
    res.redirect('/');
  } catch (e) {
    let msg = '注册失败';
    if (e && e.message && e.message.includes('UNIQUE')) msg = '用户名已被占用';
    res.render('register', { error: msg });
  }
});

app.get('/login', (req, res) => {
  if (req.session.userId) return res.redirect('/');
  res.render('login', { error: null });
});

app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  const user = await get('SELECT * FROM users WHERE username = ?', [username]);
  if (!user) return res.render('login', { error: '用户名或密码错误' });
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return res.render('login', { error: '用户名或密码错误' });
  req.session.userId = user.id;
  res.redirect('/');
});

app.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

// Posts
app.get('/posts/new', ensureAuth, (req, res) => {
  res.render('new_post', { error: null, values: {} });
});

app.post('/posts', ensureAuth, async (req, res) => {
  const { title, content } = req.body;
  if (!title || !content) return res.render('new_post', { error: '请填写标题和内容', values: { title, content } });
  const result = await run('INSERT INTO posts (user_id, title, content) VALUES (?, ?, ?)', [req.session.userId, title.trim(), content.trim()]);
  res.redirect(`/posts/${result.id}`);
});

app.get('/posts/:id', async (req, res) => {
  const id = req.params.id;
  const post = await get(
    `SELECT p.*, u.username, u.display_name, COALESCE(u.avatar_url, '') as avatar_url
     FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = ?`,
    [id]
  );
  if (!post) return res.status(404).send('帖子不存在');
  const comments = await all(
    `SELECT c.*, u.username, u.display_name, COALESCE(u.avatar_url, '') as avatar_url
     FROM comments c JOIN users u ON u.id = c.user_id WHERE c.post_id = ? ORDER BY c.created_at ASC`,
    [id]
  );
  res.render('post_show', { post, comments });
});

app.get('/posts/:id/edit', ensureAuth, async (req, res) => {
  const post = await get('SELECT * FROM posts WHERE id = ?', [req.params.id]);
  if (!post) return res.status(404).send('帖子不存在');
  if (post.user_id !== req.session.userId) return res.status(403).send('无权限');
  res.render('edit_post', { error: null, values: post });
});

app.post('/posts/:id/edit', ensureAuth, async (req, res) => {
  const { title, content } = req.body;
  const post = await get('SELECT * FROM posts WHERE id = ?', [req.params.id]);
  if (!post) return res.status(404).send('帖子不存在');
  if (post.user_id !== req.session.userId) return res.status(403).send('无权限');
  await run('UPDATE posts SET title = ?, content = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [title, content, req.params.id]);
  res.redirect(`/posts/${req.params.id}`);
});

app.post('/posts/:id/delete', ensureAuth, async (req, res) => {
  const post = await get('SELECT * FROM posts WHERE id = ?', [req.params.id]);
  if (!post) return res.status(404).send('帖子不存在');
  if (post.user_id !== req.session.userId) return res.status(403).send('无权限');
  await run('DELETE FROM posts WHERE id = ?', [req.params.id]);
  res.redirect('/');
});

// Comments
app.post('/posts/:id/comments', ensureAuth, async (req, res) => {
  const { content } = req.body;
  if (!content || !content.trim()) return res.redirect(`/posts/${req.params.id}`);
  await run('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)', [req.params.id, req.session.userId, content.trim()]);
  res.redirect(`/posts/${req.params.id}`);
});

app.post('/comments/:id/delete', ensureAuth, async (req, res) => {
  const comment = await get('SELECT * FROM comments WHERE id = ?', [req.params.id]);
  if (!comment) return res.status(404).send('评论不存在');
  if (comment.user_id !== req.session.userId) return res.status(403).send('无权限');
  await run('DELETE FROM comments WHERE id = ?', [req.params.id]);
  res.redirect(`/posts/${comment.post_id}`);
});

// Profile
app.get('/u/:username', async (req, res) => {
  const user = await get('SELECT id, username, display_name, bio, avatar_url, created_at FROM users WHERE username = ?', [req.params.username]);
  if (!user) return res.status(404).send('用户不存在');
  const posts = await all('SELECT * FROM posts WHERE user_id = ? ORDER BY created_at DESC', [user.id]);
  const comments = await all(
    `SELECT c.*, p.title as post_title FROM comments c JOIN posts p ON p.id = c.post_id WHERE c.user_id = ? ORDER BY c.created_at DESC LIMIT 20`,
    [user.id]
  );
  const isSelf = req.session.userId === user.id;
  res.render('profile', { user, posts, comments, isSelf });
});

app.get('/settings', ensureAuth, async (req, res) => {
  const user = await get('SELECT id, username, display_name, bio, avatar_url FROM users WHERE id = ?', [req.session.userId]);
  res.render('settings', { error: null, values: user });
});

app.post('/settings', ensureAuth, async (req, res) => {
  const { display_name, bio, avatar_url, password, password_confirm } = req.body;
  if (password || password_confirm) {
    if (password !== password_confirm) {
      const values = await get('SELECT id, username, display_name, bio, avatar_url FROM users WHERE id = ?', [req.session.userId]);
      return res.render('settings', { error: '两次输入的密码不一致', values });
    }
    const hash = await bcrypt.hash(password, 10);
    await run('UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.session.userId]);
  }
  await run('UPDATE users SET display_name = ?, bio = ?, avatar_url = ? WHERE id = ?', [display_name || '', bio || '', avatar_url || '', req.session.userId]);
  res.redirect(`/u/${(await get('SELECT username FROM users WHERE id = ?', [req.session.userId])).username}`);
});

// Init and start
init()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`九州论坛 已启动: http://localhost:${PORT}`);
    });
  })
  .catch((e) => {
    console.error('数据库初始化失败', e);
    process.exit(1);
  });
