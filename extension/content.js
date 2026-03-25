// Boardly Focus Extension — Content Script
// Bridges messages between the Boardly web app and the extension background service worker.

// 1. Announce extension is installed to the page
window.postMessage({ type: 'BOARDLY_EXT_READY', version: '1.0.0' }, '*');

// 2. Listen for messages FROM the web page → forward to background
window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  const msg = event.data;
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'BOARDLY_START_FOCUS') {
    chrome.runtime.sendMessage({ type: 'START_FOCUS', payload: msg.payload }).catch(() => {});
  }
  if (msg.type === 'BOARDLY_END_FOCUS') {
    chrome.runtime.sendMessage({ type: 'END_FOCUS', reason: msg.reason || 'completed' }).catch(() => {});
  }
  if (msg.type === 'BOARDLY_LOG_DISTRACTION') {
    chrome.runtime.sendMessage({ type: 'LOG_DISTRACTION', domain: msg.domain }).catch(() => {});
  }
  // Auto-login: web app sends session when extension is detected
  if (msg.type === 'BOARDLY_AUTH') {
    chrome.runtime.sendMessage({ type: 'BOARDLY_AUTH', user: msg.user, session: msg.session }).catch(() => {});
  }
});

// 3. Listen for messages FROM background → forward to web page (e.g. ext-started session)
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'EXT_START_FOCUS') {
    window.postMessage({ type: 'BOARDLY_EXT_START_FOCUS', payload: msg.payload }, '*');
  }
});

// 4. On load: push current focus state to page so it can sync
(function () {
  chrome.runtime.sendMessage({ type: 'GET_STATE' }, (response) => {
    if (chrome.runtime.lastError || !response) return;
    window.postMessage({ type: 'BOARDLY_STATE_UPDATE', focusState: response.focusState }, '*');
  });
})();
