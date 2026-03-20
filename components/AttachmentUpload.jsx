'use client';

import { useState, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import Lightbox from '@/components/Lightbox';

const ACCEPTED = 'image/png,image/jpeg,image/gif,image/webp,application/pdf';
const MAX_MB   = 10;

// Parse markdown images like ![alt](url) from a string
export function extractImagesFromText(text = '') {
  const urls = [];
  const re   = /!\[[^\]]*\]\((https?:\/\/[^)]+)\)/g;
  let m;
  while ((m = re.exec(text)) !== null) urls.push(m[1]);
  return urls;
}

// Strip markdown image syntax from text for clean display
export function stripImageMarkdown(text = '') {
  return text.replace(/!\[[^\]]*\]\((https?:\/\/[^)]+)\)/g, '').trim();
}

function isImageAtt(att) {
  return att.type?.startsWith('image/') ||
    /\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i.test(att.url ?? '');
}

export default function AttachmentUpload({ attachments = [], onChange, userId }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError]         = useState('');
  const [lightboxIdx, setLightboxIdx] = useState(null);
  const inputRef = useRef(null);

  const upload = async (files) => {
    if (!files.length) return;
    setError('');
    setUploading(true);

    const newAtts = [];
    for (const file of files) {
      if (file.size > MAX_MB * 1024 * 1024) {
        setError(`${file.name} exceeds ${MAX_MB}MB limit`);
        continue;
      }
      const ext  = file.name.split('.').pop();
      const path = `${userId}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;

      const { error: upErr } = await supabase.storage
        .from('attachments')
        .upload(path, file, { contentType: file.type });

      if (upErr) { setError('Upload failed: ' + upErr.message); continue; }

      const { data: { publicUrl } } = supabase.storage
        .from('attachments')
        .getPublicUrl(path);

      newAtts.push({ url: publicUrl, name: file.name, type: file.type });
    }

    onChange([...attachments, ...newAtts]);
    setUploading(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleFileInput = (e) => upload(Array.from(e.target.files));
  const handleDrop = (e) => { e.preventDefault(); upload(Array.from(e.dataTransfer.files)); };
  const remove = (idx) => onChange(attachments.filter((_, i) => i !== idx));

  return (
    <div className="att-wrap">
      {attachments.length > 0 && (
        <div className="att-grid">
          {attachments.map((att, i) => (
            <div key={i} className="att-item">
              {isImageAtt(att) ? (
                <button
                  className="att-img-link"
                  onClick={() => setLightboxIdx(i)}
                  type="button"
                  title="View image"
                >
                  <img src={att.url} alt={att.name} className="att-img" />
                </button>
              ) : (
                <button
                  className="att-file-link"
                  onClick={() => setLightboxIdx(i)}
                  type="button"
                  title="Open PDF"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                  </svg>
                  <span className="att-file-name">{att.name}</span>
                </button>
              )}
              <button
                className="att-remove"
                onClick={() => remove(i)}
                title="Remove"
                type="button"
              >×</button>
            </div>
          ))}
        </div>
      )}

      <div
        className="att-dropzone"
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        onClick={() => inputRef.current?.click()}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
        </svg>
        <span>{uploading ? 'Uploading…' : 'Attach images or PDFs'}</span>
        {uploading && <span className="att-spinner" />}
      </div>

      {error && <div className="att-error">{error}</div>}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED}
        multiple
        style={{ display: 'none' }}
        onChange={handleFileInput}
      />

      {lightboxIdx !== null && (
        <Lightbox
          items={attachments}
          index={lightboxIdx}
          onClose={() => setLightboxIdx(null)}
          onNavigate={setLightboxIdx}
        />
      )}
    </div>
  );
}
