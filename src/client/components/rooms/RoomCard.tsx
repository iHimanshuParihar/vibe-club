import { CATEGORY_META } from '../../../shared/constants/index';
import type { Room } from '../../../shared/types/index';
import { formatRelativeTime } from '../../utils/format';
import { Avatar } from '../common/Avatar';
import { IconHeart, IconLock, IconUsers } from '../common/Icons';
import { LiveDot } from '../common/UI';

type RoomCardProps = {
  room: Room;
  onOpen: (roomId: string) => void;
  onToggleFavorite?: (room: Room) => void;
  compact?: boolean;
};

export const RoomCard = ({
  room,
  onOpen,
  onToggleFavorite,
  compact = false,
}: RoomCardProps) => {
  const cat = CATEGORY_META[room.category] ?? CATEGORY_META.General;
  const isFull = room.participantCount >= room.maxParticipants;

  return (
    <div
      onClick={() => onOpen(room.roomId)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(room.roomId);
        }
      }}
      className={`vc-glass vc-card-hover group relative flex cursor-pointer flex-col overflow-hidden rounded-3xl ${compact ? 'min-w-[260px] p-4' : 'p-4 sm:p-5'}`}
    >
      {/* Subtle top gradient wash */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b ${cat.gradient} opacity-60 transition-opacity group-hover:opacity-90`}
      />

      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${cat.badgeBg} ${cat.badgeText}`}
          >
            <span>{cat.emoji}</span>
            <span>{cat.label}</span>
          </span>
          {room.reasonTag ? (
            <span className="rounded-full bg-white/8 px-2 py-0.5 text-[10px] font-medium text-slate-300">
              {room.reasonTag}
            </span>
          ) : null}
          {room.visibility === 'PRIVATE' ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-fuchsia-500/20 px-2 py-0.5 text-[10px] font-semibold text-fuchsia-300">
              <IconLock className="h-3 w-3" /> Private
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          {room.status === 'LIVE' ? (
            <LiveDot />
          ) : (
            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
              {room.status}
            </span>
          )}
          {onToggleFavorite ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(room);
              }}
              aria-label={room.isFavorited ? 'Remove favorite' : 'Favorite room'}
              className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition ${
                room.isFavorited
                  ? 'bg-pink-500/20 text-pink-400'
                  : 'bg-white/6 text-slate-400 hover:bg-white/12 hover:text-pink-300'
              }`}
            >
              <IconHeart className="h-3.5 w-3.5" filled={Boolean(room.isFavorited)} />
            </button>
          ) : null}
        </div>
      </div>

      <div className="relative z-10 mt-3 flex-1">
        <h3 className="line-clamp-1 text-base font-extrabold tracking-tight text-white group-hover:text-violet-100">
          {room.title}
        </h3>
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-300/90">
          {room.description || 'Pull up and join the live chat — everyone welcome.'}
        </p>
      </div>

      <div className="relative z-10 mt-4 flex items-center justify-between gap-3 border-t border-white/6 pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar
            username={room.hostUsername}
            avatarUrl={room.hostAvatarUrl}
            seed={room.hostId}
            size="sm"
            ring
          />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">
              u/{room.hostUsername}
            </p>
            <p className="text-[10px] text-slate-400">
              {formatRelativeTime(room.updatedAt)}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/8 px-2.5 py-1 text-[11px] font-semibold text-slate-200">
            <IconUsers className="h-3.5 w-3.5 text-violet-300" />
            {room.participantCount}
          </span>
          <span
            className={`rounded-full px-3.5 py-1.5 text-[11px] font-bold transition ${
              isFull
                ? 'bg-white/10 text-slate-400'
                : 'bg-violet-500/90 text-white group-hover:bg-fuchsia-500'
            }`}
          >
            {isFull ? 'Full' : 'Join'}
          </span>
        </div>
      </div>
    </div>
  );
};
