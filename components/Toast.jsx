'use client';

import { useEffect } from 'react';

export default function Toast({ msg, err, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, []);

  return <div className={`toast${err ? ' err' : ''}`}>{msg}</div>;
}
