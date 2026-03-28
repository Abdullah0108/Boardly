'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { IconTarget, IconFlame, IconShield, IconCheckSquare, IconTimer } from '@/components/icons';

/* ─────────────────────────────────────────────────────────────
   Constants
───────────────────────────────────────────────────────────── */
const MOTIVATIONAL_PHRASES = [
  'Deep work is your superpower.',
  'Every minute counts.',
  "You're building something great.",
  'Stay locked in.',
  'The best time to focus is now.',
  'Progress over perfection.',
];

const DEFAULT_BLOCKED_SITES = [
  'twitter.com', 'x.com', 'instagram.com', 'facebook.com',
  'youtube.com', 'reddit.com', 'tiktok.com', 'netflix.com', 'twitch.tv',
];

/* ─────────────────────────────────────────────────────────────
   Confetti CSS injection (once)
───────────────────────────────────────────────────────────── */
function injectConfettiStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('focus-confetti-styles')) return;
  const style = document.createElement('style');
  style.id = 'focus-confetti-styles';
  style.textContent = `
    @keyframes focus-confetti-fall {
      0%   { transform: translateY(-20px) rotate(0deg); opacity: 1; }
      100% { transform: translateY(110vh) rotate(720deg); opacity: 0; }
    }
    @keyframes focus-ring-progress {
      from { stroke-dashoffset: var(--dash-start); }
      to   { stroke-dashoffset: var(--dash-end); }
    }
    @keyframes focus-pulse-dot {
      0%, 100% { opacity: 1; transform: scale(1); }
      50%       { opacity: .5; transform: scale(1.4); }
    }
    @keyframes focus-fade-in {
      from { opacity: 0; transform: translateY(8px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    .focus-confetti-piece {
      position: fixed;
      width: 10px;
      height: 10px;
      border-radius: 2px;
      animation: focus-confetti-fall linear forwards;
      pointer-events: none;
      z-index: 10001;
    }
  `;
  document.head.appendChild(style);
}

/* ─────────────────────────────────────────────────────────────
   Progress Ring SVG
───────────────────────────────────────────────────────────── */
function ProgressRing({ progress, size = 200, strokeWidth = 10 }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - progress * circumference;

  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
      {/* Track */}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="rgba(255,255,255,0.08)"
        strokeWidth={strokeWidth}
      />
      {/* Progress */}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="#ffffff"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        style={{ transition: 'stroke-dashoffset 1s linear' }}
      />
    </svg>
  );
}

/* ─────────────────────────────────────────────────────────────
   Blocked Sites Settings Panel
───────────────────────────────────────────────────────────── */
function BlockedSitesPanel({ sites, onChange }) {
  const [newDomain, setNewDomain] = useState('');

  const addDomain = () => {
    const trimmed = newDomain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, '');
    if (!trimmed || sites.includes(trimmed)) return;
    onChange([...sites, trimmed]);
    setNewDomain('');
  };

  const removeDomain = (domain) => {
    onChange(sites.filter((s) => s !== domain));
  };

  return (
    <div style={{
      marginTop: 16,
      padding: '14px 16px',
      background: 'var(--surface2)',
      border: '1px solid var(--border)',
      borderRadius: 10,
      animation: 'focus-fade-in .2s ease',
    }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)', marginBottom: 10 }}>
        Blocked Sites
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {sites.map((s) => (
          <span key={s} style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            padding: '3px 8px', borderRadius: 20,
            background: 'var(--surface3)', border: '1px solid var(--border)',
            fontSize: 11, color: 'var(--text)',
          }}>
            {s}
            <button
              onClick={() => removeDomain(s)}
              style={{
                background: 'none', border: 'none', cursor: 'pointer',
                color: 'var(--text3)', padding: 0, lineHeight: 1,
                display: 'flex', alignItems: 'center',
              }}
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </span>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6 }}>
        <input
          value={newDomain}
          onChange={(e) => setNewDomain(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addDomain()}
          placeholder="Add domain (e.g. notion.so)"
          style={{
            flex: 1, padding: '6px 10px', borderRadius: 7,
            border: '1px solid var(--border)', background: 'var(--surface)',
            color: 'var(--text)', fontSize: 12, outline: 'none',
          }}
        />
        <button
          onClick={addDomain}
          style={{
            padding: '6px 12px', borderRadius: 7,
            background: 'var(--surface3)', border: '1px solid var(--border)',
            color: 'var(--text)', fontSize: 12, cursor: 'pointer', fontWeight: 500,
          }}
        >
          Add
        </button>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   STEP 1: Pre-Focus Modal
───────────────────────────────────────────────────────────── */
function PreFocusModal({ user, workspaceId, tickets, onStart, onClose }) {
  const [duration, setDuration]           = useState(25);
  const [customDuration, setCustomDuration] = useState('');
  const [durationMode, setDurationMode]   = useState('25'); // '25' | '50' | 'custom'
  const [taskId, setTaskId]               = useState('');
  const [blockSites, setBlockSites]       = useState(true);
  const [silenceNotifs, setSilenceNotifs] = useState(true);
  const [strictMode, setStrictMode]       = useState(false);
  const [showSites, setShowSites]         = useState(false);
  const [blockedSites, setBlockedSites]   = useState(DEFAULT_BLOCKED_SITES);
  const [blockApps, setBlockApps]         = useState(false);
  const [blockedApps, setBlockedApps]     = useState(['discord.exe', 'spotify.exe', 'steam.exe']);
  const [showApps, setShowApps]           = useState(false);
  const [newApp, setNewApp]               = useState('');
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [loading, setLoading]             = useState(false);

  // Load saved settings
  useEffect(() => {
    if (!user || !workspaceId) return;
    supabase
      .from('focus_settings')
      .select('*')
      .eq('user_id', user.id)
      .eq('workspace_id', workspaceId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setBlockedSites(data.blocked_sites || DEFAULT_BLOCKED_SITES);
          setDuration(data.default_duration || 25);
          setStrictMode(data.strict_mode_default || false);
          const d = data.default_duration || 25;
          if (d === 25) setDurationMode('25');
          else if (d === 50) setDurationMode('50');
          else { setDurationMode('custom'); setCustomDuration(String(d)); }
        }
        setSettingsLoaded(true);
      });
  }, [user, workspaceId]);

  const handleDurationMode = (mode) => {
    setDurationMode(mode);
    if (mode === '25') setDuration(25);
    else if (mode === '50') setDuration(50);
  };

  const effectiveDuration = durationMode === 'custom'
    ? (parseInt(customDuration, 10) || 25)
    : duration;

  const selectedTicket = tickets.find((t) => t.id === taskId);

  const handleStart = async () => {
    setLoading(true);
    // Request notification permission
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await Notification.requestPermission().catch(() => {});
    }

    // Upsert focus settings
    await supabase.from('focus_settings').upsert({
      user_id: user.id,
      workspace_id: workspaceId,
      blocked_sites: blockedSites,
      default_duration: effectiveDuration,
      strict_mode_default: strictMode,
    }, { onConflict: 'user_id,workspace_id' });

    // Insert focus session
    const { data: session, error } = await supabase
      .from('focus_sessions')
      .insert({
        user_id: user.id,
        workspace_id: workspaceId,
        planned_duration: effectiveDuration,
        task_label: selectedTicket?.title || null,
        strict_mode: strictMode,
        block_sites: blockSites,
        block_apps: false,
        silence_notifications: silenceNotifs,
        status: 'active',
      })
      .select()
      .single();

    if (error) {
      console.error('[FocusMode] insert error', error);
      setLoading(false);
      return;
    }

    const endTime = new Date(Date.now() + effectiveDuration * 60 * 1000).toISOString();

    // Broadcast focus started (for desktop agent + teammates)
    supabase.channel('focus:' + workspaceId).send({
      type: 'broadcast',
      event: 'focus_started',
      payload: {
        user_id: user.id,
        session_id: session.id,
        endTime,
        end_time: endTime,
        strictMode,
        strict_mode: strictMode,
        blocked_sites: blockSites ? blockedSites : [],
        blockedApps: blockApps ? blockedApps : [],
        silenceNotifications: silenceNotifs,
        silence_notifications: silenceNotifs,
        task_label: selectedTicket?.title || null,
        taskLabel: selectedTicket?.title || null,
        planned_duration: effectiveDuration,
        plannedDuration: effectiveDuration,
        sessionId: session.id,
      },
    }).catch(() => {});

    // Tell the Chrome extension directly via content script bridge
    if (typeof window !== 'undefined') {
      window.postMessage({
        type: 'BOARDLY_START_FOCUS',
        payload: {
          sessionId: session.id,
          endTime,
          strictMode,
          blockedSites: blockSites ? blockedSites : [],
          blockedApps: blockApps ? blockedApps : [],
          taskLabel: selectedTicket?.title || null,
          plannedDuration: effectiveDuration,
        }
      }, '*');
    }

    setLoading(false);
    onStart(session);
  };

  const toggleStyle = (active) => ({
    width: 34, height: 20, borderRadius: 20, border: 'none', cursor: 'pointer',
    background: active ? '#22c55e' : 'var(--surface3)',
    transition: 'background .2s',
    position: 'relative',
    flexShrink: 0,
  });

  const thumbStyle = (active) => ({
    position: 'absolute',
    top: 3, left: active ? 17 : 3,
    width: 14, height: 14, borderRadius: '50%',
    background: '#fff',
    transition: 'left .2s',
    boxShadow: '0 1px 3px rgba(0,0,0,.3)',
  });

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9998,
      background: 'rgba(0,0,0,0.55)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      backdropFilter: 'blur(4px)',
    }}>
      <div style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 16,
        padding: '28px 28px 24px',
        width: '100%', maxWidth: 440,
        maxHeight: '90vh', overflowY: 'auto',
        boxShadow: '0 24px 60px rgba(0,0,0,.25)',
        animation: 'focus-fade-in .2s ease',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 22 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: 'var(--accent)', opacity: .9,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <circle cx="12" cy="12" r="3" fill="#fff" stroke="none" />
              <line x1="12" y1="2" x2="12" y2="5" />
              <line x1="12" y1="19" x2="12" y2="22" />
              <line x1="2" y1="12" x2="5" y2="12" />
              <line x1="19" y1="12" x2="22" y2="12" />
            </svg>
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>Start Focus Session</div>
            <div style={{ fontSize: 12, color: 'var(--text3)' }}>Block distractions. Get things done.</div>
          </div>
        </div>

        {/* Duration Picker */}
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text2)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '.05em' }}>
            Duration
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {[['25', '25 min'], ['50', '50 min']].map(([val, label]) => (
              <button
                key={val}
                onClick={() => handleDurationMode(val)}
                style={{
                  padding: '7px 16px', borderRadius: 20, border: '1.5px solid',
                  borderColor: durationMode === val ? 'var(--accent)' : 'var(--border)',
                  background: durationMode === val ? 'var(--accent)' : 'var(--surface2)',
                  color: durationMode === val ? '#fff' : 'var(--text)',
                  fontSize: 13, fontWeight: 500, cursor: 'pointer',
                  transition: 'all .15s',
                }}
              >
                {label}
              </button>
            ))}
            <button
              onClick={() => setDurationMode('custom')}
              style={{
                padding: '7px 14px', borderRadius: 20, border: '1.5px solid',
                borderColor: durationMode === 'custom' ? 'var(--accent)' : 'var(--border)',
                background: durationMode === 'custom' ? 'var(--accent)' : 'var(--surface2)',
                color: durationMode === 'custom' ? '#fff' : 'var(--text)',
                fontSize: 13, fontWeight: 500, cursor: 'pointer',
                transition: 'all .15s',
              }}
            >
              Custom
            </button>
            {durationMode === 'custom' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="number"
                  min="1" max="480"
                  value={customDuration}
                  onChange={(e) => setCustomDuration(e.target.value)}
                  placeholder="min"
                  style={{
                    width: 60, padding: '6px 8px', borderRadius: 8,
                    border: '1px solid var(--border)', background: 'var(--surface2)',
                    color: 'var(--text)', fontSize: 13, outline: 'none',
                  }}
                />
                <span style={{ fontSize: 12, color: 'var(--text3)' }}>min</span>
              </div>
            )}
          </div>
        </div>

        {/* Task selector */}
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text2)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '.05em' }}>
            Task (optional)
          </div>
          <select
            value={taskId}
            onChange={(e) => setTaskId(e.target.value)}
            style={{
              width: '100%', padding: '8px 10px', borderRadius: 8,
              border: '1px solid var(--border)', background: 'var(--surface2)',
              color: 'var(--text)', fontSize: 13, outline: 'none', cursor: 'pointer',
            }}
          >
            <option value="">No specific task</option>
            {tickets.map((t) => (
              <option key={t.id} value={t.id}>{t.title}</option>
            ))}
          </select>
        </div>

        {/* Toggles */}
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text2)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '.05em' }}>
            Options
          </div>

          {[
            {
              label: 'Block distracting websites',
              sub: blockedSites.slice(0, 3).join(', ') + (blockedSites.length > 3 ? '…' : ''),
              value: blockSites,
              set: setBlockSites,
            },
            {
              label: 'Silence notifications',
              sub: 'Request notification suppression',
              value: silenceNotifs,
              set: setSilenceNotifs,
            },
            {
              label: 'Strict mode',
              sub: 'Cannot exit early without a reason',
              value: strictMode,
              set: setStrictMode,
            },
          ].map(({ label, sub, value, set }) => (
            <div key={label} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '9px 0', borderBottom: '1px solid var(--border)',
            }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{label}</div>
                {sub && <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 1 }}>{sub}</div>}
              </div>
              <button
                onClick={() => set((v) => !v)}
                style={toggleStyle(value)}
                aria-label={label}
              >
                <div style={thumbStyle(value)} />
              </button>
            </div>
          ))}
        </div>

        {/* Edit blocked sites */}
        <button
          onClick={() => setShowSites((v) => !v)}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'var(--accent)', fontSize: 12, fontWeight: 500, padding: 0,
            marginBottom: 4,
          }}
        >
          {showSites ? 'Hide blocked sites list' : 'Edit blocked sites list'}
        </button>
        {showSites && (
          <BlockedSitesPanel sites={blockedSites} onChange={setBlockedSites} />
        )}

        {/* Block desktop apps (requires Boardly desktop app) */}
        <div style={{ marginTop: 16, padding: '14px 16px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>Block desktop apps</div>
              <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 1 }}>Requires Boardly desktop app running</div>
            </div>
            <button onClick={() => setBlockApps((v) => !v)} style={toggleStyle(blockApps)} aria-label="Block desktop apps">
              <div style={thumbStyle(blockApps)} />
            </button>
          </div>

          {blockApps && (
            <div style={{ marginTop: 12 }}>
              {blockedApps.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                  {blockedApps.map((a) => (
                    <span key={a} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 20, background: 'var(--surface3)', border: '1px solid var(--border)', fontSize: 11, color: 'var(--text)', fontFamily: 'var(--mono)' }}>
                      {a}
                      <button onClick={() => setBlockedApps((prev) => prev.filter((x) => x !== a))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text3)', padding: 0, lineHeight: 1, display: 'flex', alignItems: 'center' }}>
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                      </button>
                    </span>
                  ))}
                </div>
              )}
              {/* Type input row */}
              <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                <input
                  value={newApp}
                  onChange={(e) => setNewApp(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    let val = newApp.trim().toLowerCase();
                    if (!val) return;
                    if (!val.endsWith('.exe')) val += '.exe';
                    if (!blockedApps.includes(val)) setBlockedApps((prev) => [...prev, val]);
                    setNewApp('');
                  }}
                  placeholder="e.g. discord.exe"
                  style={{ flex: 1, padding: '6px 10px', borderRadius: 7, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 12, outline: 'none', fontFamily: 'var(--mono)' }}
                />
                <button
                  onClick={() => {
                    let val = newApp.trim().toLowerCase();
                    if (!val) return;
                    if (!val.endsWith('.exe')) val += '.exe';
                    if (!blockedApps.includes(val)) setBlockedApps((prev) => [...prev, val]);
                    setNewApp('');
                  }}
                  style={{ padding: '6px 12px', borderRadius: 7, background: 'var(--surface3)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: 12, cursor: 'pointer', fontWeight: 500 }}
                >
                  Add
                </button>
              </div>
              {/* Browse button — picks .exe files via OS file dialog */}
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 7, border: '1px solid var(--border)', background: 'var(--surface3)', color: 'var(--text)', fontSize: 12, cursor: 'pointer', fontWeight: 500 }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
                Browse .exe
                <input
                  type="file"
                  accept=".exe,application/x-msdownload"
                  multiple
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    const names = files.map((f) => f.name.toLowerCase()).filter(Boolean);
                    setBlockedApps((prev) => {
                      const merged = [...prev];
                      names.forEach((n) => { if (!merged.includes(n)) merged.push(n); });
                      return merged;
                    });
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          )}
        </div>

        {/* Info banner */}
        <div style={{
          marginTop: 16,
          padding: '10px 14px',
          borderRadius: 8,
          background: 'rgba(99, 102, 241, 0.08)',
          border: '1px solid rgba(99, 102, 241, 0.18)',
          fontSize: 12, color: 'var(--text2)',
          lineHeight: 1.5,
        }}>
          This session will block selected distractions until it is completed.
        </div>

        {/* Actions */}
        <button
          onClick={handleStart}
          disabled={loading}
          style={{
            width: '100%', marginTop: 18,
            padding: '12px', borderRadius: 10, border: 'none',
            background: loading ? 'var(--surface3)' : '#0f0f0f',
            color: '#fff', fontSize: 14, fontWeight: 600,
            cursor: loading ? 'not-allowed' : 'pointer',
            transition: 'background .15s',
          }}
        >
          {loading ? 'Starting…' : `Start ${effectiveDuration}-min Session`}
        </button>
        <div style={{ textAlign: 'center', marginTop: 10 }}>
          <button
            onClick={onClose}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--text3)', fontSize: 13,
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Interrupt Modal
───────────────────────────────────────────────────────────── */
function InterruptModal({ isStrict, onConfirm, onCancel, title = 'Exit Session?' }) {
  const [countdown, setCountdown]   = useState(isStrict ? 10 : 0);
  const [reason, setReason]         = useState('');
  const canConfirm = !isStrict || countdown === 0;

  useEffect(() => {
    if (!isStrict || countdown === 0) return;
    const iv = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) { clearInterval(iv); return 0; }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [isStrict]);

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 10000,
      background: 'rgba(0,0,0,0.7)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div style={{
        background: '#1a1a1a', borderRadius: 16,
        padding: '28px', width: '100%', maxWidth: 380,
        border: '1px solid rgba(255,255,255,0.1)',
        animation: 'focus-fade-in .2s ease',
      }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: '#fff', marginBottom: 6 }}>
          {title}
        </div>
        <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.55)', marginBottom: 20, lineHeight: 1.5 }}>
          {isStrict
            ? "You're in strict mode. Taking a break? No worries — just wait a moment."
            : "Taking a break? No worries. Let us know why so you can track your patterns."}
        </div>

        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why are you stopping? (optional)"
          rows={3}
          style={{
            width: '100%', padding: '10px 12px', borderRadius: 8,
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.05)',
            color: '#fff', fontSize: 13, resize: 'vertical', outline: 'none',
            boxSizing: 'border-box',
          }}
        />

        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          <button
            onClick={onCancel}
            style={{
              flex: 1, padding: '10px', borderRadius: 8,
              background: 'rgba(255,255,255,0.07)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#fff', fontSize: 13, cursor: 'pointer',
            }}
          >
            Stay Focused
          </button>
          <button
            onClick={() => canConfirm && onConfirm(reason)}
            disabled={!canConfirm}
            style={{
              flex: 1, padding: '10px', borderRadius: 8,
              background: canConfirm ? '#dc2626' : 'rgba(255,255,255,0.05)',
              border: '1px solid transparent',
              color: canConfirm ? '#fff' : 'rgba(255,255,255,0.3)',
              fontSize: 13, cursor: canConfirm ? 'pointer' : 'not-allowed',
              fontWeight: 500, transition: 'all .2s',
            }}
          >
            {isStrict && countdown > 0 ? `Wait ${countdown}s…` : 'Confirm Exit'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Session Complete
───────────────────────────────────────────────────────────── */
function SessionComplete({ session, streak, onDone, onStartAnother }) {
  // Generate confetti on mount
  useEffect(() => {
    injectConfettiStyles();
    const pieces = [];
    const colors = ['#f59e0b','#3b82f6','#22c55e','#ec4899','#8b5cf6','#ef4444'];
    for (let i = 0; i < 60; i++) {
      const el = document.createElement('div');
      el.className = 'focus-confetti-piece';
      el.style.left = Math.random() * 100 + 'vw';
      el.style.top = '-20px';
      el.style.background = colors[Math.floor(Math.random() * colors.length)];
      el.style.width = (6 + Math.random() * 8) + 'px';
      el.style.height = (6 + Math.random() * 8) + 'px';
      el.style.animationDuration = (1.5 + Math.random() * 2) + 's';
      el.style.animationDelay = (Math.random() * 1.2) + 's';
      document.body.appendChild(el);
      pieces.push(el);
    }
    const cleanup = setTimeout(() => {
      pieces.forEach((p) => p.remove());
    }, 4000);
    return () => {
      clearTimeout(cleanup);
      pieces.forEach((p) => p.remove());
    };
  }, []);

  const statRow = (icon, label, value) => (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      padding: '10px 0', borderBottom: '1px solid rgba(255,255,255,0.07)',
    }}>
      <span style={{ fontSize: 18 }}>{icon}</span>
      <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.6)', flex: 1 }}>{label}</span>
      <span style={{ fontSize: 14, fontWeight: 600, color: '#fff' }}>{value}</span>
    </div>
  );

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      background: '#0A0A0A',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div style={{
        textAlign: 'center', maxWidth: 380, width: '100%', padding: '0 24px',
        animation: 'focus-fade-in .4s ease',
      }}>
        {/* Trophy */}
        <div style={{ marginBottom: 16, color: '#fff', display: 'flex', justifyContent: 'center' }}><IconTarget size={56} /></div>
        <div style={{ fontSize: 28, fontWeight: 800, color: '#fff', marginBottom: 6 }}>
          Session Complete!
        </div>
        <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.5)', marginBottom: 28 }}>
          Outstanding focus. You crushed it.
        </div>

        {/* Stats card */}
        <div style={{
          background: 'rgba(255,255,255,0.04)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: 14, padding: '16px 20px', marginBottom: 24, textAlign: 'left',
        }}>
          {statRow(<IconCheckSquare size={16} />, 'Time focused', `${session.planned_duration}m`)}
          {session.task_label && statRow(<IconTimer size={16} />, 'Task', session.task_label)}
          {statRow(<IconShield size={16} />, 'Distractions blocked', session.distractions_blocked ?? 0)}
          {statRow(<IconFlame size={16} />, 'Sessions today (streak)', streak)}
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            onClick={onStartAnother}
            style={{
              flex: 1, padding: '12px', borderRadius: 10,
              background: '#fff', color: '#0A0A0A',
              border: 'none', fontSize: 14, fontWeight: 600, cursor: 'pointer',
            }}
          >
            Start Another
          </button>
          <button
            onClick={onDone}
            style={{
              flex: 1, padding: '12px', borderRadius: 10,
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#fff', fontSize: 14, fontWeight: 500, cursor: 'pointer',
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   STEP 2: Fullscreen Focus Screen
───────────────────────────────────────────────────────────── */
function FocusScreen({ session, workspaceId, workspaceName, onComplete, onInterrupt }) {
  const totalSeconds    = useRef(session.planned_duration * 60);
  const [secondsLeft, setSecondsLeft]         = useState(session.planned_duration * 60);
  const [totalSecs, setTotalSecs]             = useState(session.planned_duration * 60);
  const [phraseIdx, setPhraseIdx]             = useState(0);
  const [showInterrupt, setShowInterrupt]     = useState(false);
  const [interruptType, setInterruptType]     = useState('exit'); // 'exit' | 'break'
  const [distractionsBlocked, setDistractionsBlocked] = useState(session.distractions_blocked ?? 0);
  const intervalRef = useRef(null);

  // Inject styles
  useEffect(() => { injectConfettiStyles(); }, []);

  // Countdown
  useEffect(() => {
    intervalRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(intervalRef.current);
          handleComplete();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(intervalRef.current);
  }, []);

  // Rotate motivational phrase every 30s
  useEffect(() => {
    const iv = setInterval(() => {
      setPhraseIdx((i) => (i + 1) % MOTIVATIONAL_PHRASES.length);
    }, 30000);
    return () => clearInterval(iv);
  }, []);

  // Broadcast presence
  useEffect(() => {
    const ch = supabase.channel('focus:' + workspaceId);
    ch.subscribe();
    return () => supabase.removeChannel(ch);
  }, [workspaceId]);

  const handleComplete = useCallback(async () => {
    clearInterval(intervalRef.current);
    const actualDuration = Math.round((totalSecs - secondsLeft) / 60) || session.planned_duration;
    await supabase
      .from('focus_sessions')
      .update({
        status: 'completed',
        ended_at: new Date().toISOString(),
        actual_duration: actualDuration,
        distractions_blocked: distractionsBlocked,
      })
      .eq('id', session.id);

    supabase.channel('focus:' + workspaceId).send({
      type: 'broadcast', event: 'focus_ended',
      payload: { user_id: session.user_id, session_id: session.id },
    }).catch(() => {});

    if (typeof window !== 'undefined') {
      window.postMessage({ type: 'BOARDLY_END_FOCUS', reason: 'completed' }, '*');
    }

    onComplete({ ...session, actual_duration: actualDuration, distractions_blocked: distractionsBlocked });
  }, [session, totalSecs, secondsLeft, distractionsBlocked, workspaceId, onComplete]);

  const handleInterruptConfirm = useCallback(async (reason) => {
    clearInterval(intervalRef.current);
    const actualDuration = Math.round((totalSecs - secondsLeft) / 60);
    await supabase
      .from('focus_sessions')
      .update({
        status: 'interrupted',
        ended_at: new Date().toISOString(),
        actual_duration: actualDuration,
        interruption_reason: reason || null,
        distractions_blocked: distractionsBlocked,
      })
      .eq('id', session.id);

    supabase.channel('focus:' + workspaceId).send({
      type: 'broadcast', event: 'focus_ended',
      payload: { user_id: session.user_id, session_id: session.id },
    }).catch(() => {});

    onInterrupt();
  }, [session, totalSecs, secondsLeft, distractionsBlocked, workspaceId, onInterrupt]);

  const handleAddFive = useCallback(async () => {
    const extra = 300; // 5 min in seconds
    totalSeconds.current += extra;
    setTotalSecs((t) => t + extra);
    setSecondsLeft((s) => s + extra);
    await supabase
      .from('focus_sessions')
      .update({ planned_duration: session.planned_duration + 5 })
      .eq('id', session.id);
  }, [session.id, session.planned_duration]);

  const tryExit = (type) => {
    if (session.strict_mode) {
      setInterruptType(type);
      setShowInterrupt(true);
    } else {
      setInterruptType(type);
      setShowInterrupt(true);
    }
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const progress = totalSecs > 0 ? (totalSecs - secondsLeft) / totalSecs : 0;

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      background: '#0A0A0A',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'space-between',
      fontFamily: 'var(--font-sans, -apple-system, BlinkMacSystemFont, sans-serif)',
    }}>
      {/* Top bar */}
      <div style={{
        width: '100%', padding: '16px 24px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{
            width: 8, height: 8, borderRadius: '50%', background: '#22c55e',
            animation: 'focus-pulse-dot 1.4s ease-in-out infinite',
          }} />
          <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)', fontWeight: 500 }}>
            {workspaceName || 'Focus Mode'}
          </span>
        </div>
        <button
          onClick={() => tryExit('exit')}
          disabled={session.strict_mode}
          title={session.strict_mode ? 'Strict mode — cannot exit early' : 'Exit session'}
          style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '6px 14px', borderRadius: 8,
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.1)',
            color: session.strict_mode ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.7)',
            fontSize: 13, cursor: session.strict_mode ? 'not-allowed' : 'pointer',
          }}
        >
          {session.strict_mode && (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="11" width="18" height="11" rx="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          )}
          Exit
        </button>
      </div>

      {/* Center */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 0 }}>
        {/* Progress ring + timer */}
        <div style={{ position: 'relative', width: 220, height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <ProgressRing progress={progress} size={220} strokeWidth={8} />
          <div style={{ position: 'absolute', textAlign: 'center' }}>
            <div style={{
              fontSize: 72, fontWeight: 800, color: '#fff',
              letterSpacing: '-2px', lineHeight: 1,
              fontVariantNumeric: 'tabular-nums',
              fontFamily: 'var(--mono, monospace)',
            }}>
              {mm}:{ss}
            </div>
          </div>
        </div>

        {/* Task label */}
        {session.task_label && (
          <div style={{
            marginTop: 16, fontSize: 14, color: 'rgba(255,255,255,0.45)',
            maxWidth: 280, textAlign: 'center', lineHeight: 1.4,
          }}>
            {session.task_label}
          </div>
        )}

        {/* Motivational phrase */}
        <div style={{
          marginTop: session.task_label ? 10 : 20,
          fontSize: 15, color: 'rgba(255,255,255,0.3)',
          fontStyle: 'italic', textAlign: 'center',
          animation: 'focus-fade-in .4s ease',
          key: phraseIdx,
        }}>
          {MOTIVATIONAL_PHRASES[phraseIdx]}
        </div>
      </div>

      {/* Bottom controls */}
      <div style={{ width: '100%', padding: '24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <div style={{ display: 'flex', gap: 12 }}>
          <button
            onClick={handleAddFive}
            style={{
              padding: '10px 22px', borderRadius: 10,
              background: 'rgba(255,255,255,0.07)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: 'rgba(255,255,255,0.85)', fontSize: 13,
              cursor: 'pointer', fontWeight: 500,
            }}
          >
            +5 min
          </button>
          <button
            onClick={() => tryExit('break')}
            style={{
              padding: '10px 22px', borderRadius: 10,
              background: 'rgba(255,255,255,0.07)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: 'rgba(255,255,255,0.85)', fontSize: 13,
              cursor: 'pointer', fontWeight: 500,
            }}
          >
            Take a Break
          </button>
        </div>

        {/* Teammate presence hint */}
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.2)', marginTop: 4 }}>
          🟢 In Focus — teammates can see your status
        </div>
      </div>

      {/* Distractions blocked pill */}
      <div style={{
        position: 'fixed', bottom: 24, right: 24,
        padding: '5px 12px', borderRadius: 20,
        background: 'rgba(255,255,255,0.07)',
        border: '1px solid rgba(255,255,255,0.1)',
        fontSize: 12, color: 'rgba(255,255,255,0.5)',
        display: 'flex', alignItems: 'center', gap: 5,
      }}>
        🛡 {distractionsBlocked} blocked
      </div>

      {/* Interrupt modal */}
      {showInterrupt && (
        <InterruptModal
          isStrict={session.strict_mode}
          title={interruptType === 'break' ? 'Take a Break?' : 'Exit Session?'}
          onConfirm={(reason) => {
            setShowInterrupt(false);
            handleInterruptConfirm(reason);
          }}
          onCancel={() => setShowInterrupt(false)}
        />
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Main FocusMode export
───────────────────────────────────────────────────────────── */
export default function FocusMode({ user, workspaceId, workspaceName, tickets, onClose }) {
  const [phase, setPhase]         = useState('pre');   // 'pre' | 'active' | 'complete'
  const [session, setSession]     = useState(null);
  const [streak, setStreak]       = useState(0);

  // Inject animation styles on mount
  useEffect(() => { injectConfettiStyles(); }, []);

  const loadStreak = useCallback(async () => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const { count } = await supabase
      .from('focus_sessions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('workspace_id', workspaceId)
      .eq('status', 'completed')
      .gte('created_at', todayStart.toISOString());
    setStreak(count ?? 0);
  }, [user.id, workspaceId]);

  const handleSessionStart = (sess) => {
    setSession(sess);
    setPhase('active');
  };

  const handleComplete = async (updatedSession) => {
    setSession(updatedSession);
    await loadStreak();
    setPhase('complete');
  };

  const handleInterrupt = () => {
    onClose();
  };

  const handleDone = () => {
    onClose();
  };

  const handleStartAnother = () => {
    setSession(null);
    setPhase('pre');
  };

  if (phase === 'active' && session) {
    return (
      <FocusScreen
        session={session}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        onComplete={handleComplete}
        onInterrupt={handleInterrupt}
      />
    );
  }

  if (phase === 'complete' && session) {
    return (
      <SessionComplete
        session={session}
        streak={streak + 1}
        onDone={handleDone}
        onStartAnother={handleStartAnother}
      />
    );
  }

  return (
    <PreFocusModal
      user={user}
      workspaceId={workspaceId}
      tickets={tickets || []}
      onStart={handleSessionStart}
      onClose={onClose}
    />
  );
}
