// Boardly Focus Extension — Content Script
// Bridges messages between the Boardly web app and the extension background service worker.

// Guard: returns false if extension context is no longer valid (after reload/update)
function ctxOk() {
  try { return !!chrome.runtime?.id; } catch (e) { return false; }
}

function sendBg(msg) {
  if (!ctxOk()) return;
  try { chrome.runtime.sendMessage(msg).catch(() => {}); } catch (e) {}
}

// 1. Announce extension is installed to the page
window.postMessage({ type: 'BOARDLY_EXT_READY', version: '1.0.0' }, '*');

// 2. Listen for messages FROM the web page → forward to background
window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  const msg = event.data;
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'BOARDLY_START_FOCUS')      sendBg({ type: 'START_FOCUS', payload: msg.payload });
  if (msg.type === 'BOARDLY_END_FOCUS')        sendBg({ type: 'END_FOCUS', reason: msg.reason || 'completed' });
  if (msg.type === 'BOARDLY_LOG_DISTRACTION')  sendBg({ type: 'LOG_DISTRACTION', domain: msg.domain });
  if (msg.type === 'BOARDLY_AUTH')             sendBg({ type: 'BOARDLY_AUTH', user: msg.user, session: msg.session });
});

// 3. Listen for messages FROM background → forward to web page
if (ctxOk()) {
  try {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg.type === 'EXT_START_FOCUS') {
        window.postMessage({ type: 'BOARDLY_EXT_START_FOCUS', payload: msg.payload }, '*');
      }
    });
  } catch (e) {}
}

// 4. On load: push current focus state to page so it can sync
if (ctxOk()) {
  try {
    chrome.runtime.sendMessage({ type: 'GET_STATE' }, (response) => {
      if (chrome.runtime.lastError || !response) return;
      window.postMessage({ type: 'BOARDLY_STATE_UPDATE', focusState: response.focusState }, '*');
    });
  } catch (e) {}
}
