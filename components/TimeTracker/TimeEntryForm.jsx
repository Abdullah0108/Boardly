'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import CustomSelect from '@/components/CustomSelect';
import { X, Check, Trash } from '@/components/icons';
import { IconBillable } from '@/components/icons';
import { uid } from '@/lib/constants';

/**
 * TimeEntryForm — modal for creating or editing a time entry.
 * Props:
 *   entry         object|null  — existing entry to edit, null for new
 *   workspaceId   uuid
 *   userId        uuid
 *   tickets       array        — [{id, title}] for linking
 *   onSave        fn(entry)
 *   onDelete      fn(id)
 *   onClose       fn()
 */
export default function TimeEntryForm({ entry, workspaceId, userId, tickets = [], onSave, onDelete, onClose }) {
  // isNew if no id (could be a partial {ticket_id} seed object)
  const isNew = !entry?.id;

  // Parse existing duration into hours + minutes
  const initHours = entry ? Math.floor((entry.duration_minutes || 0) / 60) : 0;
  const initMins  = entry ? Math.round((entry.duration_minutes || 0) % 60) : 0;

  const [description, setDescription] = useState(entry?.description || '');
  const [hours,       setHours]       = useState(String(initHours));
  const [mins,        setMins]        = useState(String(initMins));
  const [isBillable,  setIsBillable]  = useState(entry?.is_billable ?? false);
  const [hourlyRate,  setHourlyRate]  = useState(entry?.hourly_rate != null ? String(entry.hourly_rate) : '');
  const [notes,       setNotes]       = useState(entry?.notes || '');
  const [date,        setDate]        = useState(entry?.date || new Date().toISOString().slice(0, 10));
  const [ticketId,    setTicketId]    = useState(entry?.ticket_id ? String(entry.ticket_id) : '');
  const [saving,      setSaving]      = useState(false);
  const [deleting,    setDeleting]    = useState(false);
  const [errors,      setErrors]      = useState({});

  const totalMins = (parseInt(hours, 10) || 0) * 60 + (parseInt(mins, 10) || 0);

  const validate = () => {
    const e = {};
    if (!description.trim()) e.description = 'Description is required';
    if (totalMins <= 0)       e.duration    = 'Duration must be greater than 0';
    if (!date)                e.date        = 'Date is required';
    return e;
  };

  const handleSave = async () => {
    const e = validate();
    if (Object.keys(e).length) { setErrors(e); return; }
    setErrors({});
    setSaving(true);

    const parsedRate = parseFloat(hourlyRate);
    const payload = {
      workspace_id:     workspaceId,
      user_id:          userId,
      ticket_id:        ticketId ? Number(ticketId) : null,
      description:      description.trim(),
      duration_minutes: totalMins,
      is_billable:      isBillable,
      hourly_rate:      isBillable && parsedRate > 0 ? parsedRate : null,
      notes:            notes.trim(),
      date,
      is_running:       false,
      updated_at:       new Date().toISOString(),
    };

    let data, error;
    if (isNew) {
      ({ data, error } = await supabase
        .from('time_entries')
        .insert({ ...payload, started_at: null, ended_at: null })
        .select()
        .single());
    } else {
      ({ data, error } = await supabase
        .from('time_entries')
        .update(payload)
        .eq('id', entry.id)
        .select()
        .single());
    }

    setSaving(false);
    if (error) {
      setErrors({ global: `Save failed: ${error.message}` });
      return;
    }
    // Optimistic fallback if RLS blocks read-back
    onSave(data || { id: isNew ? uid() : entry.id, ...payload });
    onClose();
  };

  const handleDelete = async () => {
    if (!entry?.id) return;
    setDeleting(true);
    await supabase.from('time_entries').delete().eq('id', entry.id);
    setDeleting(false);
    onDelete(entry.id);
    onClose();
  };

  return (
    <div className="te-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="te-modal">
        {/* Header */}
        <div className="te-modal-hd">
          <span className="te-modal-title">{isNew ? 'Log Time' : 'Edit Time Entry'}</span>
          <button className="ibtn" onClick={onClose}><X /></button>
        </div>

        {/* Body */}
        <div className="te-modal-body">
          {errors.global && (
            <div style={{ padding: '8px 10px', background: 'var(--red-bg)', color: 'var(--red)', borderRadius: 7, fontSize: 12 }}>
              {errors.global}
            </div>
          )}

          {/* Description */}
          <div className="field">
            <div className="flabel">Description <span style={{ color: 'var(--red)' }}>*</span></div>
            <input
              className={`finput${errors.description ? ' field-error-input' : ''}`}
              value={description}
              onChange={(e) => { setDescription(e.target.value); if (errors.description) setErrors(p => ({ ...p, description: '' })); }}
              placeholder="What did you work on?"
              autoFocus
            />
            {errors.description && <span className="field-error-msg">{errors.description}</span>}
          </div>

          {/* Duration + Date row */}
          <div className="te-row">
            <div className="field">
              <div className="flabel">Duration <span style={{ color: 'var(--red)' }}>*</span></div>
              <div className="te-duration-inputs">
                <input
                  className={`te-duration-input${errors.duration ? ' field-error-input' : ''}`}
                  type="number" min="0" max="99"
                  value={hours}
                  onChange={(e) => { setHours(e.target.value); if (errors.duration) setErrors(p => ({ ...p, duration: '' })); }}
                  placeholder="0"
                />
                <span className="te-duration-sep">h</span>
                <input
                  className={`te-duration-input${errors.duration ? ' field-error-input' : ''}`}
                  type="number" min="0" max="59"
                  value={mins}
                  onChange={(e) => { setMins(e.target.value); if (errors.duration) setErrors(p => ({ ...p, duration: '' })); }}
                  placeholder="00"
                />
                <span className="te-duration-sep">m</span>
              </div>
              {errors.duration && <span className="field-error-msg">{errors.duration}</span>}
            </div>

            <div className="field">
              <div className="flabel">Date <span style={{ color: 'var(--red)' }}>*</span></div>
              <input
                type="date"
                className={`finput${errors.date ? ' field-error-input' : ''}`}
                value={date}
                onChange={(e) => { setDate(e.target.value); if (errors.date) setErrors(p => ({ ...p, date: '' })); }}
              />
              {errors.date && <span className="field-error-msg">{errors.date}</span>}
            </div>
          </div>

          {/* Ticket link */}
          <div className="field">
            <div className="flabel">Linked Ticket <span style={{ color: 'var(--text3)', fontWeight: 400 }}>(optional)</span></div>
            <CustomSelect
              value={ticketId}
              onChange={setTicketId}
              options={[
                { value: '', label: '— No ticket —' },
                ...tickets.map((t) => ({
                  value: String(t.id),
                  label: `#${String(t.id).slice(-6).toUpperCase()} ${t.title}`,
                })),
              ]}
            />
          </div>

          {/* Notes */}
          <div className="field">
            <div className="flabel">Notes <span style={{ color: 'var(--text3)', fontWeight: 400 }}>(optional)</span></div>
            <textarea
              className="ftextarea"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any additional context…"
              style={{ minHeight: 60 }}
            />
          </div>

          {/* Billable toggle */}
          <div
            className={`te-billable-toggle${isBillable ? ' on' : ''}`}
            onClick={() => setIsBillable(b => !b)}
            role="checkbox"
            aria-checked={isBillable}
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') setIsBillable(b => !b); }}
          >
            <IconBillable size={14} />
            <span className="te-billable-toggle-label">
              {isBillable ? 'Billable' : 'Non-billable'}
            </span>
            <div className={`te-switch${isBillable ? ' on' : ''}`} />
          </div>

          {/* Hourly rate — only shown when billable */}
          {isBillable && (
            <div className="field">
              <div className="flabel">Hourly Rate <span style={{ color: 'var(--text3)', fontWeight: 400 }}>(optional)</span></div>
              <div className="te-rate-row">
                <span className="te-rate-prefix">$</span>
                <input
                  className="finput te-rate-input"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={hourlyRate}
                  onChange={(e) => setHourlyRate(e.target.value)}
                />
                <span className="te-rate-suffix">/ hr</span>
                {parseFloat(hourlyRate) > 0 && totalMins > 0 && (
                  <span className="te-rate-amount">
                    = ${((parseFloat(hourlyRate) * totalMins) / 60).toFixed(2)}
                  </span>
                )}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>
                Your rate is private — only visible to workspace managers.
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="te-modal-ft">
          <button className="btn btn-blue" onClick={handleSave} disabled={saving}>
            <Check /> {saving ? 'Saving…' : isNew ? 'Log Time' : 'Save Changes'}
          </button>
          <div className="spacer" />
          {!isNew && (
            <button className="btn btn-danger" onClick={handleDelete} disabled={deleting}>
              <Trash /> {deleting ? '…' : 'Delete'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
