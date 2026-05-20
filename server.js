const express = require('express');
const path = require('path');
const cors = require('cors');
const db = require('./db');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const normalizeUser = async (user) => {
  if (!user) return null;
  const followerCount = await db.get('SELECT COUNT(*) AS count FROM followers WHERE followed_id = ?', [user.id]);
  const followingCount = await db.get('SELECT COUNT(*) AS count FROM followers WHERE follower_id = ?', [user.id]);
  return {
    ...user,
    followerCount: followerCount.count,
    followingCount: followingCount.count,
  };
};

app.post('/api/register', async (req, res) => {
  const { username, name, bio, password } = req.body;
  if (!username || !name || !password) {
    return res.status(400).json({ error: 'Username, name, and password are required.' });
  }

  const existing = await db.get('SELECT * FROM users WHERE username = ?', [username]);
  if (existing) {
    return res.status(409).json({ error: 'Username already exists.' });
  }

  const result = await db.run(
    'INSERT INTO users (username, name, bio, password) VALUES (?, ?, ?, ?)',
    [username, name, bio || '', password]
  );
  const user = await db.get('SELECT id, username, name, bio FROM users WHERE id = ?', [result.lastID]);
  res.json({ user });
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const user = await db.get('SELECT id, username, name, bio FROM users WHERE username = ? AND password = ?', [username, password]);
  if (!user) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }
  res.json({ user });
});

app.get('/api/users', async (req, res) => {
  const users = await db.all('SELECT id, username, name, bio FROM users ORDER BY id DESC');
  const enriched = await Promise.all(users.map(async (user) => normalizeUser(user)));
  res.json({ users: enriched });
});

app.get('/api/users/:id', async (req, res) => {
  const id = Number(req.params.id);
  const user = await db.get('SELECT id, username, name, bio FROM users WHERE id = ?', [id]);
  if (!user) return res.status(404).json({ error: 'User not found.' });

  const profile = await normalizeUser(user);
  const posts = await db.all(
    `SELECT p.id, p.content, p.created_at, u.id AS authorId, u.username, u.name,
       (SELECT COUNT(*) FROM likes WHERE post_id = p.id) AS likeCount,
       (SELECT COUNT(*) FROM comments WHERE post_id = p.id) AS commentCount
     FROM posts p
     JOIN users u ON u.id = p.user_id
     WHERE p.user_id = ?
     ORDER BY p.created_at DESC`,
    [id]
  );
  res.json({ profile, posts });
});

app.post('/api/users/:id/follow', async (req, res) => {
  const followedId = Number(req.params.id);
  const { followerId } = req.body;
  if (!followerId || followerId === followedId) {
    return res.status(400).json({ error: 'Invalid follower relationship.' });
  }
  await db.run('INSERT OR IGNORE INTO followers (follower_id, followed_id) VALUES (?, ?)', [followerId, followedId]);
  const followerCount = await db.get('SELECT COUNT(*) AS count FROM followers WHERE followed_id = ?', [followedId]);
  res.json({ followCount: followerCount.count, followedId });
});

app.get('/api/users/:id/followers', async (req, res) => {
  const id = Number(req.params.id);
  const followers = await db.all(
    `SELECT u.id, u.username, u.name FROM followers f JOIN users u ON u.id = f.follower_id WHERE f.followed_id = ?`,
    [id]
  );
  res.json({ followers });
});

app.get('/api/users/:id/following', async (req, res) => {
  const id = Number(req.params.id);
  const following = await db.all(
    `SELECT u.id, u.username, u.name FROM followers f JOIN users u ON u.id = f.followed_id WHERE f.follower_id = ?`,
    [id]
  );
  res.json({ following });
});

app.get('/api/posts', async (req, res) => {
  const posts = await db.all(
    `SELECT p.id, p.content, p.created_at, u.id AS authorId, u.username, u.name,
       (SELECT COUNT(*) FROM likes WHERE post_id = p.id) AS likeCount,
       (SELECT COUNT(*) FROM comments WHERE post_id = p.id) AS commentCount
     FROM posts p
     JOIN users u ON u.id = p.user_id
     ORDER BY p.created_at DESC`
  );
  res.json({ posts });
});

app.post('/api/posts', async (req, res) => {
  const { userId, content } = req.body;
  if (!userId || !content) {
    return res.status(400).json({ error: 'userId and content are required.' });
  }
  const result = await db.run('INSERT INTO posts (user_id, content) VALUES (?, ?)', [userId, content]);
  const post = await db.get('SELECT * FROM posts WHERE id = ?', [result.lastID]);
  res.json({ post });
});

app.get('/api/posts/:id/comments', async (req, res) => {
  const postId = Number(req.params.id);
  const comments = await db.all(
    `SELECT c.id, c.content, c.created_at, u.id AS authorId, u.username, u.name
     FROM comments c
     JOIN users u ON u.id = c.user_id
     WHERE c.post_id = ?
     ORDER BY c.created_at ASC`,
    [postId]
  );
  res.json({ comments });
});

app.post('/api/posts/:id/comments', async (req, res) => {
  const postId = Number(req.params.id);
  const { userId, content } = req.body;
  if (!userId || !content) {
    return res.status(400).json({ error: 'userId and content are required.' });
  }
  await db.run('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)', [postId, userId, content]);
  const comments = await db.all(
    `SELECT c.id, c.content, c.created_at, u.id AS authorId, u.username, u.name
     FROM comments c
     JOIN users u ON u.id = c.user_id
     WHERE c.post_id = ?
     ORDER BY c.created_at ASC`,
    [postId]
  );
  res.json({ comments });
});

app.post('/api/posts/:id/like', async (req, res) => {
  const postId = Number(req.params.id);
  const { userId } = req.body;
  if (!userId) {
    return res.status(400).json({ error: 'userId is required.' });
  }
  await db.run('INSERT OR IGNORE INTO likes (user_id, post_id) VALUES (?, ?)', [userId, postId]);
  const likeCount = await db.get('SELECT COUNT(*) AS count FROM likes WHERE post_id = ?', [postId]);
  res.json({ likeCount: likeCount.count, postId });
});

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
