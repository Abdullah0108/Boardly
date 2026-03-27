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
  const SELECTORS = {
    meet: {
      // 2024 Google Meet caption selectors (multiple fallbacks)
      text: [
        '.nMcdL9b span',
        '.bj4p3b span',
        '[jsname="tgaKEf"] span',
        '.CNusmb span',
        '.iTTPOb .f0n9Jb',
        '.TBMuR .f0n9Jb',
      ],
      speaker: [
        '.zs7s8d',
        '.NWpY1d',
        '[data-sender-id]',
      ],
    },
    zoom: {
      text: [
        '.caption__paragraph',
        '.sharee-container__caption-text',
        '[aria-live="polite"] span',
        '.live-transcription-subtitle',
      ],
      speaker: [
        '.caption__paragraph-name',
        '.live-transcription-speaker-name',
      ],
    },
    teams: {
      text: [
        '.fui-ChatMessage__body span',
        '.ui-chat__message-body',
        '[data-tid="caption-text"]',
        '.transcript-item-text',
        '[class*="caption"] span',
        '[class*="transcript"] span',
      ],
      speaker: [
        '[data-tid="message-author-name"]',
        '.fui-ChatMessage__authorName',
        '[class*="caption-speaker"]',
      ],
    },
  };

  function trySelect(selectors) {
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  function trySelectAll(selectors) {
    for (const sel of selectors) {
      const els = document.querySelectorAll(sel);
      if (els.length) return els;
    }
    return [];
  }

  // ── Caption text extraction ─────────────────────────────────────────────────
  function getCurrentCaption() {
    const sels = SELECTORS[PLATFORM];
    if (!sels) return null;

    const textEls = trySelectAll(sels.text);
    if (!textEls.length) return null;

    let text = '';
    textEls.forEach(el => { text += ' ' + el.textContent.trim(); });
    text = text.trim();
    if (!text) return null;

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
