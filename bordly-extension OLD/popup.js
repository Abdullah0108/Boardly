// ─────────────────────────────────────────────────────────────────
// Orbit Board — popup.js
// ─────────────────────────────────────────────────────────────────

let state = {
  session:          null,
  memberships:      [],
  activeWsId:       null,
  teams:            [],
  allMembers:       [],
  tab:              'my-task',
  priority:         'none',
  screenshot:       null,
  croppedShot:      null,
  cropMode:         false,
  cropStart:        null,
  cropEnd:          null,
  isDrawing:        false,
  journalAttachments: [], // { url, name, type }
};

const $    = (id) => document.getElementById(id);
const show = (id) => { const el = $(id); if (el) el.classList.remove('hidden'); };
const hide = (id) => { const el = $(id); if (el) el.classList.add('hidden'); };

/* ─────────────────────────────────────────────────────────────────
   API helpers
───────────────────────────────────────────────────────────────── */
const api = {
  headers(token) {
    return {
      'apikey':        ORBIT_CONFIG.supabaseKey,
      'Authorization': `Bearer ${token || ORBIT_CONFIG.supabaseKey}`,
      'Content-Type':  'application/json',
    };
  },
  async get(path, token) {
    const res = await fetch(`${ORBIT_CONFIG.supabaseUrl}/rest/v1/${path}`, { headers: this.headers(token) });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },
  async post(path, body, token) {
    const res = await fetch(`${ORBIT_CONFIG.supabaseUrl}/rest/v1/${path}`, {
      method:  'POST',
      headers: { ...this.headers(token), 'Prefer': 'return=representation' },
      body:    JSON.stringify(body),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },
  async signIn(email, password) {
    const res = await fetch(`${ORBIT_CONFIG.supabaseUrl}/auth/v1/token?grant_type=password`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': ORBIT_CONFIG.supabaseKey },
      body:    JSON.stringify({ email, password }),
    });
    return res.json();
  },
  async uploadFile(dataUrlOrBlob, userId, token, bucket = 'screenshots', ext = 'png', mime = 'image/png') {
    try {
      let blob;
      if (typeof dataUrlOrBlob === 'string') {
        const base64 = dataUrlOrBlob.split(',')[1];
        const binary = atob(base64);
        const bytes  = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        blob = new Blob([bytes], { type: mime });
      } else {
        blob = dataUrlOrBlob;
      }
      const filename = `${userId}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
      const res = await fetch(`${ORBIT_CONFIG.supabaseUrl}/storage/v1/object/${bucket}/${filename}`, {
        method:  'POST',
        headers: {
          'apikey':        ORBIT_CONFIG.supabaseKey,
          'Authorization': `Bearer ${token}`,
          'Content-Type':  mime,
        },
        body: blob,
      });
      if (!res.ok) return null;
      return `${ORBIT_CONFIG.supabaseUrl}/storage/v1/object/public/${bucket}/${filename}`;
    } catch { return null; }
  },
};

/* ─────────────────────────────────────────────────────────────────
   Custom Select helpers
   Each select has: cs-btn (trigger), cs-dropdown (list), hidden input, label span
───────────────────────────────────────────────────────────────── */

// Maps btnId → onChange callback so we can update without re-registering handlers
const csCallbacks = {};

// Call once per select in setupEvents to wire up the toggle button
function initCustomSelect(btnId, dropdownId) {
  $(btnId).addEventListener('click', (e) => {
    e.stopPropagation();
    const dropdown = $(dropdownId);
    const isOpen   = !dropdown.classList.contains('hidden');
    closeAllDropdowns();
    if (!isOpen) {
      dropdown.classList.remove('hidden');
      $(btnId).classList.add('open');
    }
  });
}

// Populate a dynamic dropdown (workspace/team/assignee)
function buildDynamicDropdown(btnId, dropdownId, hiddenId, labelId, items, defaultLabel, onChange) {
  const dropdown = $(dropdownId);
  const hidden   = $(hiddenId);
  const labelEl  = $(labelId);

  // Store callback so static-item selects (status) can also use this
  csCallbacks[btnId] = onChange;

  // Reset state
  dropdown.innerHTML  = '';
  hidden.value        = '';
  labelEl.textContent = defaultLabel;
  labelEl.style.color = '';
  dropdown.classList.add('hidden');
  $(btnId).classList.remove('open');

  items.forEach(({ value, label }) => {
    const item = document.createElement('div');
    item.className       = 'cs-item';
    item.dataset.value   = value;
    item.textContent     = label;
    item.addEventListener('click', () => {
      hidden.value        = value;
      labelEl.textContent = label;
      labelEl.style.color = 'var(--text)';
      dropdown.classList.add('hidden');
      $(btnId).classList.remove('open');
      dropdown.querySelectorAll('.cs-item').forEach((i) => i.classList.toggle('selected', i === item));
      if (onChange) onChange(value);
    });
    dropdown.appendChild(item);
  });
}

// For static dropdowns (status) — items already in HTML, just wire up click
function initStaticCustomSelect(btnId, dropdownId, hiddenId, labelId) {
  const dropdown = $(dropdownId);
  const hidden   = $(hiddenId);
  const labelEl  = $(labelId);

  initCustomSelect(btnId, dropdownId);

  dropdown.querySelectorAll('.cs-item').forEach((item) => {
    item.addEventListener('click', () => {
      hidden.value        = item.dataset.value;
      labelEl.textContent = item.textContent;
      dropdown.classList.add('hidden');
      $(btnId).classList.remove('open');
      dropdown.querySelectorAll('.cs-item').forEach((i) => i.classList.toggle('selected', i === item));
    });
  });

  // Pre-select first item
  const first = dropdown.querySelector('.cs-item');
  if (first) {
    first.classList.add('selected');
    hidden.value        = first.dataset.value;
    labelEl.textContent = first.textContent;
  }
}

function closeAllDropdowns() {
  document.querySelectorAll('.cs-dropdown').forEach((d) => d.classList.add('hidden'));
  document.querySelectorAll('.cs-btn').forEach((b) => b.classList.remove('open'));
}

/* ─────────────────────────────────────────────────────────────────
   Auto-detect session from the web app tab (localStorage)
───────────────────────────────────────────────────────────────── */
async function tryGetSessionFromWebApp() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs[0]?.id) return null;
    const results = await chrome.scripting.executeScript({
      target: { tabId: tabs[0].id },
      func: () => {
        const key = Object.keys(localStorage).find((k) => k.includes('-auth-token'));
        if (!key) return null;
        try {
          const parsed = JSON.parse(localStorage.getItem(key));
          if (parsed?.access_token && parsed?.user) {
            return { access_token: parsed.access_token, user: parsed.user };
          }
        } catch {}
        return null;
      },
    });
    return results?.[0]?.result ?? null;
  } catch {
    return null;
  }
}

/* ─────────────────────────────────────────────────────────────────
   Init
───────────────────────────────────────────────────────────────── */
async function init() {
  // 1. Check extension's own stored session
  const stored = await chrome.storage.local.get('orbit_session');
  if (stored.orbit_session) {
    state.session = stored.orbit_session;
    try {
      await loadUserData();
      showMain();
      setupEvents();
      return;
    } catch {
      await chrome.storage.local.remove('orbit_session');
      state.session = null;
    }
  }

  // 2. Try to auto-detect session from the currently open web app tab
  const webSession = await tryGetSessionFromWebApp();
  if (webSession) {
    state.session = webSession;
    await chrome.storage.local.set({ orbit_session: webSession });
    try {
      await loadUserData();
      showMain();
      setupEvents();
      return;
    } catch {
      await chrome.storage.local.remove('orbit_session');
      state.session = null;
    }
  }

  // 3. Fall back to login screen
  showLogin();
  setupEvents();
}

function setupEvents() {
  $('sign-in-btn').addEventListener('click', handleSignIn);
  $('password').addEventListener('keydown', (e) => { if (e.key === 'Enter') handleSignIn(); });
  $('sign-out-btn').addEventListener('click', handleSignOut);

  document.querySelectorAll('.tab').forEach((btn) =>
    btn.addEventListener('click', () => switchTab(btn.dataset.tab))
  );

  $('capture-btn').addEventListener('click', captureScreen);
  $('crop-btn').addEventListener('click', startCrop);
  $('apply-crop-btn').addEventListener('click', applyCrop);
  $('cancel-crop-btn').addEventListener('click', cancelCrop);
  $('clear-shot-btn').addEventListener('click', clearScreenshot);

  const canvas = $('crop-canvas');
  canvas.addEventListener('mousedown', onCropMouseDown);
  canvas.addEventListener('mousemove', onCropMouseMove);
  canvas.addEventListener('mouseup',   onCropMouseUp);

  // Priority buttons
  document.querySelectorAll('.pri-btn').forEach((btn) =>
    btn.addEventListener('click', () => {
      document.querySelectorAll('.pri-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.priority = btn.dataset.priority;
    })
  );

  // Wire up all custom select toggle buttons
  initCustomSelect('ws-cs-btn',       'ws-cs-dropdown');
  initCustomSelect('team-cs-btn',     'team-cs-dropdown');
  initCustomSelect('assignee-cs-btn', 'assignee-cs-dropdown');
  initStaticCustomSelect('status-cs-btn', 'status-cs-dropdown', 'status-select', 'status-cs-label');

  // Journal file attach
  $('journal-attach-btn').addEventListener('click', () => $('journal-file-input').click());
  $('journal-file-input').addEventListener('change', handleJournalFileInput);

  $('submit-btn').addEventListener('click', handleSubmit);

  // Close dropdowns on outside click
  document.addEventListener('click', () => closeAllDropdowns());
}

/* ─────────────────────────────────────────────────────────────────
   Auth
───────────────────────────────────────────────────────────────── */
async function handleSignIn() {
  const email    = $('email').value.trim();
  const password = $('password').value;
  if (!email || !password) { $('login-error').textContent = 'Email and password are required'; return; }

  const btn = $('sign-in-btn');
  btn.textContent = 'Signing in…'; btn.disabled = true;

  const data = await api.signIn(email, password);
  btn.textContent = 'Sign In'; btn.disabled = false;

  if (!data.access_token) {
    $('login-error').textContent = data.error_description || data.message || 'Sign in failed';
    return;
  }

  state.session = { access_token: data.access_token, user: data.user };
  await chrome.storage.local.set({ orbit_session: state.session });
  await loadUserData();
  showMain();
}

async function handleSignOut() {
  await chrome.storage.local.remove('orbit_session');
  state.session = null; state.memberships = [];
  showLogin();
}

/* ─────────────────────────────────────────────────────────────────
   Data loading
───────────────────────────────────────────────────────────────── */
async function loadUserData() {
  const { access_token, user } = state.session;
  const mems = await api.get(`members?user_id=eq.${user.id}&select=*,workspace:workspaces(*)`, access_token);
  state.memberships = Array.isArray(mems) ? mems : [];
  if (state.memberships.length > 0) state.activeWsId = state.memberships[0].workspace?.id ?? null;
  buildWorkspaceDropdown();
  if (state.activeWsId) await loadWorkspaceData(state.activeWsId);
}

function buildWorkspaceDropdown() {
  const items = state.memberships.map((ms) => ({ value: ms.workspace.id, label: ms.workspace.name }));
  buildDynamicDropdown('ws-cs-btn', 'ws-cs-dropdown', 'ws-select', 'ws-cs-label', items, 'Select workspace…', (val) => {
    state.activeWsId = val;
    hide('ws-error');
    loadWorkspaceData(val);
  });
  // Auto-select first item
  if (items.length > 0) {
    const firstItem = $('ws-cs-dropdown').querySelector('.cs-item');
    if (firstItem) firstItem.click();
  }
}

async function loadWorkspaceData(wsId) {
  const { access_token } = state.session;
  const [teams, members] = await Promise.all([
    api.get(`teams?workspace_id=eq.${wsId}&order=name.asc`, access_token),
    api.get(`members?workspace_id=eq.${wsId}`, access_token),
  ]);
  state.teams      = Array.isArray(teams)   ? teams   : [];
  state.allMembers = Array.isArray(members) ? members : [];
  buildTeamDropdown();
}

function buildTeamDropdown() {
  const items = state.teams.map((t) => ({ value: t.id, label: t.name }));
  buildDynamicDropdown('team-cs-btn', 'team-cs-dropdown', 'team-select', 'team-cs-label', items, 'Select team…', (val) => {
    hide('team-error');
    loadTeamMembers(val);
  });
  // Reset assignee
  buildDynamicDropdown('assignee-cs-btn', 'assignee-cs-dropdown', 'assignee-select', 'assignee-cs-label', [], 'Select assignee…', () => hide('assignee-error'));
}

async function loadTeamMembers(teamId) {
  const { access_token } = state.session;
  const links   = await api.get(`team_members?team_id=eq.${teamId}`, access_token);
  const userIds = (Array.isArray(links) ? links : []).map((l) => l.user_id);
  const members = state.allMembers.filter((m) => userIds.includes(m.user_id));
  const items   = members.map((m) => ({ value: m.user_id, label: m.full_name || m.user_id }));
  buildDynamicDropdown('assignee-cs-btn', 'assignee-cs-dropdown', 'assignee-select', 'assignee-cs-label', items, 'Select assignee…', () => hide('assignee-error'));
}

/* ─────────────────────────────────────────────────────────────────
   Tabs
───────────────────────────────────────────────────────────────── */
function switchTab(tab) {
  state.tab = tab;
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));

  hide('assign-extras');
  hide('journal-attach-section');

  if (tab === 'my-task') {
    show('screenshot-section');
    show('priority-section');
    hide('journal-attach-section');
    $('desc-label').textContent = 'Description';
    $('desc-input').placeholder = 'Describe the task or issue…';
    $('submit-btn').textContent = 'Create Task';
  } else if (tab === 'assign') {
    show('screenshot-section');
    show('assign-extras');
    show('priority-section');
    hide('journal-attach-section');
    $('desc-label').textContent = 'Description';
    $('desc-input').placeholder = 'Describe the issue…';
    $('submit-btn').textContent = 'Create Ticket';
  } else if (tab === 'journal') {
    show('screenshot-section');
    hide('priority-section');
    show('journal-attach-section');
    $('desc-label').textContent = 'Content';
    $('desc-input').placeholder = 'Write your journal entry…';
    $('submit-btn').textContent = 'Save to Journal';
  }
}

/* ─────────────────────────────────────────────────────────────────
   Journal attachments
───────────────────────────────────────────────────────────────── */
async function handleJournalFileInput(e) {
  const files = Array.from(e.target.files);
  if (!files.length) return;

  show('journal-upload-status');
  const { access_token, user } = state.session;

  for (const file of files) {
    if (file.size > 10 * 1024 * 1024) continue;
    const ext = file.name.split('.').pop();
    const url = await api.uploadFile(file, user.id, access_token, 'attachments', ext, file.type);
    if (url) {
      state.journalAttachments.push({ url, name: file.name, type: file.type });
    }
  }

  hide('journal-upload-status');
  renderJournalAttachments();
  e.target.value = '';
}

function renderJournalAttachments() {
  const strip = $('journal-att-preview');
  strip.innerHTML = '';

  if (state.journalAttachments.length === 0) {
    hide('journal-att-preview');
    return;
  }

  show('journal-att-preview');
  state.journalAttachments.forEach((att, idx) => {
    const wrap = document.createElement('div');
    wrap.className = 'att-preview-item';

    if (att.type && att.type.startsWith('image/')) {
      const img = document.createElement('img');
      img.src = att.url; img.className = 'att-preview-img'; img.alt = att.name;
      wrap.appendChild(img);
    } else {
      const chip = document.createElement('div');
      chip.className = 'att-preview-file';
      chip.textContent = att.name;
      wrap.appendChild(chip);
    }

    const rm = document.createElement('button');
    rm.className = 'att-preview-remove';
    rm.textContent = '×';
    rm.onclick = () => {
      state.journalAttachments.splice(idx, 1);
      renderJournalAttachments();
    };
    wrap.appendChild(rm);
    strip.appendChild(wrap);
  });
}

/* ─────────────────────────────────────────────────────────────────
   Screenshot
───────────────────────────────────────────────────────────────── */
async function captureScreen() {
  const btn = $('capture-btn');
  btn.textContent = 'Capturing…'; btn.disabled = true;
  const response = await chrome.runtime.sendMessage({ type: 'CAPTURE_TAB' });
  btn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg> Capture Screen';
  btn.disabled = false;
  if (!response?.dataUrl) { $('form-error').textContent = response?.error || 'Capture failed'; return; }
  state.screenshot  = response.dataUrl;
  state.croppedShot = null;
  displayScreenshot(state.screenshot);
}

function displayScreenshot(dataUrl) {
  const img = $('screenshot-img');
  img.src = dataUrl;
  img.onload = () => { const c = $('crop-canvas'); c.width = img.offsetWidth; c.height = img.offsetHeight; };
  hide('shot-placeholder'); show('screenshot-wrap');
  hide('crop-canvas'); show('crop-btn'); show('clear-shot-btn');
}

function clearScreenshot() {
  state.screenshot = null; state.croppedShot = null;
  $('screenshot-img').src = '';
  show('shot-placeholder'); hide('screenshot-wrap'); hide('crop-btn'); hide('clear-shot-btn');
  cancelCrop();
}

function startCrop() {
  state.cropMode = true; state.cropStart = null; state.cropEnd = null; state.isDrawing = false;
  const img = $('screenshot-img'); const canvas = $('crop-canvas');
  canvas.width = img.offsetWidth; canvas.height = img.offsetHeight;
  canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  show('crop-canvas'); hide('crop-btn'); hide('clear-shot-btn');
  show('apply-crop-btn'); show('cancel-crop-btn'); hide('capture-btn');
}

function onCropMouseDown(e) {
  if (!state.cropMode) return;
  state.isDrawing = true;
  const r = e.target.getBoundingClientRect();
  state.cropStart = { x: e.clientX - r.left, y: e.clientY - r.top };
  state.cropEnd   = { ...state.cropStart };
}
function onCropMouseMove(e) {
  if (!state.cropMode || !state.isDrawing) return;
  const r = e.target.getBoundingClientRect();
  state.cropEnd = { x: e.clientX - r.left, y: e.clientY - r.top };
  drawOverlay();
}
function onCropMouseUp(e) {
  if (!state.cropMode) return;
  state.isDrawing = false;
  const r = e.target.getBoundingClientRect();
  state.cropEnd = { x: e.clientX - r.left, y: e.clientY - r.top };
  drawOverlay();
}

function drawOverlay() {
  const canvas = $('crop-canvas'); const ctx = canvas.getContext('2d');
  const { cropStart: s, cropEnd: e } = state;
  if (!s || !e) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const x = Math.min(s.x, e.x), y = Math.min(s.y, e.y);
  const w = Math.abs(e.x - s.x),  h = Math.abs(e.y - s.y);
  ctx.clearRect(x, y, w, h);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
}

function applyCrop() {
  const { cropStart: s, cropEnd: e } = state;
  if (!s || !e) { cancelCrop(); return; }
  const img = $('screenshot-img');
  const scaleX = img.naturalWidth / img.offsetWidth;
  const scaleY = img.naturalHeight / img.offsetHeight;
  const x = Math.min(s.x, e.x) * scaleX, y = Math.min(s.y, e.y) * scaleY;
  const w = Math.abs(e.x - s.x) * scaleX, h = Math.abs(e.y - s.y) * scaleY;
  if (w < 10 || h < 10) { cancelCrop(); return; }
  const off = document.createElement('canvas');
  off.width = w; off.height = h;
  off.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h);
  state.croppedShot = off.toDataURL('image/png');
  cancelCrop();
  displayScreenshot(state.croppedShot);
}

function cancelCrop() {
  state.cropMode = false; state.isDrawing = false;
  hide('crop-canvas'); hide('apply-crop-btn'); hide('cancel-crop-btn'); show('capture-btn');
  if (state.screenshot || state.croppedShot) { show('crop-btn'); show('clear-shot-btn'); }
  $('crop-canvas').getContext('2d').clearRect(0, 0, $('crop-canvas').width, $('crop-canvas').height);
}

/* ─────────────────────────────────────────────────────────────────
   Submit
───────────────────────────────────────────────────────────────── */
async function handleSubmit() {
  $('form-error').textContent = '';
  hide('title-error'); hide('ws-error'); hide('team-error'); hide('assignee-error');

  let valid = true;
  const title = $('title-input').value.trim();
  if (!title) { show('title-error'); valid = false; }
  const wsId = $('ws-select').value;
  if (!wsId) { show('ws-error'); valid = false; }
  if (state.tab === 'assign') {
    if (!$('team-select').value)     { show('team-error');     valid = false; }
    if (!$('assignee-select').value) { show('assignee-error'); valid = false; }
  }
  if (!valid) return;

  const btn = $('submit-btn');
  btn.disabled = true; btn.textContent = 'Saving…';

  try {
    const { access_token, user } = state.session;
    const desc = $('desc-input').value.trim();

    // Upload screenshot (not for journal)
    const shot = state.croppedShot || state.screenshot;
    let screenshotUrl = null;
    if (shot && state.tab !== 'journal') {
      screenshotUrl = await api.uploadFile(shot, user.id, access_token, 'screenshots', 'png', 'image/png');
    }
    const shotMd = screenshotUrl ? `![screenshot](${screenshotUrl})` : '';

    if (state.tab === 'my-task') {
      const fullText = desc ? `${desc}${shotMd ? '\n\n' + shotMd : ''}` : shotMd;
      await api.post('todos', {
        user_id:      user.id,
        workspace_id: wsId,
        text:         title,
        description:  fullText,
        priority:     state.priority,
        is_done:      false,
        attachments:  [],
      }, access_token);

    } else if (state.tab === 'assign') {
      const fullDesc = desc + (shotMd ? (desc ? '\n\n' : '') + shotMd : '');
      const teamId     = $('team-select').value;
      const assigneeId = $('assignee-select').value;
      await api.post('tickets', {
        id: Date.now(), workspace_id: wsId, team_id: teamId,
        title, description: fullDesc, assignee: assigneeId,
        priority: state.priority, status: $('status-select').value || 'todo',
        created_by: user.id, due_date: null, comments: [], attachments: [],
      }, access_token);
      // Notification
      if (assigneeId !== user.id) {
        const me = state.allMembers.find((m) => m.user_id === user.id);
        api.post('notifications', {
          user_id: assigneeId, workspace_id: wsId, type: 'assignment',
          message: `${me?.full_name || 'Someone'} assigned you to "${title}"`,
          from_name: me?.full_name || null,
        }, access_token).catch(() => {});
      }

    } else if (state.tab === 'journal') {
      // Upload screenshot as an attachment (not embedded as markdown)
      const shot = state.croppedShot || state.screenshot;
      let screenshotAtt = null;
      if (shot) {
        const url = await api.uploadFile(shot, user.id, access_token, 'attachments', 'png', 'image/png');
        if (url) screenshotAtt = { url, name: 'screenshot.png', type: 'image/png' };
      }

      // All manually attached files + screenshot go into attachments array
      const allAtts = [
        ...(screenshotAtt ? [screenshotAtt] : []),
        ...state.journalAttachments,
      ];

      await api.post('journal_entries', {
        user_id:      user.id,
        workspace_id: wsId,
        title,
        content:      desc,        // clean text only, no markdown images
        attachments:  allAtts,
      }, access_token);
    }

    // Reset
    $('title-input').value = '';
    $('desc-input').value  = '';
    clearScreenshot();
    state.priority = 'none';
    state.journalAttachments = [];
    renderJournalAttachments();
    document.querySelectorAll('.pri-btn').forEach((b) =>
      b.classList.toggle('active', b.dataset.priority === 'none')
    );
    show('success-msg');
    setTimeout(() => hide('success-msg'), 3000);

  } catch (err) {
    $('form-error').textContent = `Error: ${err.message || 'Something went wrong'}`;
  }

  btn.disabled = false;
  btn.textContent = state.tab === 'assign' ? 'Create Ticket'
                  : state.tab === 'journal' ? 'Save to Journal'
                  : 'Create Task';
}

/* ─────────────────────────────────────────────────────────────────
   Screen switches
───────────────────────────────────────────────────────────────── */
function showLogin() {
  hide('loading-screen'); show('login-screen'); hide('main-screen');
}
function showMain() {
  hide('loading-screen'); hide('login-screen'); show('main-screen');
  $('user-email').textContent = state.session.user.email;
}

document.addEventListener('DOMContentLoaded', init);
