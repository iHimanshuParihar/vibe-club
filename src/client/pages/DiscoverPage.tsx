import { useCallback, useEffect, useState } from 'react';
import { CATEGORY_META, ROOM_CATEGORIES } from '../../shared/constants/index';
import type { PublicUser, Room } from '../../shared/types/index';
import { roomApi, userApi } from '../services/api';
import { Avatar } from '../components/common/Avatar';
import { IconLock, IconSearch } from '../components/common/Icons';
import { EmptyState, SkeletonCard } from '../components/common/UI';
import { RoomCard } from '../components/rooms/RoomCard';

type DiscoverPageProps = {
  onOpenRoom: (roomId: string) => void;
  onToggleFavorite: (room: Room) => void;
  onOpenProfile: (userId: string) => void;
  onCreateRoom: () => void;
  onJoinedPrivate: (room: Room) => void;
  notify: (msg: string) => void;
};

export const DiscoverPage = ({
  onOpenRoom,
  onToggleFavorite,
  onOpenProfile,
  onCreateRoom,
  onJoinedPrivate,
  notify,
}: DiscoverPageProps) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [sort, setSort] = useState<'active' | 'trending' | 'newest'>('trending');
  const [rooms, setRooms] = useState<Room[]>([]);
  const [hosts, setHosts] = useState<PublicUser[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [inviteCode, setInviteCode] = useState('');
  const [joiningCode, setJoiningCode] = useState(false);

  const loadRooms = useCallback(
    async (offset = 0, append = false) => {
      if (!append) setLoading(true);
      try {
        const res = await roomApi.list({
          search: search.trim(),
          category,
          sort,
          offset,
          limit: 12,
        });
        setRooms((prev) => (append ? [...prev, ...res.items] : res.items));
        setHasMore(res.hasMore);
        setNextCursor(res.nextCursor);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to load rooms');
      } finally {
        setLoading(false);
      }
    },
    [search, category, sort, notify]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      void loadRooms(0, false);
    }, 200);
    return () => clearTimeout(t);
  }, [loadRooms]);

  useEffect(() => {
    userApi
      .getPopularHosts()
      .then(setHosts)
      .catch(() => {});
  }, []);

  const handleJoinByCode = async () => {
    const trimmed = inviteCode.trim().toUpperCase();
    if (trimmed.length < 4) {
      notify('Enter a valid 6-character invite code.');
      return;
    }
    setJoiningCode(true);
    try {
      const room = await roomApi.joinByCode(trimmed);
      setInviteCode('');
      onJoinedPrivate(room);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Invalid invite code');
    } finally {
      setJoiningCode(false);
    }
  };

  return (
    <div className="animate-vc-pop flex flex-col gap-5">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-white">
            Discover Rooms
          </h1>
          <p className="text-xs text-slate-400">
            Search live hangouts, explore vibes, or drop into a private invite.
          </p>
        </div>

        {/* Invite code box */}
        <div className="vc-glass flex items-center gap-1.5 rounded-full p-1 pl-3">
          <IconLock className="h-3.5 w-3.5 text-fuchsia-300" />
          <input
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase().slice(0, 8))}
            placeholder="Invite code"
            className="w-24 bg-transparent text-xs font-semibold tracking-wider text-white placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={joiningCode || inviteCode.trim().length < 4}
            onClick={() => {
              void handleJoinByCode();
            }}
            className="cursor-pointer rounded-full bg-fuchsia-500/80 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-fuchsia-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {joiningCode ? '...' : 'Enter'}
          </button>
        </div>
      </div>

      {/* Search & sort */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="vc-glass relative flex-1 rounded-2xl">
          <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search rooms, topics, or hosts..."
            className="h-11 w-full bg-transparent pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
        </div>

        <div className="vc-glass flex shrink-0 items-center gap-1 rounded-2xl p-1">
          {(
            [
              ['trending', '🔥 Trending'],
              ['active', '🟢 Live'],
              ['newest', '✨ New'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSort(id)}
              className={`cursor-pointer rounded-xl px-3 py-2 text-xs font-bold transition ${
                sort === id
                  ? 'bg-violet-500 text-white shadow-md shadow-violet-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Category pills */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        <button
          type="button"
          onClick={() => setCategory('All')}
          className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            category === 'All'
              ? 'bg-gradient-to-r from-violet-500 to-pink-500 text-white'
              : 'vc-glass text-slate-300 hover:border-violet-400/40'
          }`}
        >
          🌈 All Vibes
        </button>
        {ROOM_CATEGORIES.map((cat) => {
          const meta = CATEGORY_META[cat];
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'bg-gradient-to-r from-violet-500 to-pink-500 text-white'
                  : 'vc-glass text-slate-300 hover:border-violet-400/40'
              }`}
            >
              {meta.emoji} {meta.label}
            </button>
          );
        })}
      </div>

      {/* Popular Hosts */}
      {hosts.length > 0 ? (
        <section>
          <h2 className="mb-2.5 text-sm font-bold text-slate-300">
            👑 Popular Hosts
          </h2>
          <div className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {hosts.map((h) => (
              <button
                key={h.redditUserId}
                type="button"
                onClick={() => onOpenProfile(h.redditUserId)}
                className="vc-glass vc-card-hover flex shrink-0 cursor-pointer items-center gap-2.5 rounded-2xl px-3.5 py-2.5"
              >
                <Avatar
                  username={h.username}
                  avatarUrl={h.avatarUrl}
                  seed={h.redditUserId}
                  size="sm"
                  ring
                />
                <div className="text-left">
                  <p className="text-xs font-bold text-white">u/{h.username}</p>
                  <p className="text-[10px] text-slate-400">
                    {h.stats.roomsHosted} hosted · {h.stats.followersCount} followers
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* Rooms grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard className="h-44" />
          <SkeletonCard className="h-44" />
          <SkeletonCard className="h-44" />
        </div>
      ) : rooms.length === 0 ? (
        <EmptyState
          emoji="🔍"
          title="No rooms match that vibe"
          subtitle="Try switching categories or spin up your own room right now."
          action={
            <button
              type="button"
              onClick={onCreateRoom}
              className="vc-gradient-btn cursor-pointer rounded-full px-5 py-2 text-xs font-bold text-white"
            >
              Start a Room
            </button>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.map((room) => (
              <RoomCard
                key={room.roomId}
                room={room}
                onOpen={onOpenRoom}
                onToggleFavorite={(r) => {
                  onToggleFavorite(r);
                  setRooms((prev) =>
                    prev.map((x) =>
                      x.roomId === r.roomId
                        ? { ...x, isFavorited: !r.isFavorited }
                        : x
                    )
                  );
                }}
              />
            ))}
          </div>

          {hasMore && nextCursor !== null ? (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => {
                  void loadRooms(nextCursor, true);
                }}
                className="vc-glass cursor-pointer rounded-full px-6 py-2.5 text-xs font-bold text-violet-200 transition hover:border-violet-400/50"
              >
                Load more rooms
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
};
