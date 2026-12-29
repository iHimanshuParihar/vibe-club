import { createPortal } from 'react-dom';

const COLORS = [
  '#a855f7',
  '#ec4899',
  '#06b6d4',
  '#22c55e',
  '#facc15',
  '#f97316',
];

const PIECES = Array.from({ length: 30 }, (_, i) => ({
  id: i,
  left: ((i * 37) % 100),
  delay: ((i * 73) % 400) / 1000,
  duration: 1.4 + ((i * 29) % 10) * 0.12,
  color: COLORS[i % COLORS.length] ?? '#a855f7',
  rotate: ((i * 53) % 360),
}));

export const ConfettiBurst = ({ active }: { active: boolean }) => {
  if (!active || typeof document === 'undefined') return null;

  return createPortal(
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[200] overflow-hidden"
    >
      {PIECES.map((p) => (
        <span
          key={p.id}
          className="animate-vc-confetti absolute -top-3 h-2.5 w-2 rounded-sm"
          style={{
            left: `${p.left}%`,
            backgroundColor: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            transform: `rotate(${p.rotate}deg)`,
          }}
        />
      ))}
    </div>,
    document.body
  );
};
