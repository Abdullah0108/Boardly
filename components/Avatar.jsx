import { initials } from '@/lib/constants';

export default function Avatar({ name, color = '#3b82f6', size = 26, src }) {
  if (src) {
    return (
      <img
        src={src}
        alt={name || '?'}
        className="avatar"
        style={{
          width: size, height: size,
          objectFit: 'cover',
          border: `1.5px solid ${color}44`,
        }}
      />
    );
  }

  const bg = color + '22';
  return (
    <div
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: bg,
        color,
        border: `1.5px solid ${color}33`,
      }}
    >
      {initials(name || '?')}
    </div>
  );
}
