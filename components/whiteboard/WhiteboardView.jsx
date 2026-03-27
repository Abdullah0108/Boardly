'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import WhiteboardCanvas from './WhiteboardCanvas';
import { IconWhiteboard, Plus } from '@/components/icons';

function fmtDate(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function WhiteboardView({ workspace, user, member, allMembers, onConvertToTask }) {
  const [boards,      setBoards]      = useState([]);
  const [activeBoard, setActiveBoard] = useState(null);
  const [loading,     setLoading]     = useState(true);
  const [creating,    setCreating]    = useState(false);
  const [newName,     setNewName]     = useState('');
  const [showCreate,  setShowCreate]  = useState(false);

  const wsId = workspace?.id;

  const loadBoards = useCallback(async () => {
    if (!wsId) return;
    setLoading(true);
    const { data } = await supabase
      .from('whiteboard_boards')
      .select('*')
      .eq('workspace_id', wsId)
      .order('updated_at', { ascending: false });
    setBoards(data ?? []);
    setLoading(false);
  }, [wsId]);

  useEffect(() => { loadBoards(); }, [loadBoards]);

  const createBoard = async () => {
    const name = newName.trim() || 'Untitled Board';
    setCreating(true);
    const { data, error } = await supabase
      .from('whiteboard_boards')
      .insert({ workspace_id: wsId, name, created_by: user?.id })
      .select()
      .single();
    setCreating(false);
    if (error) {
      console.error('createBoard error:', error);
      alert('Could not create board: ' + error.message);
      return;
    }
    if (data) {
      setBoards(prev => [data, ...prev]);
      setNewName('');
      setShowCreate(false);
      setActiveBoard(data);
    }
  };

  const deleteBoard = async (board, e) => {
    e.stopPropagation();
    if (!window.confirm(`Delete board "${board.name}"?`)) return;
    await supabase.from('whiteboard_boards').delete().eq('id', board.id);
    setBoards(prev => prev.filter(b => b.id !== board.id));
  };

  const saveAsTemplate = async (board, e) => {
    e.stopPropagation();
    // Duplicate board + all elements with is_template = true
    const { data: newBoard } = await supabase
      .from('whiteboard_boards')
      .insert({ workspace_id: wsId, name: `${board.name} (Template)`, created_by: user?.id, is_template: true })
      .select().single();
    if (newBoard) {
      const { data: elems } = await supabase.from('whiteboard_elements').select('*').eq('board_id', board.id);
      if (elems?.length) {
        await supabase.from('whiteboard_elements').insert(
          elems.map(({ id, created_at, updated_at, ...e }) => ({ ...e, board_id: newBoard.id, created_by: user?.id }))
        );
      }
      setBoards(prev => [newBoard, ...prev]);
    }
  };

  /* ── Open a board ── */
  if (activeBoard) {
    return (
      <WhiteboardCanvas
        board={activeBoard}
        user={user}
        member={member}
        allMembers={allMembers}
        onBack={() => { setActiveBoard(null); loadBoards(); }}
        onConvertToTask={onConvertToTask}
      />
    );
  }

  /* ── Board list ── */
  const regular   = boards.filter(b => !b.is_template);
  const templates = boards.filter(b => b.is_template);

  return (
    <div className="wb-list-wrap">
      {/* Header */}
      <div className="wb-list-header">
        <div>
          <div className="wb-list-title">Whiteboards</div>
          <div className="wb-list-sub">Collaborate visually with your team</div>
        </div>
        <button className="btn btn-primary" style={{ gap: 6, fontSize: 13 }} onClick={() => setShowCreate(true)}>
          <Plus /> New Board
        </button>
      </div>

      {/* Create modal */}
      {showCreate && (
        <div className="wb-create-modal-bg" onClick={() => setShowCreate(false)}>
          <div className="wb-create-modal" onClick={e => e.stopPropagation()}>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 14 }}>New Whiteboard</div>
            <input
              className="finput"
              placeholder="Board name (e.g. Q3 Planning)"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && createBoard()}
              autoFocus
            />
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button className="btn btn-primary" style={{ fontSize: 12, padding: '6px 18px' }} onClick={createBoard} disabled={creating}>
                {creating ? 'Creating…' : 'Create'}
              </button>
              <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => { setShowCreate(false); setNewName(''); }}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="wb-list-loading"><div className="spinner" /> Loading boards…</div>
      ) : (
        <>
          {/* Regular boards */}
          {regular.length === 0 && templates.length === 0 ? (
            <div className="wb-list-empty">
              <div style={{ color: 'var(--text3)', marginBottom: 12 }}><IconWhiteboard size={48} /></div>
              <div style={{ fontWeight: 600, fontSize: 15 }}>No boards yet</div>
              <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 4 }}>Create your first board to start collaborating</div>
              <button className="btn btn-primary" style={{ marginTop: 16, gap: 6 }} onClick={() => setShowCreate(true)}>
                <Plus /> New Board
              </button>
            </div>
          ) : (
            <>
              {regular.length > 0 && (
                <>
                  <div className="wb-section-label">Boards</div>
                  <div className="wb-board-grid">
                    {regular.map(b => (
                      <div key={b.id} className="wb-board-card" onClick={() => setActiveBoard(b)}>
                        <div className="wb-board-card-preview">
                          <IconWhiteboard size={32} />
                        </div>
                        <div className="wb-board-card-body">
                          <div className="wb-board-card-name">{b.name}</div>
                          <div className="wb-board-card-date">{fmtDate(b.updated_at)}</div>
                          <div className="wb-board-card-actions">
                            <button className="ibtn" style={{ fontSize: 10, padding: '2px 7px', borderRadius: 5, background: 'var(--surface2)', border: '1px solid var(--border)' }}
                              onClick={e => saveAsTemplate(b, e)}>
                              Save as template
                            </button>
                            <button className="ibtn" style={{ fontSize: 10, padding: '2px 7px', borderRadius: 5, color: 'var(--red)' }}
                              onClick={e => deleteBoard(b, e)}>
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {templates.length > 0 && (
                <>
                  <div className="wb-section-label" style={{ marginTop: 24 }}>Templates</div>
                  <div className="wb-board-grid">
                    {templates.map(b => (
                      <div key={b.id} className="wb-board-card template" onClick={() => setActiveBoard(b)}>
                        <div className="wb-board-card-preview">
                          <IconWhiteboard size={28} />
                          <span className="wb-template-badge">Template</span>
                        </div>
                        <div className="wb-board-card-body">
                          <div className="wb-board-card-name">{b.name}</div>
                          <div className="wb-board-card-date">{fmtDate(b.updated_at)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
