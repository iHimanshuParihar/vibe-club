const GRADIENTS = [
  'from-violet-500 to-fuchsia-500',
  'from-pink-500 to-orange-400',
  'from-cyan-400 to-blue-500',
  'from-emerald-400 to-teal-500',
  'from-amber-400 to-rose-500',
  'from-indigo-400 to-purple-500',
];

const pickGradient = (seed: string): string => {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return GRADIENTS[hash % GRADIENTS.length] ?? GRADIENTS[0]!;
};

type AvatarProps = {
  username: string;
  avatarUrl?: string | null | undefined;
  seed?: string | undefined;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  ring?: boolean;
  liveDot?: boolean;
};

const SIZE_MAP = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
  xl: 'h-20 w-20 text-2xl',
};

export const Avatar = ({
  username,
  avatarUrl,
  seed,
  size = 'md',
  ring = false,
  liveDot = false,
}: AvatarProps) => {
  const initial = (username.replace(/^u\//, '').charAt(0) || '?').toUpperCase();
  const gradient = pickGradient(seed ?? username);

  return (
    <div
      className={`relative shrink-0 rounded-full ${ring ? 'bg-gradient-to-tr from-violet-500 via-pink-500 to-cyan-400 p-[2px]' : ''}`}
    >
      <div
        className={`${SIZE_MAP[size]} flex items-center justify-center overflow-hidden rounded-full bg-gradient-to-br ${gradient} font-bold text-white shadow-inner ${ring ? 'border-2 border-[#0b0a14]' : ''}`}
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={`u/${username}`}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <span>{initial}</span>
        )}
      </div>
      {liveDot ? (
        <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#0b0a14] bg-emerald-400" />
      ) : null}
    </div>
  );
};
