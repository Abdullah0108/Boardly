// ─────────────────────────────────────────────────────────────────────────────
// Boardly Meeting Intelligence — Caption Capture Content Script
// Runs on: Google Meet, Zoom, Microsoft Teams
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  'use strict';

  // ── Platform detection ──────────────────────────────────────────────────────
  const host = location.hostname;
  const PLATFORM =
    host.includes('meet.google.com') ? 'meet' :
    host.includes('zoom.us')         ? 'zoom' :
    host.includes('teams.microsoft') ? 'teams' :
    host.includes('teams.live.com')  ? 'teams' : null;

  if (!PLATFORM) return;

  // ── State ───────────────────────────────────────────────────────────────────
  let capturing   = false;
  let transcript  = [];          // [{ speaker, text, ts }]
  let lastText    = '';
  let observer    = null;
  let pollTimer   = null;

  // ── Caption selectors per platform ─────────────────────────────────────────
  // Google Meet uses obfuscated class names that change — use multiple strategies
  const SELECTORS = {
    meet: {
      text: [
        // 2025 selectors (most specific first)
        '[jsname="tgaKEf"]',
        '[data-message-text]',
        '.nMcdL9b',
        '.bj4p3b',
        '.CNusmb',
        '.iTTPOb',
        // ARIA-based fallbacks (most robust)
        '[aria-live="polite"]',
        '[aria-live="assertive"]',
        // Generic last resort
        '[jscontroller] [aria-live]',
      ],
      speaker: [
        '.zs7s8d', '.NWpY1d', '[data-sender-id]',
        '[jsname="r4nke"]', '.cS7aqe',
      ],
    },
    zoom: {
      text: [
        '.caption__paragraph',
        '.sharee-container__caption-text',
        '.live-transcription-subtitle',
        '[aria-live="polite"]',
        '[aria-live="assertive"]',
        '.zm-caption-container',
        '[class*="caption"]',
      ],
      speaker: [
        '.caption__paragraph-name',
        '.live-transcription-speaker-name',
        '[class*="speaker"]',
      ],
    },
    teams: {
      text: [
        '[data-tid="caption-text"]',
        '.transcript-item-text',
        '.fui-ChatMessage__body',
        '[aria-live="polite"]',
        '[aria-live="assertive"]',
        '[class*="caption"]',
        '[class*="transcript"]',
      ],
      speaker: [
        '[data-tid="message-author-name"]',
        '.fui-ChatMessage__authorName',
        '[class*="caption-speaker"]',
        '[class*="speaker-name"]',
      ],
    },
  };

  function trySelect(selectors) {
    for (const sel of selectors) {
      try {
        const el = document.querySelector(sel);
        if (el && el.textContent.trim()) return el;
      } catch (e) {}
    }
    return null;
  }

  function trySelectAll(selectors) {
    for (const sel of selectors) {
      try {
        const els = document.querySelectorAll(sel);
        if (els.length) {
          // Filter to only elements with actual text content
          const filtered = [...els].filter(el => el.textContent.trim().length > 0);
          if (filtered.length) return filtered;
        }
      } catch (e) {}
    }
    return [];
  }

  // ── Caption text extraction ─────────────────────────────────────────────────
  function getCurrentCaption() {
    const sels = SELECTORS[PLATFORM];
    if (!sels) return null;

    const textEls = trySelectAll(sels.text);
    if (!textEls.length) return null;

    // Use the element with the most text content (most likely the caption)
    let best = textEls[0];
    textEls.forEach(el => {
      if (el.textContent.trim().length > best.textContent.trim().length) best = el;
    });

    const text = best.textContent.trim();
    if (!text || text.length < 2) return null;

    const speakerEl = trySelect(sels.speaker);
    const speaker = speakerEl ? speakerEl.textContent.trim() : '';

    return { speaker, text };
  }

  // ── Accumulate transcript ───────────────────────────────────────────────────
  function processCaption(cap) {
    if (!cap || !cap.text || cap.text === lastText) return;
    const newText = cap.text;

    // Only append if text changed meaningfully (not just cursor changes)
    if (newText.length < 3) return;
    if (lastText && newText.startsWith(lastText.slice(0, 20))) {
      // Update last entry instead of appending (in-progress utterance)
      if (transcript.length > 0) {
        transcript[transcript.length - 1].text = newText;
        transcript[transcript.length - 1].ts = Date.now();
      }
    } else {
      // New utterance
      transcript.push({
        speaker: cap.speaker || 'Speaker',
        text: newText,
        ts: Date.now(),
      });
    }
    lastText = newText;
    saveTranscript();
  }

  // ── Save to extension storage ───────────────────────────────────────────────
  function saveTranscript() {
    const flat = buildFlatTranscript();
    try {
      chrome.storage.session.set({
        meetingTranscript: flat,
        meetingPlatform: PLATFORM,
        meetingUrl: location.href,
        meetingCapturing: capturing,
        meetingWordCount: flat.split(/\s+/).filter(Boolean).length,
        meetingUpdatedAt: Date.now(),
      });
    } catch (e) {}
  }

  function buildFlatTranscript() {
    return transcript
      .map(e => e.speaker ? `${e.speaker}: ${e.text}` : e.text)
      .join('\n');
  }

  // ── Observer setup ──────────────────────────────────────────────────────────
  function startObserver() {
    if (observer) observer.disconnect();

    observer = new MutationObserver(() => {
      if (!capturing) return;
      const cap = getCurrentCaption();
      if (cap) processCaption(cap);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    // Also poll every 800ms as fallback (some platforms use canvas/shadow DOM)
    pollTimer = setInterval(() => {
      if (!capturing) return;
      const cap = getCurrentCaption();
      if (cap) processCaption(cap);
    }, 800);
  }

  function stopObserver() {
    if (observer) { observer.disconnect(); observer = null; }
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  // ── Message handler ─────────────────────────────────────────────────────────
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || !msg.type) return;

    switch (msg.type) {
      case 'MEETING_DETECT':
        sendResponse({
          platform: PLATFORM,
          url: location.href,
          title: document.title,
          capturing,
          wordCount: buildFlatTranscript().split(/\s+/).filter(Boolean).length,
        });
        return true;

      case 'MEETING_START_CAPTURE':
        capturing = true;
        transcript = [];
        lastText = '';
        startObserver();
        saveTranscript();
        sendResponse({ ok: true });
        return true;

      case 'MEETING_STOP_CAPTURE':
        capturing = false;
        stopObserver();
        saveTranscript();
        sendResponse({ ok: true, transcript: buildFlatTranscript() });
        return true;

      case 'MEETING_GET_TRANSCRIPT':
        sendResponse({
          transcript: buildFlatTranscript(),
          platform: PLATFORM,
          capturing,
          wordCount: buildFlatTranscript().split(/\s+/).filter(Boolean).length,
        });
        return true;

      case 'MEETING_CLEAR':
        transcript = [];
        lastText = '';
        saveTranscript();
        sendResponse({ ok: true });
        return true;
    }
  });

  // ── Announce presence to popup ──────────────────────────────────────────────
  try {
    chrome.runtime.sendMessage({
      type: 'MEETING_TAB_ACTIVE',
      platform: PLATFORM,
      url: location.href,
      title: document.title,
    }).catch(() => {});
  } catch (e) {}

  // Restore capturing state if page was refreshed mid-session
  try {
    chrome.storage.session.get(['meetingCapturing'], (res) => {
      if (res.meetingCapturing) {
        capturing = true;
        startObserver();
      }
    });
  } catch (e) {}

})();
