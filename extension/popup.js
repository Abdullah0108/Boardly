let focusState = null;
let timerInterval = null;

function init() {
  chrome.runtime.sendMessage({ type: 'GET_STATE' }, (response) => {
    if (chrome.runtime.lastError) {
      showIdle();
      return;
    }
    focusState = response?.focusState;
    if (focusState?.active) {
      showActive();
    } else {
      showIdle();
    }
  });
}

function showActive() {
  document.getElementById('focus-active').style.display = 'block';
  document.getElementById('focus-idle').style.display = 'none';

  if (focusState.taskLabel) {
    document.getElementById('popup-task').textContent = '📋 ' + focusState.taskLabel;
  }

  if (focusState.strictMode) {
    document.getElementById('strict-note').style.display = 'block';
    document.getElementById('end-btn').disabled = true;
    document.getElementById('end-btn').style.opacity = '0.4';
  }

  document.getElementById('popup-blocked').textContent = focusState.distractionsCount || 0;

  updateTimer();
  timerInterval = setInterval(updateTimer, 1000);
}

function showIdle() {
  document.getElementById('focus-active').style.display = 'none';
  document.getElementById('focus-idle').style.display = 'block';
}

function updateTimer() {
  if (!focusState?.endTime) return;
  const remaining = Math.max(0, new Date(focusState.endTime) - Date.now());
  const mins = Math.floor(remaining / 60000);
  const secs = Math.floor((remaining % 60000) / 1000);
  document.getElementById('popup-timer').textContent =
    String(mins).padStart(2,'0') + ':' + String(secs).padStart(2,'0');

  // Elapsed
  const startTime = new Date(focusState.endTime) - (focusState.plannedDuration || 25) * 60000;
  const elapsed = Math.floor((Date.now() - startTime) / 60000);
  document.getElementById('popup-elapsed').textContent = elapsed + 'm';
}

function endSession() {
  if (focusState?.strictMode) return;
  chrome.runtime.sendMessage({ type: 'END_FOCUS', reason: 'user_popup' });
  showIdle();
  clearInterval(timerInterval);
}

function openBoardly() {
  chrome.tabs.create({ url: 'https://boardly-beta.vercel.app/app' });
}

// Wire up buttons via event listeners (no inline onclick — CSP requires this)
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('end-btn').addEventListener('click', endSession);
  document.getElementById('open-btn').addEventListener('click', openBoardly);
  init();
});
