// ─── State ────────────────────────────────────────────────────────────────────
let session     = null;   // { access_token, user: { id, email } }
let memberships = [];     // [{ workspace_id, workspace: { id, name } }]
let teams       = [];
let allMembers  = [];
let activeWsId  = null;   // currently selected workspace per tab

let screenshot  = null;   // raw captured dataUrl
let croppedShot = null;   // after crop
let cropMode    = false;
let cropStart   = null;
let cropEnd     = null;
let isDragging  = false;

let taskMode     = 'todo';  // 'todo' | 'ticket'
let taskPriority = 'none';
let taskShotAtts = [];      // [{ dataUrl, name }] — multi-screenshot array
let journalAtts  = [];      // [{ url, name, type }] — uploaded URLs
let journalShotAtt = null;

let focusDuration = 25;
let focusState    = null;
let focusTimerInt = null;
let blockedSites  = null;

const SB_URL = ORBIT_CONFIG.supabaseUrl;
const SB_KEY = ORBIT_CONFIG.supabaseKey;

// ─── Helpers ──────────────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const show = id => $(`${id}`)?.classList.remove('hidden');
const hide = id => $(`${id}`)?.classList.add('hidden');

function showScreen(name) {
  ['loading-screen','login-screen','main-screen'].forEach(s =>
    $(s).classList.toggle('hidden', s !== name)
  );
}

// ─── API ──────────────────────────────────────────────────────────────────────
const api = {
  headers(tok) {
    return {
      'apikey':        SB_KEY,
      'Authorization': `Bearer ${tok || SB_KEY}`,
      'Content-Type':  'application/json',
    };
  },
  async get(path) {
    const r = await fetch(`${SB_URL}/rest/v1/${path}`, { headers: this.headers(session?.access_token) });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  async post(path, body) {
    const r = await fetch(`${SB_URL}/rest/v1/${path}`, {
      method: 'POST',
      headers: { ...this.headers(session?.access_token), 'Prefer': 'return=representation' },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  async signIn(email, password) {
    const r = await fetch(`${SB_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': SB_KEY },
      body: JSON.stringify({ email, password }),
    });
    return r.json();
  },
  async upload(bucket, dataUrlOrBlob, userId, ext = 'png', mime = 'image/png') {
    let blob;
    if (typeof dataUrlOrBlob === 'string') {
      const b64 = dataUrlOrBlob.split(',')[1];
      const bin = atob(b64);
      const buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      blob = new Blob([buf], { type: mime });
    } else {
      blob = dataUrlOrBlob;
      mime = blob.type || mime;
    }
    const path = `${userId}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
    const r = await fetch(`${SB_URL}/storage/v1/object/${bucket}/${path}`, {
      method: 'POST',
      headers: { 'apikey': SB_KEY, 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': mime },
      body: blob,
    });
    if (!r.ok) throw new Error('Upload failed');
    return `${SB_URL}/storage/v1/object/public/${bucket}/${path}`;
  },
};

// ─── Init ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  // Wire all static events first
  wireLogin();
  wireTabs();
  wireCaptureTab();
  wireTasksTab();
  wireJournalTab();
  wireFilesTab();
  wireFocusTab();
  wireMeetingTab();
  document.addEventListener('click', closeAllDropdowns);

  // Restore persisted screenshots immediately (survive popup close/reopen)
  restoreTaskShots();

  // 1. Check stored session
  const stored = await chrome.storage.local.get(['boardlySession', 'boardlyAuth', 'customSites']);
  blockedSites = stored.customSites || defaultSites();

  const savedSess = stored.boardlySession || stored.boardlyAuth;
  if (savedSess?.access_token && savedSess?.user) {
    session = { access_token: savedSess.access_token, user: savedSess.user };
    try {
      await loadUserData();
      showMain();
      return;
    } catch {
      await chrome.storage.local.remove(['boardlySession', 'boardlyAuth']);
      session = null;
    }
  }

  // 2. Try to auto-detect from open Boardly tab (localStorage)
  const webSess = await tryGetSessionFromWebApp();
  if (webSess) {
    session = webSess;
    await chrome.storage.local.set({ boardlySession: session });
    try {
      await loadUserData();
      showMain();
      return;
    } catch {
      session = null;
    }
  }

  showScreen('login-screen');
});

async function tryGetSessionFromWebApp() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs[0]?.id) return null;
    const results = await chrome.scripting.executeScript({
      target: { tabId: tabs[0].id },
      func: () => {
        const key = Object.keys(localStorage).find(k => k.includes('-auth-token'));
        if (!key) return null;
        try {
          const parsed = JSON.parse(localStorage.getItem(key));
          if (parsed?.access_token && parsed?.user) return { access_token: parsed.access_token, user: parsed.user };
        } catch {}
        return null;
      },
    });
    return results?.[0]?.result ?? null;
  } catch { return null; }
}

async function loadUserData() {
  const mems = await api.get(`members?user_id=eq.${session.user.id}&select=*,workspace:workspaces(id,name)`);
  memberships = Array.isArray(mems) ? mems : [];
  if (memberships.length > 0) {
    activeWsId = memberships[0].workspace?.id ?? null;
  }
  buildAllWorkspaceDropdowns();
  if (activeWsId) await loadWorkspaceData(activeWsId);
}

async function loadWorkspaceData(wsId) {
  const [t, m] = await Promise.all([
    api.get(`teams?workspace_id=eq.${wsId}&order=name.asc`),
    api.get(`members?workspace_id=eq.${wsId}`),
  ]);
  teams = Array.isArray(t) ? t : [];
  allMembers = Array.isArray(m) ? m : [];
  buildTeamDropdown();
  loadMyTasks();
  loadFiles();
}

function showMain() {
  showScreen('main-screen');
  $('user-email').textContent = session.user.email || '';
  loadFocusState();
  renderSitesPreview();
}

// ─── Login / Logout ───────────────────────────────────────────────────────────
function wireLogin() {
  $('sign-in-btn').addEventListener('click', doSignIn);
  $('login-password').addEventListener('keydown', e => { if (e.key === 'Enter') doSignIn(); });
  $('sign-out-btn').addEventListener('click', doSignOut);
}

async function doSignIn() {
  const email = $('login-email').value.trim();
  const pwd   = $('login-password').value;
  if (!email || !pwd) { $('login-error').textContent = 'Email and password required.'; return; }
  $('login-error').textContent = '';
  $('sign-in-btn').disabled = true; $('sign-in-btn').textContent = 'Signing in…';
  const data = await api.signIn(email, pwd);
  $('sign-in-btn').disabled = false; $('sign-in-btn').textContent = 'Sign In';
  if (!data.access_token) {
    $('login-error').textContent = data.error_description || data.message || 'Sign in failed';
    return;
  }
  session = { access_token: data.access_token, user: data.user };
  await chrome.storage.local.set({ boardlySession: session });
  await loadUserData();
  showMain();
}

async function doSignOut() {
  await chrome.storage.local.remove(['boardlySession', 'boardlyAuth']);
  session = null; memberships = []; teams = []; allMembers = []; activeWsId = null;
  showScreen('login-screen');
}

// ─── Tabs ─────────────────────────────────────────────────────────────────────
function wireTabs() {
  document.querySelectorAll('.tab').forEach(btn =>
    btn.addEventListener('click', () => switchTab(btn.dataset.tab))
  );
}

function switchTab(name) {
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
  $(`tab-${name}`).classList.remove('hidden');
  if (name === 'tasks')   loadMyTasks();
  if (name === 'files')   loadFiles();
  if (name === 'focus')   loadFocusState();
}

// ─── Workspace dropdowns ──────────────────────────────────────────────────────
function buildAllWorkspaceDropdowns() {
  const items = memberships.map(m => ({ value: m.workspace.id, label: m.workspace.name }));
  buildDropdown('task-ws-btn',    'task-ws-dd',    'task-ws-val',    'task-ws-label',    items, 'Select workspace…', val => { activeWsId = val; loadWorkspaceData(val); });
  buildDropdown('journal-ws-btn', 'journal-ws-dd', 'journal-ws-val', 'journal-ws-label', items, 'Select workspace…', () => {});
  buildDropdown('files-ws-btn',   'files-ws-dd',   'files-ws-val',   'files-ws-label',   items, 'Select workspace…', () => loadFiles());
  // Auto-select first
  if (items.length > 0) {
    const first = items[0];
    setDropdownVal('task-ws-val',    'task-ws-label',    first.value, first.label);
    setDropdownVal('journal-ws-val', 'journal-ws-label', first.value, first.label);
    setDropdownVal('files-ws-val',   'files-ws-label',   first.value, first.label);
  }
  // Also build meeting workspace dropdowns now that memberships are loaded
  populateMeetingWsDropdowns();
}

function buildTeamDropdown() {
  const items = teams.map(t => ({ value: t.id, label: t.name }));
  buildDropdown('task-team-btn', 'task-team-dd', 'task-team-val', 'task-team-label', items, 'Select team…', async val => {
    hide('task-team-err');
    // Load members for this team
    const links = await api.get(`team_members?team_id=eq.${val}`).catch(() => []);
    const uids  = links.map(l => l.user_id);
    const mems  = allMembers.filter(m => uids.includes(m.user_id));
    const assigneeItems = mems.map(m => ({ value: m.user_id, label: m.full_name || m.user_id }));
    buildDropdown('task-assignee-btn', 'task-assignee-dd', 'task-assignee-val', 'task-assignee-label', assigneeItems, 'Select assignee…', () => hide('task-assignee-err'));
  });
}

function buildDropdown(btnId, ddId, hiddenId, labelId, items, placeholder, onChange) {
  const dd = $(ddId), hidden = $(hiddenId), label = $(labelId);
  initDropdownToggle(btnId, ddId);
  dd.innerHTML = '';
  items.forEach(({ value, label: text }) => {
    const item = document.createElement('div');
    item.className = 'cs-item';
    item.dataset.value = value;
    item.textContent = text;
    item.addEventListener('click', () => {
      hidden.value = value;
      label.textContent = text;
      label.style.color = 'var(--text)';
      dd.classList.add('hidden');
      $(btnId).classList.remove('open');
      dd.querySelectorAll('.cs-item').forEach(i => i.classList.toggle('selected', i === item));
      if (onChange) onChange(value);
    });
    dd.appendChild(item);
  });
}

function setDropdownVal(hiddenId, labelId, value, label) {
  $(hiddenId).value = value;
  $(labelId).textContent = label;
  $(labelId).style.color = 'var(--text)';
}

function initDropdownToggle(btnId, ddId) {
  $(btnId)?.addEventListener('click', e => {
    e.stopPropagation();
    const isOpen = !$(ddId).classList.contains('hidden');
    closeAllDropdowns();
    if (!isOpen) { $(ddId).classList.remove('hidden'); $(btnId).classList.add('open'); }
  });
  // Static status dropdown items
  $(ddId)?.querySelectorAll('.cs-item[data-value]').forEach(item => {
    item.addEventListener('click', () => {
      const hidden = $(`task-status-val`);
      const label  = $(`task-status-label`);
      if (hidden) hidden.value = item.dataset.value;
      if (label)  label.textContent = item.textContent;
      $(ddId).classList.add('hidden');
      $(btnId).classList.remove('open');
      $(ddId).querySelectorAll('.cs-item').forEach(i => i.classList.toggle('selected', i === item));
    });
  });
}

function closeAllDropdowns() {
  document.querySelectorAll('.cs-dropdown').forEach(d => d.classList.add('hidden'));
  document.querySelectorAll('.cs-btn').forEach(b => b.classList.remove('open'));
}

// ─── CAPTURE TAB ─────────────────────────────────────────────────────────────
function wireCaptureTab() {
  $('capture-btn').addEventListener('click', captureScreen);
  $('crop-btn').addEventListener('click', startCrop);
  $('apply-crop-btn').addEventListener('click', applyCrop);
  $('cancel-crop-btn').addEventListener('click', cancelCrop);
  $('clear-shot-btn').addEventListener('click', clearShot);

  const canvas = $('crop-canvas');
  canvas.addEventListener('mousedown', e => {
    if (!cropMode) return;
    isDragging = true;
    const r = canvas.getBoundingClientRect();
    cropStart = { x: e.clientX - r.left, y: e.clientY - r.top };
    cropEnd = { ...cropStart };
  });
  canvas.addEventListener('mousemove', e => {
    if (!cropMode || !isDragging) return;
    const r = canvas.getBoundingClientRect();
    cropEnd = { x: e.clientX - r.left, y: e.clientY - r.top };
    drawCropOverlay();
  });
  canvas.addEventListener('mouseup', e => {
    if (!cropMode) return;
    isDragging = false;
    const r = canvas.getBoundingClientRect();
    cropEnd = { x: e.clientX - r.left, y: e.clientY - r.top };
    drawCropOverlay();
  });

  $('shot-goto-task').addEventListener('click', () => {
    switchTab('tasks');
    attachShotToTask();
  });
  $('shot-goto-journal').addEventListener('click', () => {
    switchTab('journal');
    attachShotToJournal();
  });
  $('shot-save-files').addEventListener('click', quickSaveToFiles);
}

async function captureScreen() {
  const btn = $('capture-btn');
  btn.textContent = 'Capturing…'; btn.disabled = true;
  $('capture-error').textContent = '';
  const response = await new Promise(res => chrome.runtime.sendMessage({ type: 'CAPTURE_TAB' }, res));
  btn.textContent = '📸 Capture Screen'; btn.disabled = false;
  if (!response?.dataUrl) {
    $('capture-error').textContent = response?.error || 'Capture failed — try again';
    return;
  }
  screenshot = response.dataUrl;
  croppedShot = null;
  displayShot(screenshot);
}

function displayShot(dataUrl) {
  const img = $('screenshot-img');
  img.src = dataUrl;
  img.onload = () => {
    const c = $('crop-canvas');
    c.width = img.offsetWidth; c.height = img.offsetHeight;
  };
  hide('shot-placeholder'); show('screenshot-wrap');
  show('crop-btn'); show('clear-shot-btn'); hide('apply-crop-btn'); hide('cancel-crop-btn');
  show('shot-quick-save');
}

function clearShot() {
  screenshot = null; croppedShot = null;
  $('screenshot-img').src = '';
  show('shot-placeholder'); hide('screenshot-wrap');
  hide('crop-btn'); hide('clear-shot-btn'); hide('shot-quick-save');
  cancelCrop();
}

function startCrop() {
  cropMode = true; cropStart = null; cropEnd = null; isDragging = false;
  const img = $('screenshot-img'), canvas = $('crop-canvas');
  canvas.width = img.offsetWidth; canvas.height = img.offsetHeight;
  canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  show('crop-canvas'); hide('crop-btn'); hide('clear-shot-btn');
  show('apply-crop-btn'); show('cancel-crop-btn'); hide('capture-btn');
}

function drawCropOverlay() {
  const canvas = $('crop-canvas'), ctx = canvas.getContext('2d');
  if (!cropStart || !cropEnd) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const x = Math.min(cropStart.x, cropEnd.x), y = Math.min(cropStart.y, cropEnd.y);
  const w = Math.abs(cropEnd.x - cropStart.x), h = Math.abs(cropEnd.y - cropStart.y);
  ctx.clearRect(x, y, w, h);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
}

function applyCrop() {
  if (!cropStart || !cropEnd) { cancelCrop(); return; }
  const img = $('screenshot-img');
  const sx = img.naturalWidth / img.offsetWidth, sy = img.naturalHeight / img.offsetHeight;
  const x = Math.min(cropStart.x, cropEnd.x) * sx, y = Math.min(cropStart.y, cropEnd.y) * sy;
  const w = Math.abs(cropEnd.x - cropStart.x) * sx, h = Math.abs(cropEnd.y - cropStart.y) * sy;
  if (w < 10 || h < 10) { cancelCrop(); return; }
  const off = document.createElement('canvas');
  off.width = w; off.height = h;
  off.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h);
  croppedShot = off.toDataURL('image/png');
  cancelCrop();
  displayShot(croppedShot);
}

function cancelCrop() {
  cropMode = false; isDragging = false;
  hide('crop-canvas'); hide('apply-crop-btn'); hide('cancel-crop-btn'); show('capture-btn');
  if (screenshot || croppedShot) { show('crop-btn'); show('clear-shot-btn'); }
  $('crop-canvas').getContext('2d').clearRect(0, 0, $('crop-canvas').width, $('crop-canvas').height);
}

function getActiveShot() {
  return croppedShot || screenshot || null;
}

async function quickSaveToFiles() {
  const shot = getActiveShot();
  const wsId = $('files-ws-val')?.value || activeWsId;
  if (!shot) return;
  if (!wsId) { $('shot-save-status').textContent = 'Select a workspace in the Files tab first'; return; }
  $('shot-save-status').textContent = 'Uploading…';
  try {
    const url = await api.upload('attachments', shot, session.user.id, 'png', 'image/png');
    await api.post('workspace_files', {
      name: `Screenshot ${new Date().toLocaleString()}`,
      path: url, type: 'image/png', size: 0,
      workspace_id: wsId, uploaded_by: session.user.id,
    });
    $('shot-save-status').textContent = '✓ Saved to Files!';
    setTimeout(() => { $('shot-save-status').textContent = ''; }, 3000);
  } catch (err) {
    $('shot-save-status').textContent = 'Error: ' + err.message;
  }
}

// ─── TASKS TAB ────────────────────────────────────────────────────────────────
function wireTasksTab() {
  // Mode toggle (My Task / Assign Ticket)
  document.querySelectorAll('.task-mode-btn').forEach(btn =>
    btn.addEventListener('click', () => {
      document.querySelectorAll('.task-mode-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      taskMode = btn.dataset.mode;
      if (taskMode === 'ticket') { show('assign-extras'); $('task-submit-btn').textContent = 'Create Ticket'; }
      else { hide('assign-extras'); $('task-submit-btn').textContent = 'Create Task'; }
    })
  );

  // Priority
  document.querySelectorAll('.pri-btn').forEach(btn =>
    btn.addEventListener('click', () => {
      document.querySelectorAll('.pri-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      taskPriority = btn.dataset.priority;
    })
  );

  $('task-attach-shot').addEventListener('click', () => {
    captureAndAddScreenshot();
  });

  // Static status dropdown
  initDropdownToggle('task-status-btn', 'task-status-dd');

  $('task-submit-btn').addEventListener('click', submitTask);
}

// ── Capture screenshot from active tab and add to list ────────────────────────
// Strategy: ask background to capture (background survives popup close),
// store result in session storage, then restore when popup reopens.
function captureAndAddScreenshot() {
  if (taskShotAtts.length >= 5) {
    show('task-no-shot');
    $('task-no-shot').textContent = 'Max 5 screenshots per task';
    setTimeout(() => { hide('task-no-shot'); }, 2000);
    return;
  }
  const btn = $('task-attach-shot');
  btn.disabled = true;
  btn.textContent = 'Capturing…';

  chrome.runtime.sendMessage({ type: 'CAPTURE_TAB' }, (res) => {
    btn.disabled = false;
    btn.textContent = 'Capture Screenshot';
    if (chrome.runtime.lastError || !res?.dataUrl) {
      show('task-no-shot');
      $('task-no-shot').textContent = 'Screenshot failed — make sure a page is open';
      setTimeout(() => hide('task-no-shot'), 3000);
      return;
    }
    hide('task-no-shot');
    addShotToTask(res.dataUrl);
  });
}

function addShotToTask(dataUrl) {
  if (taskShotAtts.length >= 5) return;
  const idx = taskShotAtts.length;
  taskShotAtts.push({ dataUrl, name: `screenshot-${idx + 1}.png` });
  saveTaskShots();
  renderTaskShotPreview();
}

// Persist screenshots to session storage so they survive popup close/reopen
function saveTaskShots() {
  try {
    chrome.storage.session.set({ taskShotAtts });
  } catch (e) {}
}

function restoreTaskShots(cb) {
  try {
    chrome.storage.session.get(['taskShotAtts'], (res) => {
      if (res.taskShotAtts?.length) {
        taskShotAtts = res.taskShotAtts;
        renderTaskShotPreview();
      }
      if (cb) cb();
    });
  } catch (e) { if (cb) cb(); }
}

function clearTaskShots() {
  taskShotAtts = [];
  try { chrome.storage.session.remove('taskShotAtts'); } catch (e) {}
  renderTaskShotPreview();
}

function renderTaskShotPreview() {
  const strip = $('task-shot-preview');
  if (!strip) return;
  if (!taskShotAtts.length) { strip.innerHTML = ''; return; }
  strip.innerHTML = taskShotAtts.map((att, i) => `
    <div class="att-preview-item">
      <img class="att-preview-img" src="${att.dataUrl}" title="screenshot ${i + 1}" style="max-width:60px;max-height:44px;object-fit:cover;border-radius:4px;">
      <button class="att-preview-remove" data-idx="${i}">×</button>
    </div>`).join('');
  strip.querySelectorAll('.att-preview-remove').forEach(btn => {
    btn.addEventListener('click', () => {
      taskShotAtts.splice(parseInt(btn.dataset.idx), 1);
      saveTaskShots();
      renderTaskShotPreview();
    });
  });
}

async function submitTask() {
  $('task-form-error').textContent = '';
  hide('task-title-err'); hide('task-ws-err'); hide('task-team-err'); hide('task-assignee-err');
  const title = $('task-title').value.trim();
  const wsId  = $('task-ws-val').value;
  let valid   = true;
  if (!title) { show('task-title-err'); valid = false; }
  if (!wsId)  { show('task-ws-err');  valid = false; }
  if (taskMode === 'ticket') {
    if (!$('task-team-val').value)     { show('task-team-err');     valid = false; }
    if (!$('task-assignee-val').value) { show('task-assignee-err'); valid = false; }
  }
  if (!valid) return;

  const btn = $('task-submit-btn');
  btn.disabled = true; btn.textContent = 'Saving…';

  try {
    const desc = $('task-desc').value.trim();

    // Upload all screenshots
    const shotUrls = await Promise.all(
      taskShotAtts.map((att, i) =>
        api.upload('screenshots', att.dataUrl, session.user.id, 'png', 'image/png').catch(() => null)
      )
    );
    const validShots = shotUrls.filter(Boolean);
    const shotMd = validShots.map((url, i) => `![screenshot ${i+1}](${url})`).join('\n');
    const attachments = validShots.map((url, i) => ({ url, name: `screenshot-${i+1}.png`, type: 'image/png' }));

    if (taskMode === 'todo') {
      const fullDesc = desc + (shotMd ? `\n\n${shotMd}` : '');
      await api.post('todos', {
        user_id: session.user.id, workspace_id: wsId,
        text: title, description: fullDesc,
        priority: taskPriority, is_done: false, attachments,
      });
    } else {
      const fullDesc = desc + (shotMd ? `\n\n${shotMd}` : '');
      const teamId     = $('task-team-val').value;
      const assigneeId = $('task-assignee-val').value;
      await api.post('tickets', {
        workspace_id: wsId, team_id: teamId,
        title, description: fullDesc,
        assignee: assigneeId, priority: taskPriority,
        status: $('task-status-val').value || 'todo',
        created_by: session.user.id, due_date: null,
        comments: [], attachments,
      });
      // Notify assignee
      if (assigneeId !== session.user.id) {
        const me = allMembers.find(m => m.user_id === session.user.id);
        api.post('notifications', {
          user_id: assigneeId, workspace_id: wsId, type: 'assignment',
          message: `${me?.full_name || 'Someone'} assigned you: "${title}"`,
          from_name: me?.full_name || null,
        }).catch(() => {});
      }
    }

    // Reset
    $('task-title').value = ''; $('task-desc').value = '';
    clearTaskShots(); taskPriority = 'none';
    document.querySelectorAll('.pri-btn').forEach(b => b.classList.toggle('active', b.dataset.priority === 'none'));
    show('task-success'); setTimeout(() => hide('task-success'), 3000);
    loadMyTasks();
  } catch (err) {
    $('task-form-error').textContent = 'Error: ' + err.message;
  }
  btn.disabled = false;
  btn.textContent = taskMode === 'ticket' ? 'Create Ticket' : 'Create Task';
}

async function loadMyTasks() {
  if (!activeWsId || !session) return;
  const el = $('tasks-list');
  try {
    const rows = await api.get(`todos?workspace_id=eq.${activeWsId}&user_id=eq.${session.user.id}&is_done=eq.false&order=created_at.desc&limit=20`);
    if (!rows?.length) {
      el.innerHTML = '<div style="color:var(--text3);font-size:12px;text-align:center;padding:10px 0">No open tasks</div>';
      return;
    }
    el.innerHTML = rows.map(t => `
      <div class="task-row">
        <button class="task-check" data-id="${t.id}" title="Mark done"></button>
        <div class="task-text-block">
          <div class="task-title-text">${esc(t.text)}</div>
          ${t.priority && t.priority !== 'none' ? `<span class="task-pri-badge ${t.priority}">${t.priority}</span>` : ''}
        </div>
      </div>`).join('');
    el.querySelectorAll('.task-check').forEach(btn =>
      btn.addEventListener('click', async () => {
        await api.post(`/rpc/mark_todo_done`, {}).catch(() =>
          fetch(`${SB_URL}/rest/v1/todos?id=eq.${btn.dataset.id}`, {
            method: 'PATCH',
            headers: { ...api.headers(session.access_token), 'Prefer': 'return=representation' },
            body: JSON.stringify({ is_done: true }),
          })
        );
        loadMyTasks();
      })
    );
  } catch (_) {
    el.innerHTML = '<div style="color:var(--text3);font-size:12px;text-align:center;padding:10px 0">Could not load tasks</div>';
  }
}

// ─── JOURNAL TAB ─────────────────────────────────────────────────────────────
function wireJournalTab() {
  $('journal-attach-shot').addEventListener('click', () => {
    const shot = getActiveShot();
    if (!shot) { switchTab('capture'); return; }
    attachShotToJournal();
  });
  $('journal-file-btn').addEventListener('click', () => $('journal-file-inp').click());
  $('journal-file-inp').addEventListener('change', handleJournalFileInput);
  $('journal-submit-btn').addEventListener('click', submitJournal);
}

function attachShotToJournal() {
  const shot = getActiveShot();
  if (!shot) return;
  journalShotAtt = { dataUrl: shot, name: 'screenshot.png', type: 'image/png' };
  renderJournalAtts();
}

async function handleJournalFileInput(e) {
  const files = Array.from(e.target.files);
  if (!files.length) return;
  show('journal-upload-status');
  for (const f of files) {
    if (f.size > 10 * 1024 * 1024) continue;
    const ext = f.name.split('.').pop();
    const url = await api.upload('attachments', f, session.user.id, ext, f.type).catch(() => null);
    if (url) journalAtts.push({ url, name: f.name, type: f.type });
  }
  hide('journal-upload-status');
  renderJournalAtts();
  e.target.value = '';
}

function renderJournalAtts() {
  const strip = $('journal-att-strip');
  const all = journalShotAtt
    ? [{ ...journalShotAtt, isShot: true }, ...journalAtts]
    : journalAtts;
  strip.innerHTML = all.map((a, i) => {
    if (a.type?.startsWith('image/')) {
      const src = a.dataUrl || a.url;
      return `<div class="att-preview-item">
        <img class="att-preview-img" src="${src}" alt="${esc(a.name)}">
        <button class="att-preview-remove" data-i="${i}" data-shot="${a.isShot || false}">×</button>
      </div>`;
    }
    return `<div class="att-preview-item">
      <div class="att-preview-file">${esc(a.name)}</div>
      <button class="att-preview-remove" data-i="${i}" data-shot="false">×</button>
    </div>`;
  }).join('');
  strip.querySelectorAll('.att-preview-remove').forEach(btn =>
    btn.addEventListener('click', () => {
      if (btn.dataset.shot === 'true') { journalShotAtt = null; }
      else {
        const idx = journalShotAtt ? parseInt(btn.dataset.i) - 1 : parseInt(btn.dataset.i);
        journalAtts.splice(idx, 1);
      }
      renderJournalAtts();
    })
  );
}

async function submitJournal() {
  $('journal-form-error').textContent = '';
  hide('journal-content-err'); hide('journal-ws-err');
  const content = $('journal-content').value.trim();
  const title   = $('journal-title').value.trim();
  const wsId    = $('journal-ws-val').value;
  if (!content) { show('journal-content-err'); return; }
  if (!wsId) { show('journal-ws-err'); return; }

  const btn = $('journal-submit-btn');
  btn.disabled = true; btn.textContent = 'Saving…';
  try {
    // Upload screenshot if present
    let allAtts = [...journalAtts];
    if (journalShotAtt?.dataUrl) {
      const url = await api.upload('attachments', journalShotAtt.dataUrl, session.user.id, 'png', 'image/png').catch(() => null);
      if (url) allAtts.unshift({ url, name: 'screenshot.png', type: 'image/png' });
    }
    await api.post('journal_entries', {
      user_id: session.user.id, workspace_id: wsId,
      title: title || null, content, attachments: allAtts,
    });
    $('journal-title').value = ''; $('journal-content').value = '';
    journalAtts = []; journalShotAtt = null;
    renderJournalAtts();
    show('journal-success'); setTimeout(() => hide('journal-success'), 3000);
  } catch (err) {
    $('journal-form-error').textContent = 'Error: ' + err.message;
  }
  btn.disabled = false; btn.textContent = 'Save to Journal';
}

// ─── FILES TAB ────────────────────────────────────────────────────────────────
function wireFilesTab() {
  $('file-upload-btn').addEventListener('click', () => $('file-upload-inp').click());
  $('file-upload-inp').addEventListener('change', async e => {
    const wsId = $('files-ws-val').value || activeWsId;
    if (!wsId) { $('file-upload-status').textContent = 'Select a workspace first'; return; }
    const files = Array.from(e.target.files); e.target.value = '';
    for (const f of files) {
      $('file-upload-status').textContent = `Uploading ${f.name}…`;
      const ext = f.name.split('.').pop();
      const url = await api.upload('attachments', f, session.user.id, ext, f.type).catch(() => null);
      if (url) {
        await api.post('workspace_files', {
          name: f.name, path: url, type: f.type, size: f.size,
          workspace_id: wsId, uploaded_by: session.user.id,
        }).catch(() => {});
      }
    }
    $('file-upload-status').textContent = '✓ Done!';
    setTimeout(() => { $('file-upload-status').textContent = ''; }, 2000);
    loadFiles();
  });
  $('file-shot-btn').addEventListener('click', async () => {
    const shot = getActiveShot();
    const wsId = $('files-ws-val').value || activeWsId;
    if (!shot) { $('file-upload-status').textContent = 'Go to Capture tab first'; return; }
    if (!wsId) { $('file-upload-status').textContent = 'Select a workspace first'; return; }
    $('file-upload-status').textContent = 'Uploading screenshot…';
    const url = await api.upload('attachments', shot, session.user.id, 'png', 'image/png').catch(() => null);
    if (url) {
      await api.post('workspace_files', {
        name: `Screenshot ${new Date().toLocaleString()}`, path: url, type: 'image/png', size: 0,
        workspace_id: wsId, uploaded_by: session.user.id,
      }).catch(() => {});
    }
    $('file-upload-status').textContent = url ? '✓ Saved!' : 'Upload failed';
    setTimeout(() => { $('file-upload-status').textContent = ''; }, 2000);
    loadFiles();
  });
}

async function loadFiles() {
  const wsId = $('files-ws-val')?.value || activeWsId;
  if (!wsId || !session) return;
  const el = $('files-list');
  try {
    const rows = await api.get(`workspace_files?workspace_id=eq.${wsId}&order=created_at.desc&limit=15`);
    if (!rows?.length) {
      el.innerHTML = '<div style="color:var(--text3);font-size:12px;text-align:center;padding:10px 0">No files yet</div>';
      return;
    }
    el.innerHTML = rows.map(f => `
      <div class="file-row">
        <div class="file-icon">${fileIcon(f.type)}</div>
        <div class="file-info">
          <div class="file-name" title="${esc(f.name)}">${esc(f.name)}</div>
          <div class="file-meta">${fmtSize(f.size)} · ${fmtDate(f.created_at)}</div>
        </div>
        <a class="file-open" href="${f.path}" target="_blank">↗</a>
      </div>`).join('');
  } catch (_) {
    el.innerHTML = '<div style="color:var(--text3);font-size:12px;text-align:center;padding:10px 0">Could not load files</div>';
  }
}

// ─── FOCUS TAB ────────────────────────────────────────────────────────────────
function wireFocusTab() {
  document.querySelectorAll('.dur-chip').forEach(chip =>
    chip.addEventListener('click', () => {
      document.querySelectorAll('.dur-chip').forEach(c => c.classList.remove('sel'));
      chip.classList.add('sel');
      focusDuration = parseInt(chip.dataset.mins);
      $('focus-custom-dur').value = '';
    })
  );
  $('focus-custom-dur').addEventListener('input', e => {
    const v = parseInt(e.target.value);
    if (v > 0) { document.querySelectorAll('.dur-chip').forEach(c => c.classList.remove('sel')); focusDuration = v; }
  });
  $('focus-start-btn').addEventListener('click', startFocusSession);
  $('focus-end-btn').addEventListener('click', endFocusSession);
  $('focus-manage-sites').addEventListener('click', () => {
    hide('focus-idle-view'); show('focus-sites-manager'); renderSitesList();
  });
  $('focus-sites-back').addEventListener('click', () => {
    hide('focus-sites-manager'); show('focus-idle-view'); renderSitesPreview();
  });
  $('sites-add-btn').addEventListener('click', addSite);
  $('sites-add-inp').addEventListener('keydown', e => { if (e.key === 'Enter') addSite(); });
  $('sites-reset-btn').addEventListener('click', () => {
    blockedSites = defaultSites();
    chrome.storage.local.set({ customSites: blockedSites });
    chrome.runtime.sendMessage({ type: 'SAVE_SITES', sites: blockedSites });
    renderSitesList();
  });
}

function loadFocusState() {
  chrome.runtime.sendMessage({ type: 'GET_STATE' }, res => {
    if (chrome.runtime.lastError) return;
    focusState = res?.focusState;
    updateFocusView();
  });
}

function updateFocusView() {
  const active = focusState?.active && new Date(focusState.endTime) > new Date();
  $('focus-active-view').classList.toggle('hidden', !active);
  $('focus-idle-view').classList.toggle('hidden', active);
  $('focus-sites-manager').classList.add('hidden');
  clearInterval(focusTimerInt);
  if (active) {
    const tl = $('focus-task-label');
    if (focusState.taskLabel) { tl.textContent = '📋 ' + focusState.taskLabel; tl.style.display = 'block'; }
    else tl.style.display = 'none';
    $('focus-strict-note').style.display = focusState.strictMode ? 'block' : 'none';
    $('focus-end-btn').disabled = focusState.strictMode;
    $('focus-total').textContent = (focusState.plannedDuration || 25) + 'm';
    tickFocus(); focusTimerInt = setInterval(tickFocus, 1000);
  }
}

function tickFocus() {
  if (!focusState?.endTime) return;
  const rem = Math.max(0, new Date(focusState.endTime) - Date.now());
  const m = Math.floor(rem / 60000), s = Math.floor((rem % 60000) / 1000);
  $('focus-timer').textContent = String(m).padStart(2,'0') + ':' + String(s).padStart(2,'0');
  const planned = (focusState.plannedDuration || 25) * 60000;
  $('focus-elapsed').textContent = Math.max(0, Math.round((planned - rem) / 60000)) + 'm';
  $('focus-blocked').textContent = focusState.distractionsCount || 0;
  if (rem === 0) { clearInterval(focusTimerInt); loadFocusState(); }
}

function startFocusSession() {
  const taskLabel  = $('focus-task-input').value.trim();
  const blockSites = $('focus-tog-sites').checked;
  const strictMode = $('focus-tog-strict').checked;
  const endTime    = new Date(Date.now() + focusDuration * 60000).toISOString();
  const payload    = {
    sessionId: 'ext-' + Date.now(), endTime, strictMode,
    blockedSites: blockSites ? (blockedSites || defaultSites()) : [],
    taskLabel: taskLabel || null, plannedDuration: focusDuration,
  };
  chrome.runtime.sendMessage({ type: 'START_FOCUS', payload }, res => {
    if (res?.ok) { focusState = { active: true, distractionsCount: 0, ...payload }; updateFocusView(); }
  });
}

function endFocusSession() {
  if (focusState?.strictMode) return;
  chrome.runtime.sendMessage({ type: 'END_FOCUS', reason: 'user_popup' }, () => {
    focusState = null; clearInterval(focusTimerInt); updateFocusView();
  });
}

function renderSitesPreview() {
  const sites = blockedSites || defaultSites();
  $('focus-sites-preview').textContent =
    sites.slice(0, 5).join(', ') + (sites.length > 5 ? ` +${sites.length - 5} more` : '');
}

function renderSitesList() {
  const sites = blockedSites || defaultSites();
  const el = $('sites-list-ext');
  el.innerHTML = sites.map((s, i) => `
    <div class="site-item">
      <span class="site-item-name">${s}</span>
      <button class="site-remove" data-i="${i}">×</button>
    </div>`).join('');
  el.querySelectorAll('.site-remove').forEach(btn =>
    btn.addEventListener('click', () => {
      blockedSites.splice(parseInt(btn.dataset.i), 1);
      chrome.storage.local.set({ customSites: blockedSites });
      chrome.runtime.sendMessage({ type: 'SAVE_SITES', sites: blockedSites });
      renderSitesList();
    })
  );
}

function addSite() {
  const inp = $('sites-add-inp');
  let domain = inp.value.trim().toLowerCase()
    .replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  if (!domain) return;
  if (!blockedSites) blockedSites = defaultSites();
  if (!blockedSites.includes(domain)) {
    blockedSites.push(domain);
    chrome.storage.local.set({ customSites: blockedSites });
    chrome.runtime.sendMessage({ type: 'SAVE_SITES', sites: blockedSites });
    renderSitesList();
  }
  inp.value = '';
}

function defaultSites() {
  return ['twitter.com','x.com','instagram.com','facebook.com','youtube.com',
          'reddit.com','tiktok.com','netflix.com','twitch.tv','discord.com'];
}

// ─── Utils ────────────────────────────────────────────────────────────────────
function esc(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function fileIcon(t = '') {
  if (t.startsWith('image/'))    return '🖼️';
  if (t === 'application/pdf')   return '📄';
  if (t.includes('word'))        return '📝';
  if (t.includes('zip'))         return '📦';
  if (t.includes('video'))       return '🎬';
  return '📎';
}
function fmtSize(b) {
  if (!b) return '';
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b/1024).toFixed(1) + ' KB';
  return (b/1048576).toFixed(1) + ' MB';
}
function fmtDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// ─── Auto-login when web app sends session ────────────────────────────────────
chrome.storage.onChanged.addListener((changes) => {
  const newAuth = changes.boardlyAuth?.newValue || changes.boardlySession?.newValue;
  if (newAuth?.access_token && !session) {
    session = { access_token: newAuth.access_token, user: newAuth.user };
    loadUserData().then(() => showMain()).catch(() => {});
  }
});

// ─── Meeting Intelligence ──────────────────────────────────────────────────────
const GEMINI_KEY = 'AIzaSyCoAikkY5IPoSsbnnnSZXBFm4h_HhqQ7yk';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

let meetingCapturing       = false;
let meetingPlatform        = null;
let meetingTabIdLocal      = null;
let meetingPollInt         = null;
let meetingResults         = null;
let meetingManualResults   = null;
let meetingSelectedTasks   = new Set();
let meetingManualSelected  = new Set();

// ── Gemini AI call ─────────────────────────────────────────────────────────────
async function callGemini(transcript) {
  const clean = transcript.replace(/\s+/g, ' ').trim();
  const chunk = clean.slice(0, 24000);

  const prompt = `You are a meeting assistant. Analyze this meeting transcript and extract actionable items.

Return ONLY valid JSON in this exact format:
{
  "tasks": [
    { "text": "task description", "assignee": "person name or null", "deadline": "YYYY-MM-DD or null", "priority": "high|medium|low", "confidence": 0.0-1.0 }
  ],
  "decisions": ["decision 1", "decision 2"],
  "blockers": ["blocker 1", "blocker 2"],
  "summary": "2-3 sentence meeting summary"
}

Rules:
- Only extract clear, actionable tasks (not vague ideas)
- Assignee must be a name mentioned in the transcript, or null
- Deadline only if explicitly mentioned (e.g. "by Friday", "next week")
- Priority: high if urgent/blocking, low if nice-to-have, medium otherwise
- Confidence: how certain you are this is a real task (0.8+ = very confident)
- Decisions: things the group agreed on
- Blockers: things preventing progress

Transcript:
${chunk}`;

  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.1, maxOutputTokens: 2048 },
  };

  // Retry up to 3 times with exponential backoff for rate limit errors
  let lastError;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise(res => setTimeout(res, 1500 * attempt));

    const r = await fetch(`${GEMINI_URL}?key=${GEMINI_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (r.status === 429) {
      lastError = new Error('Rate limit reached — please wait a moment and try again');
      continue;
    }
    if (!r.ok) throw new Error('Gemini API error: ' + r.status);

    const data = await r.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';

    // Extract JSON from markdown code block if present
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/) || text.match(/(\{[\s\S]*\})/);
    if (!jsonMatch) throw new Error('No JSON in Gemini response');
    return JSON.parse(jsonMatch[1]);
  }
  throw lastError;
}

// ── Send message to meeting tab ────────────────────────────────────────────────
function sendToMeetingTab(payload, cb) {
  chrome.runtime.sendMessage(
    { type: 'MEETING_RELAY', tabId: meetingTabIdLocal, payload },
    (res) => { if (cb) cb(res); }
  );
}

// ── Detect meeting tab ─────────────────────────────────────────────────────────
function detectMeetingTab(cb) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (!tab) { cb(null); return; }
    const url = tab.url || '';
    const isMeeting =
      url.includes('meet.google.com') ||
      url.includes('zoom.us/wc') || url.includes('zoom.us/j') ||
      url.includes('teams.microsoft.com') || url.includes('teams.live.com');
    if (isMeeting) {
      meetingTabIdLocal = tab.id;
      cb(tab);
    } else {
      // Check all tabs for a meeting
      chrome.tabs.query({}, (allTabs) => {
        const found = allTabs.find(t => {
          const u = t.url || '';
          return u.includes('meet.google.com') || u.includes('zoom.us/wc') ||
                 u.includes('zoom.us/j') || u.includes('teams.microsoft.com') ||
                 u.includes('teams.live.com');
        });
        if (found) {
          meetingTabIdLocal = found.id;
          cb(found);
        } else {
          cb(null);
        }
      });
    }
  });
}

// ── Update meeting status UI ───────────────────────────────────────────────────
function updateMeetingStatusUI(tab) {
  const dot        = document.getElementById('meeting-platform-dot');
  const label      = document.getElementById('meeting-platform-label');
  const noPanel    = document.getElementById('meeting-no-platform');
  const onPanel    = document.getElementById('meeting-on-platform');
  if (!dot) return;

  if (!tab) {
    dot.className = 'meeting-dot idle';
    if (label)   label.textContent = 'No meeting detected';
    if (noPanel) noPanel.classList.remove('hidden');
    if (onPanel) onPanel.classList.add('hidden');
    return;
  }

  const url = tab.url || '';
  meetingPlatform =
    url.includes('meet.google.com') ? 'Google Meet' :
    url.includes('zoom.us')         ? 'Zoom' :
    url.includes('teams.')          ? 'Microsoft Teams' : 'Meeting';

  dot.className = meetingCapturing ? 'meeting-dot capturing' : 'meeting-dot detected';
  if (label) label.textContent = (meetingCapturing ? 'Capturing — ' : 'Detected — ') + meetingPlatform;

  if (noPanel) noPanel.classList.add('hidden');
  if (onPanel) onPanel.classList.remove('hidden');

  // Enable analyze button if there's any transcript
  const analyzeBtn = document.getElementById('meeting-analyze-btn');
  if (analyzeBtn) analyzeBtn.disabled = false;
}

// ── Poll transcript from content script ───────────────────────────────────────
function pollMeetingTranscript() {
  sendToMeetingTab({ type: 'MEETING_GET_TRANSCRIPT' }, (res) => {
    if (!res || res.error) return;
    const box = document.getElementById('meeting-transcript-box');
    if (box && res.transcript) {
      box.textContent = res.transcript;
      box.scrollTop = box.scrollHeight;
    }
    const wc = document.getElementById('meeting-word-count');
    if (wc) wc.textContent = (res.wordCount || 0) + ' words';
    // Store for later analyze
    box._transcript = res.transcript || '';
  });
}

// ── Render meeting results (live transcript panel) ────────────────────────────
function renderMeetingResults(data) {
  meetingResults = data;
  meetingSelectedTasks = new Set();

  const resultsEl = document.getElementById('meeting-results');
  if (!resultsEl) return;
  resultsEl.classList.remove('hidden');

  // Task count label
  const countEl = document.getElementById('meeting-task-count');
  if (countEl) countEl.textContent = data.tasks?.length ? `(${data.tasks.length})` : '';

  // Tasks
  const tasksList = document.getElementById('meeting-tasks-list');
  if (tasksList) {
    if (!data.tasks || !data.tasks.length) {
      tasksList.innerHTML = '<div style="font-size:11px;color:var(--text3);padding:6px 0;">No tasks found</div>';
    } else {
      tasksList.innerHTML = data.tasks.map((t, i) => {
        const priClass = t.priority === 'high' ? 'high' : t.priority === 'low' ? 'low' : 'medium';
        const conf = Math.round((t.confidence || 0.8) * 100);
        const assigneePill = t.assignee
          ? `<span class="meeting-task-pill assignee">${esc(t.assignee)}</span>` : '';
        const deadlinePill = t.deadline
          ? `<span class="meeting-task-pill deadline">${esc(t.deadline)}</span>` : '';
        return `<div class="meeting-task-item selected" data-idx="${i}">
          <input type="checkbox" class="meeting-task-cb" data-idx="${i}" checked>
          <div class="meeting-task-body">
            <div class="meeting-item-text task">${esc(t.text)}</div>
            <div class="meeting-task-pills">
              <span class="meeting-task-pill ${priClass}">${t.priority}</span>
              ${assigneePill}${deadlinePill}
              <span class="meeting-task-pill confidence">${conf}%</span>
            </div>
          </div>
        </div>`;
      }).join('');
      data.tasks.forEach((_, i) => meetingSelectedTasks.add(i));
      tasksList.querySelectorAll('.meeting-task-cb').forEach(cb => {
        cb.addEventListener('change', () => {
          const idx = parseInt(cb.dataset.idx);
          cb.checked ? meetingSelectedTasks.add(idx) : meetingSelectedTasks.delete(idx);
          cb.closest('.meeting-task-item').classList.toggle('selected', cb.checked);
        });
      });
    }
  }

  // Decisions
  const decisionsSection = document.getElementById('meeting-decisions-section');
  const decisionsList    = document.getElementById('meeting-decisions-list');
  if (data.decisions?.length && decisionsSection && decisionsList) {
    decisionsSection.classList.remove('hidden');
    decisionsList.innerHTML = data.decisions.map(d =>
      `<div class="meeting-item-text decision">${esc(d)}</div>`).join('');
  }

  // Blockers
  const blockersSection = document.getElementById('meeting-blockers-section');
  const blockersList    = document.getElementById('meeting-blockers-list');
  if (data.blockers?.length && blockersSection && blockersList) {
    blockersSection.classList.remove('hidden');
    blockersList.innerHTML = data.blockers.map(b =>
      `<div class="meeting-item-text blocker">${esc(b)}</div>`).join('');
  }
}

// ── Render manual view results ────────────────────────────────────────────────
function renderManualResults(data) {
  meetingManualResults = data;
  meetingManualSelected = new Set();

  const resultsEl = document.getElementById('meeting-manual-results');
  if (!resultsEl) return;
  resultsEl.classList.remove('hidden');

  const tasksList = document.getElementById('meeting-manual-tasks-list');
  if (tasksList) {
    if (!data.tasks?.length) {
      tasksList.innerHTML = '<div style="font-size:11px;color:var(--text3);padding:6px 0;">No tasks found</div>';
    } else {
      tasksList.innerHTML = data.tasks.map((t, i) => {
        const priClass = t.priority === 'high' ? 'high' : t.priority === 'low' ? 'low' : 'medium';
        return `<div class="meeting-task-item selected" data-idx="${i}">
          <input type="checkbox" class="meeting-task-cb" data-idx="${i}" checked>
          <div class="meeting-task-body">
            <div class="meeting-item-text task">${esc(t.text)}</div>
            <div class="meeting-task-pills">
              <span class="meeting-task-pill ${priClass}">${t.priority}</span>
              ${t.assignee ? `<span class="meeting-task-pill assignee">${esc(t.assignee)}</span>` : ''}
              ${t.deadline ? `<span class="meeting-task-pill deadline">${esc(t.deadline)}</span>` : ''}
            </div>
          </div>
        </div>`;
      }).join('');
      data.tasks.forEach((_, i) => meetingManualSelected.add(i));
      tasksList.querySelectorAll('.meeting-task-cb').forEach(cb => {
        cb.addEventListener('change', () => {
          const idx = parseInt(cb.dataset.idx);
          cb.checked ? meetingManualSelected.add(idx) : meetingManualSelected.delete(idx);
          cb.closest('.meeting-task-item').classList.toggle('selected', cb.checked);
        });
      });
    }
  }

  const decisionsSection = document.getElementById('meeting-manual-decisions-section');
  const decisionsList    = document.getElementById('meeting-manual-decisions-list');
  if (data.decisions?.length && decisionsSection && decisionsList) {
    decisionsSection.classList.remove('hidden');
    decisionsList.innerHTML = data.decisions.map(d =>
      `<div class="meeting-item-text decision">${esc(d)}</div>`).join('');
  }

  const blockersSection = document.getElementById('meeting-manual-blockers-section');
  const blockersList    = document.getElementById('meeting-manual-blockers-list');
  if (data.blockers?.length && blockersSection && blockersList) {
    blockersSection.classList.remove('hidden');
    blockersList.innerHTML = data.blockers.map(b =>
      `<div class="meeting-item-text blocker">${esc(b)}</div>`).join('');
  }
}

// ── Push tasks to Supabase ─────────────────────────────────────────────────────
async function pushMeetingTasks(wsId, tasks) {
  if (!session?.access_token) throw new Error('Not logged in');
  const rows = tasks.map(t => ({
    text:         t.text,
    priority:     t.priority || 'medium',
    workspace_id: wsId,
    user_id:      session.user.id,
    is_done:      false,
  }));
  const r = await fetch(`${SB_URL}/rest/v1/todos`, {
    method: 'POST',
    headers: {
      ...api.headers(session.access_token),
      'Prefer': 'return=minimal',
    },
    body: JSON.stringify(rows),
  });
  if (!r.ok) {
    const err = await r.text();
    throw new Error(err);
  }
}

// ── Wire meeting tab ───────────────────────────────────────────────────────────
function wireMeetingTab() {

  // ── Detect when meeting tab is activated ──────────────────────────────────
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.tab === 'meeting') {
        detectMeetingTab(updateMeetingStatusUI);
        populateMeetingWsDropdowns();
      }
    });
  });

  // ── Refresh button ────────────────────────────────────────────────────────
  const refreshBtn = document.getElementById('meeting-refresh-btn');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', () => detectMeetingTab(updateMeetingStatusUI));
  }

  // ── Capture toggle (single button toggles start/stop) ─────────────────────
  const captureBtn  = document.getElementById('meeting-capture-btn');
  const captureIcon = document.getElementById('meeting-capture-icon');
  const captureLabel = document.getElementById('meeting-capture-label');

  if (captureBtn) {
    captureBtn.addEventListener('click', () => {
      if (!meetingCapturing) {
        // Start capture
        if (!meetingTabIdLocal) {
          detectMeetingTab((tab) => {
            if (!tab) { alert('No meeting tab found. Open Google Meet, Zoom, or Teams first.'); return; }
            updateMeetingStatusUI(tab);
            doStartCapture();
          });
        } else {
          doStartCapture();
        }
      } else {
        // Stop capture
        sendToMeetingTab({ type: 'MEETING_STOP_CAPTURE' }, (res) => {
          meetingCapturing = false;
          if (meetingPollInt) { clearInterval(meetingPollInt); meetingPollInt = null; }
          if (captureIcon)  captureIcon.textContent = '▶';
          if (captureLabel) captureLabel.textContent = ' Start Capture';
          captureBtn.classList.remove('btn-danger');

          const dot   = document.getElementById('meeting-platform-dot');
          const label = document.getElementById('meeting-platform-label');
          if (dot)   dot.className = 'meeting-dot detected';
          if (label) label.textContent = 'Stopped — ' + (meetingPlatform || 'Meeting');

          // Update transcript box with final result
          if (res?.transcript) {
            const box = document.getElementById('meeting-transcript-box');
            if (box) { box.textContent = res.transcript; box._transcript = res.transcript; }
          }
          const analyzeBtn = document.getElementById('meeting-analyze-btn');
          if (analyzeBtn) analyzeBtn.disabled = false;
        });
      }
    });
  }

  function doStartCapture() {
    sendToMeetingTab({ type: 'MEETING_START_CAPTURE' }, (res) => {
      if (!res || !res.ok) { alert('Could not start capture. Make sure captions are enabled.'); return; }
      meetingCapturing = true;
      if (captureIcon)  captureIcon.textContent = '⏹';
      if (captureLabel) captureLabel.textContent = ' Stop Capture';
      if (captureBtn)   captureBtn.classList.add('btn-danger');

      const dot   = document.getElementById('meeting-platform-dot');
      const label = document.getElementById('meeting-platform-label');
      if (dot)   dot.className = 'meeting-dot capturing';
      if (label) label.textContent = 'Capturing — ' + (meetingPlatform || 'Meeting');

      if (meetingPollInt) clearInterval(meetingPollInt);
      meetingPollInt = setInterval(pollMeetingTranscript, 1500);
    });
  }

  // ── Clear transcript ──────────────────────────────────────────────────────
  const clearBtn = document.getElementById('meeting-clear-btn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      sendToMeetingTab({ type: 'MEETING_CLEAR' }, () => {
        const box = document.getElementById('meeting-transcript-box');
        if (box) { box.textContent = ''; box._transcript = ''; }
        const wc = document.getElementById('meeting-word-count');
        if (wc) wc.textContent = '0 words';
      });
    });
  }

  // ── Select all tasks ──────────────────────────────────────────────────────
  const selectAllBtn = document.getElementById('meeting-select-all');
  if (selectAllBtn) {
    selectAllBtn.addEventListener('click', () => {
      document.querySelectorAll('#meeting-tasks-list .meeting-task-cb').forEach(cb => {
        cb.checked = true;
        const idx = parseInt(cb.dataset.idx);
        meetingSelectedTasks.add(idx);
        cb.closest('.meeting-task-item').classList.add('selected');
      });
    });
  }

  // ── Analyze (live transcript) ─────────────────────────────────────────────
  const analyzeBtn = document.getElementById('meeting-analyze-btn');
  if (analyzeBtn) {
    analyzeBtn.addEventListener('click', async () => {
      const box = document.getElementById('meeting-transcript-box');
      const transcript = (box?._transcript || box?.textContent || '').trim();
      if (!transcript || transcript.length < 20) {
        alert('No transcript yet. Start capture during a meeting or paste a transcript manually.');
        return;
      }
      const wsId = document.getElementById('meeting-ws-val')?.value || activeWsId;
      analyzeBtn.textContent = '⏳ Analyzing…';
      analyzeBtn.disabled = true;
      const statusEl = document.getElementById('meeting-analyze-status');
      if (statusEl) { statusEl.textContent = 'Calling Gemini AI…'; statusEl.style.display = 'block'; }

      try {
        const data = await callGemini(transcript);
        renderMeetingResults(data);
        if (statusEl) statusEl.style.display = 'none';

        chrome.runtime.sendMessage({
          type: 'MEETING_SAVE',
          data: {
            platform:   meetingPlatform || 'live',
            transcript: transcript.slice(0, 5000),
            tasks:      data.tasks || [],
            decisions:  data.decisions || [],
            blockers:   data.blockers || [],
            summary:    data.summary || '',
            savedAt:    new Date().toISOString(),
          },
        });
      } catch (e) {
        if (statusEl) { statusEl.textContent = 'Error: ' + e.message; statusEl.style.display = 'block'; }
        else alert('AI analysis failed: ' + e.message);
      } finally {
        analyzeBtn.textContent = '⚡ Analyze with AI';
        analyzeBtn.disabled = false;
      }
    });
  }

  // ── Push tasks (live results) ─────────────────────────────────────────────
  const pushBtn = document.getElementById('meeting-push-btn');
  if (pushBtn) {
    pushBtn.addEventListener('click', async () => {
      if (!meetingResults?.tasks) { alert('No results to push.'); return; }
      const wsId = document.getElementById('meeting-ws-val')?.value || activeWsId;
      if (!wsId) { alert('Please select a workspace first.'); return; }
      const selected = meetingResults.tasks.filter((_, i) => meetingSelectedTasks.has(i));
      if (!selected.length) { alert('No tasks selected.'); return; }

      pushBtn.textContent = '⏳ Pushing…';
      pushBtn.disabled = true;
      const statusEl = document.getElementById('meeting-push-status');
      const errEl    = document.getElementById('meeting-push-error');
      if (errEl) errEl.textContent = '';

      try {
        await pushMeetingTasks(wsId, selected);
        if (statusEl) {
          statusEl.textContent = `✓ Pushed ${selected.length} task${selected.length > 1 ? 's' : ''} to Boardly`;
          statusEl.classList.remove('hidden');
          setTimeout(() => statusEl.classList.add('hidden'), 4000);
        }
      } catch (e) {
        if (errEl) errEl.textContent = 'Failed: ' + e.message;
        else alert('Failed: ' + e.message);
      } finally {
        pushBtn.textContent = '✚ Push selected tasks to Boardly';
        pushBtn.disabled = false;
      }
    });
  }

  // ── Manual paste view ─────────────────────────────────────────────────────
  const pasteBtn  = document.getElementById('meeting-paste-btn');
  const manualView = document.getElementById('meeting-manual-view');
  if (pasteBtn && manualView) {
    pasteBtn.addEventListener('click', () => {
      manualView.classList.remove('hidden');
      document.getElementById('meeting-no-platform')?.classList.add('hidden');
      document.getElementById('meeting-on-platform')?.classList.add('hidden');
      populateMeetingWsDropdowns();
    });
  }

  const manualBack = document.getElementById('meeting-manual-back');
  if (manualBack) {
    manualBack.addEventListener('click', () => {
      if (manualView) manualView.classList.add('hidden');
      detectMeetingTab(updateMeetingStatusUI);
    });
  }

  // ── Analyze manual paste ──────────────────────────────────────────────────
  const manualAnalyzeBtn = document.getElementById('meeting-manual-analyze-btn');
  if (manualAnalyzeBtn) {
    manualAnalyzeBtn.addEventListener('click', async () => {
      const textArea = document.getElementById('meeting-manual-text');
      const transcript = (textArea?.value || '').trim();
      if (!transcript || transcript.length < 20) {
        alert('Please paste a transcript first (at least 20 characters).');
        return;
      }
      manualAnalyzeBtn.textContent = '⏳ Analyzing…';
      manualAnalyzeBtn.disabled = true;
      const statusEl = document.getElementById('meeting-manual-status');
      if (statusEl) { statusEl.textContent = 'Calling Gemini AI…'; statusEl.style.display = 'block'; }

      try {
        const data = await callGemini(transcript);
        renderManualResults(data);
        if (statusEl) statusEl.style.display = 'none';

        chrome.runtime.sendMessage({
          type: 'MEETING_SAVE',
          data: {
            platform:   'manual',
            transcript: transcript.slice(0, 5000),
            tasks:      data.tasks || [],
            decisions:  data.decisions || [],
            blockers:   data.blockers || [],
            summary:    data.summary || '',
            savedAt:    new Date().toISOString(),
          },
        });
      } catch (e) {
        if (statusEl) { statusEl.textContent = 'Error: ' + e.message; statusEl.style.display = 'block'; }
        else alert('AI analysis failed: ' + e.message);
      } finally {
        manualAnalyzeBtn.textContent = '⚡ Analyze with AI';
        manualAnalyzeBtn.disabled = false;
      }
    });
  }

  // ── Push manual results ───────────────────────────────────────────────────
  const manualPushBtn = document.getElementById('meeting-manual-push-btn');
  if (manualPushBtn) {
    manualPushBtn.addEventListener('click', async () => {
      if (!meetingManualResults?.tasks) { alert('No results to push.'); return; }
      const wsId = document.getElementById('meeting-manual-ws-val')?.value || activeWsId;
      if (!wsId) { alert('Please select a workspace first.'); return; }
      const selected = meetingManualResults.tasks.filter((_, i) => meetingManualSelected.has(i));
      if (!selected.length) { alert('No tasks selected.'); return; }

      manualPushBtn.textContent = '⏳ Pushing…';
      manualPushBtn.disabled = true;
      const statusEl = document.getElementById('meeting-manual-push-status');

      try {
        await pushMeetingTasks(wsId, selected);
        if (statusEl) {
          statusEl.textContent = `✓ Pushed ${selected.length} task${selected.length > 1 ? 's' : ''}`;
          statusEl.classList.remove('hidden');
          setTimeout(() => statusEl.classList.add('hidden'), 4000);
        }
      } catch (e) {
        alert('Failed: ' + e.message);
      } finally {
        manualPushBtn.textContent = '✚ Push selected tasks';
        manualPushBtn.disabled = false;
      }
    });
  }

  // ── Initial detection ─────────────────────────────────────────────────────
  detectMeetingTab(updateMeetingStatusUI);
}

// ── Populate workspace dropdowns in meeting tab ────────────────────────────────
function populateMeetingWsDropdowns() {
  const items = memberships.map(m => ({ value: m.workspace?.id || m.workspace_id, label: m.workspace?.name || m.workspace_id }));
  buildDropdown('meeting-ws-btn',        'meeting-ws-dd',        'meeting-ws-val',        'meeting-ws-label',        items, 'Select workspace…', () => {});
  buildDropdown('meeting-manual-ws-btn', 'meeting-manual-ws-dd', 'meeting-manual-ws-val', 'meeting-manual-ws-label', items, 'Select workspace…', () => {});
  // Auto-select active workspace
  if (activeWsId && items.length) {
    const current = items.find(i => i.value === activeWsId) || items[0];
    setDropdownVal('meeting-ws-val',        'meeting-ws-label',        current.value, current.label);
    setDropdownVal('meeting-manual-ws-val', 'meeting-manual-ws-label', current.value, current.label);
  }
}
