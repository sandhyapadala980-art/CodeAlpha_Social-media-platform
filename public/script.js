const api = async (path, options = {}) => {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  return res.json();
};

const showMessage = (text) => {
  const box = document.getElementById('message-box');
  box.textContent = text;
  box.classList.remove('hidden');
  setTimeout(() => box.classList.add('hidden'), 2500);
};

const getCurrentUser = () => {
  try {
    return JSON.parse(localStorage.getItem('miniSocialUser') || 'null');
  } catch {
    localStorage.removeItem('miniSocialUser');
    return null;
  }
};

const isValidUser = (user) => {
  return user && user.id && user.username && user.name;
};

const setCurrentUser = (user) => {
  localStorage.setItem('miniSocialUser', JSON.stringify(user));
};

const clearCurrentUser = () => {
  localStorage.removeItem('miniSocialUser');
};

const renderUsers = (users) => {
  const list = document.getElementById('user-list');
  list.innerHTML = users
    .map(
      (user) => `
      <li>
        <strong>${user.name}</strong> (@${user.username})<br />
        <a href="profile.html?id=${user.id}">View profile</a>
      </li>`
    )
    .join('');
};

const renderFeed = (posts) => {
  const container = document.getElementById('post-list');
  if (!container) return;
  container.innerHTML = posts
    .map(
      (post) => `
      <div class="post-card">
        <h3>${post.name} (@${post.username})</h3>
        <p>${post.content}</p>
        <div class="post-meta">
          <span>${new Date(post.created_at).toLocaleString()}</span>
          <span>${post.likeCount} likes</span>
          <span>${post.commentCount} comments</span>
        </div>
        <div class="post-actions">
          <button onclick="likePost(${post.id})">Like</button>
          <button onclick="showCommentForm(${post.id})">Comment</button>
          <a class="secondary" href="profile.html?id=${post.authorId}">Profile</a>
        </div>
        <div id="comments-${post.id}" class="comment-section"></div>
      </div>`
    )
    .join('');
};

const loadUsers = async () => {
  const data = await api('/users');
  renderUsers(data.users || []);
};

const loadFeed = async () => {
  const data = await api('/posts');
  renderFeed(data.posts || []);
};

const login = async () => {
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value.trim();
  const data = await api('/login', { method: 'POST', body: { username, password } });
  if (data.error) return showMessage(data.error);
  setCurrentUser(data.user);
  initIndex();
  showMessage('Logged in successfully');
};

const register = async () => {
  const username = document.getElementById('register-username').value.trim();
  const name = document.getElementById('register-name').value.trim();
  const bio = document.getElementById('register-bio').value.trim();
  const password = document.getElementById('register-password').value.trim();
  const data = await api('/register', { method: 'POST', body: { username, name, bio, password } });
  if (data.error) return showMessage(data.error);
  setCurrentUser(data.user);
  initIndex();
  showMessage('Registered successfully');
};

const logout = () => {
  clearCurrentUser();
  initIndex();
};

window.likePost = async (postId) => {
  const user = getCurrentUser();
  if (!user) return showMessage('Login first to like posts');
  await api(`/posts/${postId}/like`, { method: 'POST', body: { userId: user.id } });
  await loadFeed();
};

window.showCommentForm = (postId) => {
  const container = document.getElementById(`comments-${postId}`);
  if (!container) return;
  if (container.innerHTML.trim()) {
    container.innerHTML = '';
    return;
  }
  container.innerHTML = `
    <textarea id="comment-input-${postId}" rows="3" placeholder="Write a comment..."></textarea>
    <button onclick="submitComment(${postId})">Submit comment</button>
  `;
};

window.submitComment = async (postId) => {
  const user = getCurrentUser();
  if (!user) return showMessage('Login required to comment.');
  const textarea = document.getElementById(`comment-input-${postId}`);
  const content = textarea.value.trim();
  if (!content) return showMessage('Comment cannot be empty.');
  await api(`/posts/${postId}/comments`, { method: 'POST', body: { userId: user.id, content } });
  showMessage('Comment posted');
  await loadFeed();
};

const submitPost = async () => {
  const user = getCurrentUser();
  if (!user) return showMessage('Login to create a post.');
  const content = document.getElementById('new-post-content').value.trim();
  if (!content) return showMessage('Post content cannot be empty.');
  await api('/posts', { method: 'POST', body: { userId: user.id, content } });
  document.getElementById('new-post-content').value = '';
  await loadFeed();
  showMessage('Post published');
};

const setPageStatus = (text) => {
  const status = document.getElementById('page-status');
  if (status) status.textContent = `Current page: ${text}`;
};

const initIndex = async () => {
  let user = getCurrentUser();
  const authSection = document.getElementById('auth-section');
  const appSection = document.getElementById('app-section');
  const currentUserLabel = document.getElementById('current-user');
  const logoutHeaderBtn = document.getElementById('logout-header-btn');

  if (!isValidUser(user)) {
    clearCurrentUser();
    user = null;
  }

  if (user) {
    authSection.classList.add('hidden');
    appSection.classList.remove('hidden');
    currentUserLabel.textContent = `${user.name} (@${user.username})`;
    if (logoutHeaderBtn) {
      logoutHeaderBtn.classList.remove('hidden');
    }
    setPageStatus('Dashboard');
    await loadFeed();
    await loadUsers();
  } else {
    authSection.classList.remove('hidden');
    appSection.classList.add('hidden');
    currentUserLabel.textContent = '';
    if (logoutHeaderBtn) {
      logoutHeaderBtn.classList.add('hidden');
    }
    setPageStatus('Login / Register');
  }
};

const initProfile = async () => {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  const user = getCurrentUser();
  if (!id) {
    showMessage('User ID missing from profile URL.');
    return;
  }
  const data = await api(`/users/${id}`);
  if (data.error) return showMessage(data.error);
  document.getElementById('profile-name').textContent = data.profile.name;
  document.getElementById('profile-bio').textContent = data.profile.bio || 'No bio yet.';
  document.getElementById('profile-username').textContent = data.profile.username;
  document.getElementById('follower-count').textContent = data.profile.followerCount;
  document.getElementById('following-count').textContent = data.profile.followingCount;
  document.getElementById('follow-btn').onclick = async () => {
    if (!user) return showMessage('Login to follow this user.');
    if (user.id === Number(id)) return showMessage('You cannot follow yourself.');
    await api(`/users/${id}/follow`, { method: 'POST', body: { followerId: user.id } });
    showMessage('Now following this user');
    initProfile();
  };
  const postsContainer = document.getElementById('profile-posts');
  postsContainer.innerHTML = data.posts
    .map(
      (post) => `
      <div class="post-card">
        <p>${post.content}</p>
        <div class="post-meta">
          <span>${new Date(post.created_at).toLocaleString()}</span>
          <span>${post.likeCount} likes</span>
          <span>${post.commentCount} comments</span>
        </div>
      </div>`
    )
    .join('');
};

const attachIndexHandlers = () => {
  const loginBtn = document.getElementById('login-btn');
  const registerBtn = document.getElementById('register-btn');
  const logoutBtns = document.querySelectorAll('#logout-btn');
  const logoutHeaderBtn = document.getElementById('logout-header-btn');
  const postBtn = document.getElementById('post-btn');
  const refreshBtn = document.getElementById('refresh-btn');

  if (loginBtn) loginBtn.addEventListener('click', login);
  if (registerBtn) registerBtn.addEventListener('click', register);
  logoutBtns.forEach((button) => button.addEventListener('click', logout));
  if (logoutHeaderBtn) logoutHeaderBtn.addEventListener('click', logout);
  if (postBtn) postBtn.addEventListener('click', submitPost);
  if (refreshBtn) refreshBtn.addEventListener('click', loadFeed);
};

window.addEventListener('DOMContentLoaded', () => {
  const page = document.body.dataset.page;
  if (page === 'index') {
    attachIndexHandlers();
    initIndex();
  }
  if (page === 'profile') {
    initProfile();
  }
});
