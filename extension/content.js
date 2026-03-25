// Check if current tab is blocked (for strict mode overlay)
(function() {
  chrome.runtime.sendMessage({ type: 'GET_STATE' }, (response) => {
    if (chrome.runtime.lastError) return;
    if (!response || !response.focusState) return;
    const state = response.focusState;
    if (!state.active) return;

    // Log the distraction attempt
    const domain = location.hostname.replace('www.', '');
    chrome.runtime.sendMessage({
      type: 'LOG_DISTRACTION',
      domain: domain
    });
  });
})();
