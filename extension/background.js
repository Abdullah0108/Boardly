// ── State ─────────────────────────────────────────────────────────────────────
let meetingTabId = null; // tracks the active meeting tab

let focusState = {
  active: false,
  sessionId: null,
  endTime: null,
  strictMode: false,
  blockedSites: [],
  distractionsCount: 0,
  plannedDuration: 25,
  taskLabel: null,
};

// Restore state on install AND on service worker wake-up
function restoreState() {
  chrome.storage.local.get(['focusState'], (result) => {
    if (result.focusState) {
      focusState = result.focusState;
      if (focusState.active && new Date(focusState.endTime) > new Date()) {
        updateBlocking(true, focusState.blockedSites);
        chrome.action.setBadgeText({ text: 'ON' });
        chrome.action.setBadgeBackgroundColor({ color: '#1a7a42' });
      } else if (focusState.active) {
        endFocusSession('completed');
      }
    }
  });
}

chrome.runtime.onInstalled.addListener(restoreState);
chrome.runtime.onStartup.addListener(restoreState);

// ── Messages ──────────────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // Screenshot capture (called from popup since popup loses activeTab context)
  if (msg.type === 'CAPTURE_TAB') {
    chrome.tabs.captureVisibleTab(null, { format: 'png', quality: 95 }, (dataUrl) => {
      if (chrome.runtime.lastError) {
        sendResponse({ error: chrome.runtime.lastError.message });
      } else {
        sendResponse({ dataUrl });
      }
    });
    return true;
  }
  if (msg.type === 'START_FOCUS') {
    startFocusSession(msg.payload);
    sendResponse({ ok: true });
  }
  else if (msg.type === 'END_FOCUS') {
    endFocusSession(msg.reason || 'completed');
    sendResponse({ ok: true });
  }
  else if (msg.type === 'GET_STATE') {
    sendResponse({ focusState });
  }
  else if (msg.type === 'LOG_DISTRACTION') {
    focusState.distractionsCount = (focusState.distractionsCount || 0) + 1;
    chrome.storage.local.set({ focusState });
    sendResponse({ ok: true });
  }
  else if (msg.type === 'GET_SITES') {
    chrome.storage.local.get(['customSites'], (result) => {
      sendResponse({ sites: result.customSites || defaultBlockedSites() });
    });
    return true; // async
  }
  else if (msg.type === 'SAVE_SITES') {
    chrome.storage.local.set({ customSites: msg.sites });
    sendResponse({ ok: true });
  }
  else if (msg.type === 'GET_STATS') {
    chrome.storage.local.get(['focusStats'], (result) => {
      sendResponse({ stats: result.focusStats || { sessions: [] } });
    });
    return true; // async
  }
  // ── Tab screenshot capture (background survives popup close) ──────────────
  else if (msg.type === 'CAPTURE_TAB') {
    // Find the last focused non-popup window and capture it
    chrome.windows.getLastFocused({ populate: true }, (win) => {
      if (!win) { sendResponse({ error: 'no_window' }); return; }
      const activeTab = win.tabs?.find(t => t.active);
      if (!activeTab) { sendResponse({ error: 'no_tab' }); return; }
      chrome.tabs.captureVisibleTab(win.id, { format: 'png', quality: 90 }, (dataUrl) => {
        if (chrome.runtime.lastError || !dataUrl) {
          sendResponse({ error: chrome.runtime.lastError?.message || 'capture_failed' });
        } else {
          sendResponse({ dataUrl });
        }
      });
    });
    return true; // async
  }
  // ── Meeting Intelligence ───────────────────────────────────────────────────
  else if (msg.type === 'MEETING_TAB_ACTIVE') {
    // Content script on a meeting page announced itself
    meetingTabId = sender.tab?.id || null;
    sendResponse({ ok: true });
  }
  else if (msg.type === 'MEETING_RELAY') {
    // Popup asks background to relay a message to the active meeting tab
    const tabId = msg.tabId || meetingTabId;
    if (!tabId) { sendResponse({ error: 'no_meeting_tab' }); return true; }
    chrome.tabs.sendMessage(tabId, msg.payload, (res) => {
      if (chrome.runtime.lastError) {
        sendResponse({ error: chrome.runtime.lastError.message });
      } else {
        sendResponse(res);
      }
    });
    return true;
  }
  else if (msg.type === 'MEETING_SAVE') {
    // Save a processed meeting to storage for history
    chrome.storage.local.get(['meetingHistory'], (result) => {
      const history = result.meetingHistory || [];
      history.unshift({ ...msg.data, id: Date.now() });
      if (history.length > 50) history.length = 50;
      chrome.storage.local.set({ meetingHistory: history });
      sendResponse({ ok: true });
    });
    return true;
  }
  else if (msg.type === 'MEETING_GET_HISTORY') {
    chrome.storage.local.get(['meetingHistory'], (result) => {
      sendResponse({ history: result.meetingHistory || [] });
    });
    return true;
  }
  else if (msg.type === 'BOARDLY_AUTH') {
    // Auto-login: store full auth session from web app
    if (msg.session?.access_token && msg.user) {
      chrome.storage.local.set({
        boardlyUser: msg.user,
        boardlyAuth: {
          access_token: msg.session.access_token,
          refresh_token: msg.session.refresh_token,
          user: msg.user,
          workspace_id: msg.session.workspace_id || null,
        }
      });
    } else if (msg.user) {
      chrome.storage.local.set({ boardlyUser: msg.user });
    }
    sendResponse({ ok: true });
  }
  return true; // keep channel open
});

// External messages from the Boardly web app (via content script)
chrome.runtime.onMessageExternal.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'START_FOCUS') { startFocusSession(msg.payload); sendResponse({ ok: true }); }
  if (msg.type === 'END_FOCUS')   { endFocusSession(msg.reason || 'completed'); sendResponse({ ok: true }); }
  if (msg.type === 'GET_STATE')   { sendResponse({ focusState }); }
  return true;
});

// ── Focus session lifecycle ───────────────────────────────────────────────────
function startFocusSession(payload) {
  focusState = {
    active: true,
    sessionId: payload.sessionId,
    endTime: payload.endTime,
    strictMode: payload.strictMode || false,
    blockedSites: payload.blockedSites?.length ? payload.blockedSites : defaultBlockedSites(),
    distractionsCount: 0,
    plannedDuration: payload.plannedDuration || 25,
    taskLabel: payload.taskLabel || null,
    startedAt: new Date().toISOString(),
  };
  chrome.storage.local.set({ focusState });
  updateBlocking(true, focusState.blockedSites);

  const msLeft = new Date(focusState.endTime) - Date.now();
  chrome.alarms.create('focusEnd', { delayInMinutes: msLeft / 60000 });

  chrome.action.setBadgeText({ text: 'ON' });
  chrome.action.setBadgeBackgroundColor({ color: '#1a7a42' });
}

function endFocusSession(reason) {
  // Save stats before clearing state
  if (focusState.active) {
    saveSessionStats(focusState, reason);
  }

  updateBlocking(false, []);
  chrome.alarms.clear('focusEnd');
  focusState = {
    active: false, sessionId: null, endTime: null,
    strictMode: false, blockedSites: [], distractionsCount: 0,
    plannedDuration: 25, taskLabel: null,
  };
  chrome.storage.local.set({ focusState });
  chrome.action.setBadgeText({ text: '' });
}

function saveSessionStats(state, reason) {
  chrome.storage.local.get(['focusStats'], (result) => {
    const stats = result.focusStats || { sessions: [] };
    stats.sessions.push({
      date: new Date().toISOString().slice(0, 10),
      duration: state.plannedDuration || 25,
      distractionsBlocked: state.distractionsCount || 0,
      completedAt: new Date().toISOString(),
      reason,
    });
    // Keep last 365 sessions max
    if (stats.sessions.length > 365) stats.sessions = stats.sessions.slice(-365);
    chrome.storage.local.set({ focusStats: stats });
  });
}

function defaultBlockedSites() {
  return ['twitter.com','x.com','instagram.com','facebook.com','youtube.com',
          'reddit.com','tiktok.com','netflix.com','twitch.tv','discord.com'];
}

// ── Blocking rules ────────────────────────────────────────────────────────────
async function updateBlocking(enable, sites) {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeIds = existing.map(r => r.id);

  if (!enable || !sites.length) {
    if (removeIds.length) await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: removeIds });
    return;
  }

  const addRules = sites.map((domain, i) => ({
    id: i + 1,
    priority: 1,
    action: {
      type: 'redirect',
      redirect: { extensionPath: `/blocked.html?blocked=${encodeURIComponent(domain)}` }
    },
    condition: { urlFilter: `||${domain}`, resourceTypes: ['main_frame'] }
  }));

  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: removeIds, addRules });
}

// ── Alarm: session ended ──────────────────────────────────────────────────────
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'focusEnd') {
    endFocusSession('completed');
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon48.png',
      title: '🎯 Focus Session Complete!',
      message: 'Great work! Your focus session has ended. Take a short break.',
      priority: 2
    });
  }
});
