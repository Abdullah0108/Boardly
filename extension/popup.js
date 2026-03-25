let focusState = null;
let timerInterval = null;
let selectedDuration = 25;
let customSites = [];

// ── Boot ──────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  wireTabs();
  wireStatusTab();
  wireFocusTab();
  wireSitesTab();

  loadConnectionStatus();
  loadSites();
  loadStats();
  loadState();
});

// ── State ─────────────────────────────────────────────────────────────────────
function loadState() {
  chrome.runtime.sendMessage({ type: 'GET_STATE' }, (response) => {
    if (chrome.runtime.lastError) { showIdle(); return; }
    focusState = response?.focusState;
    const isActive = focusState?.active && new Date(focusState.endTime) > new Date();
    if (isActive) showActive(); else showIdle();
  });
}

// ── Connection status ─────────────────────────────────────────────────────────
function loadConnectionStatus() {
  chrome.storage.local.get(['boardlyUser'], (result) => {
    const dot = document.getElementById('conn-dot');
    const label = document.getElementById('conn-label');
    const u = result.boardlyUser;
    if (u) {
      dot.classList.add('connected');
      label.textContent = (u.name || u.email || '').split(/[\s@]/)[0] || 'Connected';
    } else {
      label.textContent = 'Not connected';
    }
  });
}

// ── STATUS tab ────────────────────────────────────────────────────────────────
function showIdle() {
  document.getElementById('status-idle').style.display = 'block';
  document.getElementById('status-active').style.display = 'none';
  document.getElementById('focus-form').style.display = 'block';
  document.getElementById('focus-running').style.display = 'none';
  clearInterval(timerInterval);
  timerInterval = null;
}

function showActive() {
  document.getElementById('status-idle').style.display = 'none';
  document.getElementById('status-active').style.display = 'block';
  document.getElementById('focus-form').style.display = 'none';
  document.getElementById('focus-running').style.display = 'block';

  // Task label
  const taskEl = document.getElementById('s-task');
  if (focusState.taskLabel) {
    taskEl.textContent = '📋 ' + focusState.taskLabel;
    taskEl.style.display = 'inline-flex';
  } else {
    taskEl.style.display = 'none';
  }

  // Strict mode
  const strictBadge = document.getElementById('strict-badge');
  const endBtn = document.getElementById('end-btn');
  if (focusState.strictMode) {
    strictBadge.classList.add('show');
    endBtn.disabled = true;
    endBtn.title = 'Strict mode — cannot end early';
  } else {
    strictBadge.classList.remove('show');
    endBtn.disabled = false;
  }

  document.getElementById('s-total').textContent = (focusState.plannedDuration || 25) + 'm';
  tickTimer();
  timerInterval = setInterval(tickTimer, 1000);
}

function tickTimer() {
  if (!focusState?.endTime) return;
  const remaining = Math.max(0, new Date(focusState.endTime) - Date.now());
  const mins = Math.floor(remaining / 60000);
  const secs = Math.floor((remaining % 60000) / 1000);
  document.getElementById('s-timer').textContent =
    String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');

  const planned = (focusState.plannedDuration || 25) * 60000;
  const elapsed = Math.max(0, Math.round((planned - remaining) / 60000));
  document.getElementById('s-elapsed').textContent = elapsed + 'm';
  document.getElementById('s-blocked').textContent = focusState.distractionsCount || 0;

  if (remaining === 0) { clearInterval(timerInterval); showIdle(); }
}

function wireStatusTab() {
  document.getElementById('end-btn').addEventListener('click', () => {
    if (focusState?.strictMode) return;
    chrome.runtime.sendMessage({ type: 'END_FOCUS', reason: 'user_popup' }, () => {
      focusState = null;
      clearInterval(timerInterval);
      showIdle();
      loadStats();
    });
  });
  document.getElementById('go-focus-btn').addEventListener('click', () => switchTab('focus'));
}

// ── FOCUS tab ─────────────────────────────────────────────────────────────────
function wireFocusTab() {
  // Duration chips
  document.querySelectorAll('.dur-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.dur-chip').forEach(c => c.classList.remove('sel'));
      chip.classList.add('sel');
      selectedDuration = parseInt(chip.dataset.mins);
      document.getElementById('custom-dur').value = '';
    });
  });

  document.getElementById('custom-dur').addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    if (val > 0) {
      document.querySelectorAll('.dur-chip').forEach(c => c.classList.remove('sel'));
      selectedDuration = val;
    }
  });

  document.getElementById('start-btn').addEventListener('click', startSession);
  document.getElementById('focus-go-status').addEventListener('click', () => switchTab('status'));
}

function startSession() {
  const taskLabel = document.getElementById('task-input').value.trim();
  const blockSites = document.getElementById('tog-sites').checked;
  const strictMode = document.getElementById('tog-strict').checked;
  const duration = selectedDuration;
  const endTime = new Date(Date.now() + duration * 60000).toISOString();

  const payload = {
    sessionId: 'ext-' + Date.now(),
    endTime,
    strictMode,
    blockedSites: blockSites ? (customSites.length ? customSites : defaultSites()) : [],
    taskLabel: taskLabel || null,
    plannedDuration: duration,
  };

  document.getElementById('start-btn').disabled = true;
  document.getElementById('focus-note').textContent = 'Starting…';

  chrome.runtime.sendMessage({ type: 'START_FOCUS', payload }, (response) => {
    document.getElementById('start-btn').disabled = false;
    document.getElementById('focus-note').textContent = '';
    if (response?.ok) {
      focusState = { active: true, distractionsCount: 0, ...payload };
      showActive();
      switchTab('status');
      // Notify any open Boardly tab
      notifyWebApp('EXT_START_FOCUS', payload);
    }
  });
}

function notifyWebApp(type, payload) {
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach(tab => {
      if (tab.url?.includes('boardly') || tab.url?.includes('localhost:3000')) {
        chrome.tabs.sendMessage(tab.id, { type, payload }).catch(() => {});
      }
    });
  });
}

// ── SITES tab ─────────────────────────────────────────────────────────────────
function wireSitesTab() {
  document.getElementById('add-site-btn').addEventListener('click', addSite);
  document.getElementById('site-inp').addEventListener('keydown', e => { if (e.key === 'Enter') addSite(); });
  document.getElementById('reset-sites-btn').addEventListener('click', () => {
    if (confirm('Reset to default blocked sites list?')) {
      customSites = defaultSites();
      saveSites();
      renderSites();
    }
  });
}

function loadSites() {
  chrome.runtime.sendMessage({ type: 'GET_SITES' }, (response) => {
    if (chrome.runtime.lastError) return;
    customSites = response?.sites || defaultSites();
    renderSites();
  });
}

function renderSites() {
  const list = document.getElementById('sites-list');
  if (!customSites.length) {
    list.innerHTML = '<div style="color:#5A5A58;font-size:12px;text-align:center;padding:14px 0">No sites added yet</div>';
    return;
  }
  list.innerHTML = customSites.map((s, i) => `
    <div class="site-row">
      <span class="site-name">${s}</span>
      <button class="icon-btn" data-i="${i}" title="Remove">×</button>
    </div>`).join('');
  list.querySelectorAll('.icon-btn').forEach(btn =>
    btn.addEventListener('click', () => removeSite(parseInt(btn.dataset.i)))
  );
}

function addSite() {
  const inp = document.getElementById('site-inp');
  let domain = inp.value.trim().toLowerCase()
    .replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  if (!domain || customSites.includes(domain)) { inp.value = ''; return; }
  customSites.push(domain);
  saveSites();
  renderSites();
  inp.value = '';
}

function removeSite(i) {
  customSites.splice(i, 1);
  saveSites();
  renderSites();
}

function saveSites() {
  chrome.runtime.sendMessage({ type: 'SAVE_SITES', sites: customSites });
}

function defaultSites() {
  return ['twitter.com','x.com','instagram.com','facebook.com','youtube.com',
          'reddit.com','tiktok.com','netflix.com','twitch.tv','discord.com'];
}

// ── STATS tab ─────────────────────────────────────────────────────────────────
function loadStats() {
  chrome.runtime.sendMessage({ type: 'GET_STATS' }, (response) => {
    if (chrome.runtime.lastError) return;
    renderStats(response?.stats || { sessions: [] });
  });
}

function renderStats(stats) {
  const today = new Date().toISOString().slice(0, 10);
  const todaySess = stats.sessions.filter(s => s.date === today);
  const todayMins = todaySess.reduce((a, s) => a + (s.duration || 0), 0);
  const todayBlk  = todaySess.reduce((a, s) => a + (s.distractionsBlocked || 0), 0);

  document.getElementById('st-sess').textContent = todaySess.length;
  document.getElementById('st-time').textContent = fmtMins(todayMins);
  document.getElementById('st-blk').textContent  = todayBlk;

  // All time
  const allSess = stats.sessions.length;
  const allMins = stats.sessions.reduce((a, s) => a + (s.duration || 0), 0);
  document.getElementById('st-all-sess').textContent = allSess;
  document.getElementById('st-all-time').textContent  = fmtMins(allMins);

  // Week chart
  const days = ['Su','Mo','Tu','We','Th','Fr','Sa'];
  const now = new Date();
  const weekData = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now); d.setDate(d.getDate() - i);
    const ds = d.toISOString().slice(0, 10);
    const mins = stats.sessions.filter(s => s.date === ds).reduce((a, s) => a + (s.duration || 0), 0);
    weekData.push({ label: days[d.getDay()], mins, isToday: i === 0 });
  }
  const maxMins = Math.max(...weekData.map(d => d.mins), 1);

  document.getElementById('week-bars').innerHTML = weekData.map(d => {
    const h = Math.max(3, Math.round((d.mins / maxMins) * 32));
    const cls = d.isToday ? 'today' : (d.mins > 0 ? 'has-data' : '');
    return `<div class="day-b"><div class="day-fill ${cls}" style="height:${h}px"></div></div>`;
  }).join('');

  document.getElementById('week-lbls').innerHTML = weekData.map(d =>
    `<div class="day-lbl${d.isToday ? ' today' : ''}">${d.label}</div>`
  ).join('');
}

function fmtMins(m) {
  if (m <= 0) return '0m';
  if (m < 60) return m + 'm';
  return Math.floor(m / 60) + 'h ' + (m % 60) + 'm';
}

// ── Tab switching ─────────────────────────────────────────────────────────────
function wireTabs() {
  document.querySelectorAll('.tab').forEach(tab =>
    tab.addEventListener('click', () => switchTab(tab.dataset.tab))
  );
}

function switchTab(name) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.querySelector(`[data-tab="${name}"]`).classList.add('active');
  document.getElementById(`panel-${name}`).classList.add('active');
  if (name === 'stats') loadStats();
  if (name === 'sites') renderSites();
}
