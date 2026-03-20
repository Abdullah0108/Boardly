'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { X, IconUsers } from '@/components/icons';
import Avatar from '@/components/Avatar';

/**
 * ShareModal — share a file or folder with specific workspace members
 *
 * Props:
 *   entityType  'file' | 'folder'
 *   entityId    uuid
 *   entityName  string
 *   workspaceId uuid
 *   currentUserId uuid
 *   allMembers  array
 *   onClose     () => void
 */
export default function ShareModal({
  entityType,
  entityId,
  entityName,
  workspaceId,
  currentUserId,
  allMembers,
  onClose,
}) {
  const [shares,  setShares]  = useState([]); // [{user_id, permission}]
  const [loading, setLoading] = useState(true);
  const [saving,  setSaving]  = useState(false);
  const [search,  setSearch]  = useState('');

  /* ── Load existing shares ── */
  useEffect(() => {
    supabase
      .from('file_shares')
      .select('*')
      .eq('entity_type', entityType)
      .eq('entity_id', entityId)
      .then(({ data }) => {
        setShares(data ?? []);
        setLoading(false);
      });
  }, [entityId, entityType]);

  const sharedUserIds = new Set(shares.map(s => s.user_id));

  /* ── Members not yet shared with (excluding self) ── */
  const available = allMembers.filter(m =>
    m.user_id !== currentUserId &&
    !sharedUserIds.has(m.user_id) &&
    (!search || m.full_name?.toLowerCase().includes(search.toLowerCase()))
  );

  const sharedMembers = allMembers.filter(m => sharedUserIds.has(m.user_id));

  /* ── Add share ── */
  const addShare = async (member, permission = 'view') => {
    setSaving(true);
    const { data } = await supabase.from('file_shares').insert({
      entity_type:  entityType,
      entity_id:    entityId,
      workspace_id: workspaceId,
      user_id:      member.user_id,
      shared_by:    currentUserId,
      permission,
    }).select().single();
    if (data) setShares(prev => [...prev, data]);
    setSaving(false);
  };

  /* ── Remove share ── */
  const removeShare = async (userId) => {
    await supabase.from('file_shares')
      .delete()
      .eq('entity_type', entityType)
      .eq('entity_id', entityId)
      .eq('user_id', userId);
    setShares(prev => prev.filter(s => s.user_id !== userId));
  };

  /* ── Update permission ── */
  const updatePermission = async (userId, permission) => {
    await supabase.from('file_shares')
      .update({ permission })
      .eq('entity_type', entityType)
      .eq('entity_id', entityId)
      .eq('user_id', userId);
    setShares(prev => prev.map(s => s.user_id === userId ? { ...s, permission } : s));
  };

  return (
    <div className="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ width: 480 }}>
        {/* Header */}
        <div className="modal-hd">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <IconUsers size={15} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Share</div>
              <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 1 }}>
                {entityType === 'folder' ? '📁' : '📄'} {entityName}
              </div>
            </div>
          </div>
          <button className="ibtn" onClick={onClose}><X /></button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Currently shared */}
          {loading ? (
            <div style={{ color: 'var(--text3)', fontSize: 13 }}>Loading…</div>
          ) : sharedMembers.length > 0 ? (
            <div>
              <div className="share-section-label">Shared with</div>
              <div className="share-list">
                {sharedMembers.map(m => {
                  const share = shares.find(s => s.user_id === m.user_id);
                  return (
                    <div key={m.user_id} className="share-row">
                      <Avatar
                        name={m.full_name}
                        color={m.settings?.avatarColor || '#3b82f6'}
                        src={m.settings?.avatar}
                        size={30}
                      />
                      <div className="share-row-info">
                        <div className="share-row-name">{m.full_name}</div>
                        <div className="share-row-role">{m.role}</div>
                      </div>
                      {/* Permission selector */}
                      <select
                        className="share-perm-select"
                        value={share?.permission || 'view'}
                        onChange={e => updatePermission(m.user_id, e.target.value)}
                      >
                        <option value="view">Can view</option>
                        <option value="edit">Can edit</option>
                        <option value="admin">Admin</option>
                      </select>
                      <button
                        className="ibtn share-remove-btn"
                        title="Remove access"
                        onClick={() => removeShare(m.user_id)}
                      >
                        <X />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 13, color: 'var(--text3)' }}>
              Not shared with anyone yet — only you can access this {entityType}.
            </div>
          )}

          {/* Add people */}
          <div>
            <div className="share-section-label">Add people</div>
            <input
              className="finput"
              placeholder="Search workspace members…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ marginBottom: 8 }}
            />
            {available.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text3)' }}>
                {search ? 'No matches.' : 'All workspace members already have access.'}
              </div>
            ) : (
              <div className="share-list">
                {available.map(m => (
                  <div key={m.user_id} className="share-row">
                    <Avatar
                      name={m.full_name}
                      color={m.settings?.avatarColor || '#3b82f6'}
                      src={m.settings?.avatar}
                      size={30}
                    />
                    <div className="share-row-info">
                      <div className="share-row-name">{m.full_name}</div>
                      <div className="share-row-role">{m.role}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
                      <button
                        className="btn btn-ghost"
                        style={{ fontSize: 12, padding: '4px 10px' }}
                        onClick={() => addShare(m, 'view')}
                        disabled={saving}
                      >
                        View
                      </button>
                      <button
                        className="btn btn-primary"
                        style={{ fontSize: 12, padding: '4px 10px' }}
                        onClick={() => addShare(m, 'edit')}
                        disabled={saving}
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="modal-ft">
          <button className="btn btn-ghost" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
