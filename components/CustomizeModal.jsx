'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { COLS, ACCENT_PRESETS, AVATAR_COLOR_PRESETS } from '@/lib/constants';
import { IconUser, IconWorkspace } from '@/components/icons';
import { X, Moon, Sun } from '@/components/icons';

export default function CustomizeModal({ workspace, member, isMemberFounder, onClose, onSaved }) {
  const wsSettings  = workspace?.settings  ?? {};
  const memSettings = member?.settings     ?? {};

  // Workspace settings (founders only)
  const [icon,         setIcon]         = useState(wsSettings.icon         ?? '🏢');
  const [accentColor,  setAccentColor]  = useState(wsSettings.accentColor  ?? '#2f54eb');
  const [colColors,    setColColors]    = useState(wsSettings.columnColors  ?? {});
  const [logo,         setLogo]         = useState(null);       // File object
  const [logoPreview,  setLogoPreview]  = useState(wsSettings.logo ?? null);
  const [uploading,    setUploading]    = useState(false);

  // Personal settings
  const [avatarColor,   setAvatarColor]   = useState(memSettings.avatarColor ?? '#3b82f6');
  const [theme,         setTheme]         = useState(memSettings.theme       ?? 'light');
  const [profilePic,    setProfilePic]    = useState(null);        // File object
  const [profilePreview,setProfilePreview]= useState(memSettings.avatar ?? null);
  const [profileUploading, setProfileUploading] = useState(false);

  const [saving, setSaving]   = useState(false);
  const [saved,  setSaved]    = useState(false);
  const [uploadErr, setUploadErr] = useState('');

  const validateImageFile = (file) => {
    if (!file.type.startsWith('image/')) return 'Only image files are allowed.';
    if (file.size > 5_000_000) return 'Image must be under 5 MB.';
    return null;
  };

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateImageFile(file);
    if (err) { setUploadErr(err); return; }
    setUploadErr('');
    setLogoPreview(URL.createObjectURL(file));
    setLogo(file);
  };

  const handleProfileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateImageFile(file);
    if (err) { setUploadErr(err); return; }
    setUploadErr('');
    setProfilePreview(URL.createObjectURL(file));
    setProfilePic(file);
  };

  const handleSave = async () => {
    setSaving(true);

    const updates = [];

    if (isMemberFounder) {
      let logoUrl = wsSettings.logo ?? null;
      if (logo) {
        setUploading(true);
        const ext  = logo.name.split('.').pop();
        const path = `${workspace.id}/logo.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('workspace-logos')
          .upload(path, logo, { upsert: true });
        if (!upErr) {
          const { data: urlData } = supabase.storage.from('workspace-logos').getPublicUrl(path);
          logoUrl = urlData.publicUrl;
        }
        setUploading(false);
      }
      updates.push(
        supabase.from('workspaces')
          .update({ settings: { ...wsSettings, icon, accentColor, columnColors: colColors, logo: logoUrl } })
          .eq('id', workspace.id)
          .select()
          .single()
          .then(({ data }) => ({ type: 'workspace', data }))
      );
    }

    let avatarUrl = memSettings.avatar ?? null;
    if (profilePic) {
      setProfileUploading(true);
      const ext  = profilePic.name.split('.').pop();
      const path = `${member.user_id}/avatar.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('avatars')
        .upload(path, profilePic, { upsert: true });
      if (!upErr) {
        const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(path);
        avatarUrl = urlData.publicUrl;
      }
      setProfileUploading(false);
    }

    updates.push(
      supabase.from('members')
        .update({ settings: { ...memSettings, avatarColor, theme, avatar: avatarUrl } })
        .eq('id', member.id)
        .select()
        .single()
        .then(({ data }) => ({ type: 'member', data }))
    );

    const results = await Promise.all(updates);
    const newWs  = results.find((r) => r.type === 'workspace')?.data ?? null;
    const newMem = results.find((r) => r.type === 'member')?.data    ?? null;

    onSaved(
      newWs  ? { ...workspace,  settings: newWs.settings  } : null,
      newMem ? { ...member,     settings: newMem.settings } : null
    );

    setSaving(false);
    setSaved(true);
    setTimeout(() => { setSaved(false); onClose(); }, 900);
  };

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="customize-modal">
        <div className="modal-hd">
          <div className="modal-hd-left">
            <div style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--text3)', marginBottom: 3 }}>CUSTOMIZE</div>
            <div style={{ fontSize: 17, fontWeight: 700 }}>Appearance & Settings</div>
          </div>
          <button className="ibtn" onClick={onClose}><X /></button>
        </div>

        <div className="modal-body" style={{ gap: 0 }}>
          {/* ── Theme ── */}
          <div className="section-block">
            <div className="section-hd">Theme</div>
            <div className="theme-toggle">
              <button className={`theme-btn${theme === 'light' ? ' on' : ''}`} onClick={() => setTheme('light')}>
                <Sun /> Light
              </button>
              <button className={`theme-btn${theme === 'dark' ? ' on' : ''}`} onClick={() => setTheme('dark')}>
                <Moon /> Dark
              </button>
            </div>
          </div>

          {/* ── Profile Photo ── */}
          <div className="section-block">
            <div className="section-hd">Profile Photo</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <label className="logo-upload-btn round" title="Upload profile photo">
                {profilePreview
                  ? <img src={profilePreview} alt="profile" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
                  : <span style={{ color: 'var(--text3)', display: 'flex' }}><IconUser size={26} /></span>
                }
                <input type="file" accept="image/*" hidden onChange={handleProfileUpload} />
                {profileUploading && <div className="logo-uploading"><div className="spinner" /></div>}
              </label>
              <div>
                <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 4 }}>
                  {profilePreview ? 'Photo uploaded' : 'No photo yet'}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 8, lineHeight: 1.4 }}>
                  Click the circle to upload.<br />Shown in comments and your profile.
                </div>
                {profilePreview && (
                  <button onClick={() => { setProfilePreview(null); setProfilePic(null); }}
                    style={{ fontSize: 11, color: 'var(--red)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                    Remove photo
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* ── Avatar Color ── */}
          <div className="section-block">
            <div className="section-hd">Avatar Color (used when no photo)</div>
            <div className="color-swatches">
              {AVATAR_COLOR_PRESETS.map((c) => (
                <div
                  key={c}
                  className={`color-swatch${avatarColor === c ? ' selected' : ''}`}
                  style={{ background: c }}
                  onClick={() => setAvatarColor(c)}
                  title={c}
                />
              ))}
              <input
                type="color"
                value={avatarColor}
                onChange={(e) => setAvatarColor(e.target.value)}
                title="Custom color"
                style={{ width: 28, height: 28, borderRadius: '50%', border: '2px solid var(--border)', cursor: 'pointer', padding: 0 }}
              />
            </div>
          </div>

          {/* ── Workspace settings (founders only) ── */}
          {isMemberFounder && (
            <>
              <div className="section-block">
                <div className="section-hd">Workspace Identity</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  {/* Logo upload */}
                  <label className="logo-upload-btn" title="Upload workspace logo (optional)">
                    {logoPreview
                      ? <img src={logoPreview} alt="logo" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 12 }} />
                      : <span style={{ color: 'var(--text3)', display: 'flex' }}>{icon ? icon : <IconWorkspace size={28} />}</span>
                    }
                    <input type="file" accept="image/*" hidden onChange={handleLogoUpload} />
                    {uploading && <div className="logo-uploading"><div className="spinner" /></div>}
                  </label>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 6 }}>Workspace Icon (emoji)</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        className="emoji-input"
                        value={icon}
                        onChange={(e) => setIcon(e.target.value)}
                        maxLength={2}
                        title="Paste an emoji"
                      />
                      <span style={{ fontSize: 11, color: 'var(--text3)' }}>or upload a logo image above</span>
                    </div>
                    {logoPreview && (
                      <button onClick={() => { setLogoPreview(null); setLogo(null); }}
                        style={{ marginTop: 6, fontSize: 11, color: 'var(--red)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                        Remove logo
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="section-block">
                <div className="section-hd">Accent Color</div>
                <div className="color-swatches">
                  {ACCENT_PRESETS.map((c) => (
                    <div
                      key={c}
                      className={`color-swatch${accentColor === c ? ' selected' : ''}`}
                      style={{ background: c }}
                      onClick={() => setAccentColor(c)}
                      title={c}
                    />
                  ))}
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    title="Custom accent"
                    style={{ width: 28, height: 28, borderRadius: '50%', border: '2px solid var(--border)', cursor: 'pointer', padding: 0 }}
                  />
                </div>
              </div>

              <div className="section-block">
                <div className="section-hd">Column Colors</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {COLS.map((col) => (
                    <div key={col.id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <input
                        type="color"
                        value={colColors[col.id] ?? col.color}
                        onChange={(e) => setColColors((prev) => ({ ...prev, [col.id]: e.target.value }))}
                        style={{ width: 28, height: 28, borderRadius: 6, border: '1px solid var(--border)', cursor: 'pointer', padding: 0 }}
                      />
                      <span style={{ fontSize: 12, fontWeight: 500 }}>{col.label}</span>
                      {colColors[col.id] && colColors[col.id] !== col.color && (
                        <button
                          style={{ fontSize: 10, color: 'var(--text3)', background: 'none', border: 'none', cursor: 'pointer' }}
                          onClick={() => setColColors((prev) => { const n = { ...prev }; delete n[col.id]; return n; })}
                        >
                          reset
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {uploadErr && <div className="err-msg" style={{ margin: '0 0 10px' }}>{uploadErr}</div>}
        <div className="modal-ft">
          <button className="btn btn-primary" onClick={handleSave} disabled={saving || saved}>
            {saved ? '✓ Saved!' : saving ? 'Saving…' : 'Save Changes'}
          </button>
          <button className="btn btn-ghost" onClick={onClose} disabled={saving}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
