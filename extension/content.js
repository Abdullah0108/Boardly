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
    chrome.runtime.sendMessage({ type: 'START_FOCUS', payload: msg.payload })
      .catch(() => {});
  }
  if (msg.type === 'BOARDLY_END_FOCUS') {
    chrome.runtime.sendMessage({ type: 'END_FOCUS', reason: msg.reason || 'completed' })
      .catch(() => {});
  }
  if (msg.type === 'BOARDLY_LOG_DISTRACTION') {
    chrome.runtime.sendMessage({ type: 'LOG_DISTRACTION', domain: msg.domain })
      .catch(() => {});
  }
});

// 3. On load: log distraction attempt if focus is active on this domain
(function() {
  chrome.runtime.sendMessage({ type: 'GET_STATE' }, (response) => {
    if (chrome.runtime.lastError || !response?.focusState?.active) return;
    const domain = location.hostname.replace('www.', '');
    chrome.runtime.sendMessage({ type: 'LOG_DISTRACTION', domain })
      .catch(() => {});
    // Also tell page current state
    window.postMessage({ type: 'BOARDLY_STATE_UPDATE', focusState: response.focusState }, '*');
  });
})();
