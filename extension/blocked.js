let focusState = null;
let timerInterval = null;

function updateTimer() {
  if (!focusState || !focusState.endTime) return;
  const remaining = Math.max(0, new Date(focusState.endTime) - Date.now());
  const mins = Math.floor(remaining / 60000);
  const secs = Math.floor((remaining % 60000) / 1000);
  document.getElementById('timer').textContent =
    String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  if (remaining === 0) clearInterval(timerInterval);
}

function breakFocus() {
  if (focusState && focusState.strictMode) return;
  if (confirm('Are you sure you want to break your focus session?')) {
    chrome.runtime.sendMessage({ type: 'END_FOCUS', reason: 'user_break' });
    history.back();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('breakBtn').addEventListener('click', breakFocus);
  document.getElementById('backLink').addEventListener('click', () => history.back());

  chrome.runtime.sendMessage({ type: 'GET_STATE' }, (response) => {
    if (!response) return;
    focusState = response.focusState;

    if (focusState && focusState.taskLabel) {
      const el = document.getElementById('task-label');
      el.textContent = '\uD83D\uDCCB ' + focusState.taskLabel;
      el.style.display = 'block';
    }

    if (focusState && focusState.strictMode) {
      document.getElementById('strict-badge').style.display = 'block';
      const btn = document.getElementById('breakBtn');
      btn.disabled = true;
      btn.title = 'Strict mode is enabled';
    }

    const params = new URL(location.href).searchParams;
    const blocked = params.get('blocked') || 'this site';
    const domainEl = document.getElementById('domain-badge');
    domainEl.textContent = blocked;
    domainEl.style.display = 'block';

    updateTimer();
    timerInterval = setInterval(updateTimer, 1000);
  });
});
