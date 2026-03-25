// State
let focusState = {
  active: false,
  sessionId: null,
  endTime: null,
  strictMode: false,
  blockedSites: [],
  distractionsCount: 0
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

// Listen for messages from web app and popup
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'START_FOCUS') {
    startFocusSession(msg.payload);
    sendResponse({ ok: true });
  }
  if (msg.type === 'END_FOCUS') {
    endFocusSession(msg.reason || 'completed');
    sendResponse({ ok: true });
  }
  if (msg.type === 'GET_STATE') {
    sendResponse({ focusState });
  }
  if (msg.type === 'LOG_DISTRACTION') {
    focusState.distractionsCount++;
    chrome.storage.local.set({ focusState });
    sendResponse({ ok: true });
  }
  return true; // keep channel open for async
});

// External messages from the Boardly web app (same origin)
chrome.runtime.onMessageExternal.addListener((msg, sender, sendResponse) => {
  // Allow messages from boardly web app
  if (msg.type === 'START_FOCUS') {
    startFocusSession(msg.payload);
    sendResponse({ ok: true });
  }
  if (msg.type === 'END_FOCUS') {
    endFocusSession(msg.reason || 'completed');
    sendResponse({ ok: true });
  }
  if (msg.type === 'GET_STATE') {
    sendResponse({ focusState });
  }
  return true;
});

function startFocusSession(payload) {
  focusState = {
    active: true,
    sessionId: payload.sessionId,
    endTime: payload.endTime,
    strictMode: payload.strictMode || false,
    blockedSites: payload.blockedSites || defaultBlockedSites(),
    distractionsCount: 0,
    taskLabel: payload.taskLabel || null
  };
  chrome.storage.local.set({ focusState });
  updateBlocking(true, focusState.blockedSites);

  // Set alarm for session end
  const msLeft = new Date(focusState.endTime) - Date.now();
  chrome.alarms.create('focusEnd', { delayInMinutes: msLeft / 60000 });

  // Update badge
  chrome.action.setBadgeText({ text: 'ON' });
  chrome.action.setBadgeBackgroundColor({ color: '#1a7a42' });
}

function endFocusSession(reason) {
  updateBlocking(false, []);
  chrome.alarms.clear('focusEnd');
  focusState = { active: false, sessionId: null, endTime: null, strictMode: false, blockedSites: [], distractionsCount: 0 };
  chrome.storage.local.set({ focusState });
  chrome.action.setBadgeText({ text: '' });
}

function defaultBlockedSites() {
  return ['twitter.com','x.com','instagram.com','facebook.com','youtube.com','reddit.com','tiktok.com','netflix.com','twitch.tv'];
}

// Update declarativeNetRequest rules dynamically
async function updateBlocking(enable, sites) {
  // Remove all existing dynamic rules first
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeIds = existing.map(r => r.id);

  if (!enable || sites.length === 0) {
    if (removeIds.length > 0) {
      await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: removeIds });
    }
    return;
  }

  const addRules = sites.map((domain, i) => ({
    id: i + 1,
    priority: 1,
    action: {
      type: 'redirect',
      redirect: { extensionPath: `/blocked.html?blocked=${encodeURIComponent(domain)}` }
    },
    condition: {
      urlFilter: `||${domain}`,
      resourceTypes: ['main_frame']
    }
  }));

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: removeIds,
    addRules
  });
}

// Handle alarm: session ended
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'focusEnd') {
    endFocusSession('completed');
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon48.png',
      title: 'Focus Session Complete!',
      message: 'Great work! Your focus session has ended.',
      priority: 2
    });
  }
});
