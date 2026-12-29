import { APP_TAGLINE } from '../../shared/constants/index';
import type {
  CurrentUserProfile,
  HomeFeedData,
  Room,
} from '../../shared/types/index';
import { formatCountdown, formatEventDate, formatRelativeTime } from '../utils/format';
import { Avatar } from '../components/common/Avatar';
import { IconCalendar, IconPlusCircle, IconSparkles, IconUsers } from '../components/common/Icons';
import { EmptyState, LiveDot, SkeletonCard } from '../components/common/UI';
import { RoomCard } from '../components/rooms/RoomCard';

type HomePageProps = {
  user: CurrentUserProfile;
  feed: HomeFeedData | null;
  loading: boolean;
  onOpenRoom: (roomId: string) => void;
  onToggleFavorite: (room: Room) => void;
  onCreateRoom: () => void;
  onExplore: () => void;
  onOpenEvents: () => void;
  onOpenGames: () => void;
  onRsvpEvent: (eventId: string, joining: boolean) => void;
  onOpenProfile: (userId: string) => void;
};

export const HomePage = ({
  user,
  feed,
  loading,
  onOpenRoom,
  onToggleFavorite,
  onCreateRoom,
  onExplore,
  onOpenEvents,
  onOpenGames,
  onRsvpEvent,
  onOpenProfile,
}: HomePageProps) => {
  return (
    <div className="animate-vc-pop flex flex-col gap-6">
      {/* Welcome Hero */}
      <section className="vc-glass relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-violet-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-12 left-10 h-36 w-36 rounded-full bg-pink-500/20 blur-3xl" />

        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <Avatar
              username={user.username}
              avatarUrl={user.avatarUrl}
              seed={user.redditUserId}
              size="lg"
              ring
              liveDot
            />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                Hey, welcome back!
              </p>
              <h1 className="text-xl font-black tracking-tight text-white sm:text-2xl">
                u/{user.username}
              </h1>
              <p className="mt-0.5 text-xs text-slate-300 sm:text-sm">
                {APP_TAGLINE}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onCreateRoom}
              className="vc-gradient-btn inline-flex cursor-pointer items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold text-white sm:text-sm"
            >
              <IconPlusCircle className="h-4.5 w-4.5" />
              Start a Room
            </button>
            <button
              type="button"
              onClick={onOpenGames}
              className="vc-glass inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold text-violet-100 transition hover:border-violet-400/40 sm:text-sm"
            >
              <span>🎮</span> Play Games
            </button>
          </div>
        </div>

        {/* Community pulse pills */}
        {feed ? (
          <div className="relative z-10 mt-5 flex flex-wrap items-center gap-2 border-t border-white/8 pt-4 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-emerald-300">
              <LiveDot label={`${feed.community.activeRoomsCount} live`} />
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-3 py-1 text-slate-200">
              <IconUsers className="h-3.5 w-3.5 text-violet-300" />
              {feed.community.totalMembersSeen} vibers in r/{feed.community.subredditName}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-3 py-1 text-slate-200">
              <IconCalendar className="h-3.5 w-3.5 text-pink-300" />
              {feed.community.upcomingEventsCount} events
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/20 px-3 py-1 text-violet-200">
              <IconSparkles className="h-3.5 w-3.5" />
              {user.reputation} Rep
            </span>
          </div>
        ) : null}
      </section>

      {loading && !feed ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard className="h-44" />
          <SkeletonCard className="h-44" />
          <SkeletonCard className="h-44" />
        </div>
      ) : null}

      {/* Live Now */}
      {feed ? (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold tracking-tight text-white">
                Live Now
              </h2>
              <LiveDot label="" />
            </div>
            <button
              type="button"
              onClick={onExplore}
              className="cursor-pointer text-xs font-semibold text-violet-300 hover:text-fuchsia-300"
            >
              See all →
            </button>
          </div>

          {feed.liveRooms.length === 0 ? (
            <EmptyState
              emoji="🎙️"
              title="No live rooms yet — be the first!"
              subtitle={`Start the first hangout in r/${feed.community.subredditName} and pull people in.`}
              action={
                <button
                  type="button"
                  onClick={onCreateRoom}
                  className="vc-gradient-btn cursor-pointer rounded-full px-5 py-2.5 text-xs font-bold text-white"
                >
                  Create First Room ✨
                </button>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {feed.liveRooms.map((room) => (
                <RoomCard
                  key={room.roomId}
                  room={room}
                  onOpen={onOpenRoom}
                  onToggleFavorite={onToggleFavorite}
                />
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* Trending Rooms */}
      {feed && feed.trendingRooms.length > 0 ? (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-extrabold tracking-tight text-white">
              🔥 Trending Rooms
            </h2>
            <button
              type="button"
              onClick={onExplore}
              className="cursor-pointer text-xs font-semibold text-violet-300 hover:text-fuchsia-300"
            >
              Browse →
            </button>
          </div>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
            {feed.trendingRooms.slice(0, 3).map((room) => (
              <RoomCard
                key={`trend_${room.roomId}`}
                room={room}
                onOpen={onOpenRoom}
                onToggleFavorite={onToggleFavorite}
                compact
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Recommended */}
      {feed && feed.recommendedRooms.length > 0 ? (
        <section>
          <h2 className="mb-3 text-lg font-extrabold tracking-tight text-white">
            ✨ Picked for Your Vibe
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {feed.recommendedRooms.slice(0, 3).map((room) => (
              <RoomCard
                key={`rec_${room.roomId}`}
                room={room}
                onOpen={onOpenRoom}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Bottom grid: Events + Social Activity */}
      {feed ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="vc-glass rounded-3xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-white">
                🎉 Upcoming Events
              </h2>
              <button
                type="button"
                onClick={onOpenEvents}
                className="cursor-pointer text-xs font-semibold text-violet-300 hover:text-fuchsia-300"
              >
                All events →
              </button>
            </div>
            {feed.upcomingEvents.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 p-5 text-center">
                <p className="text-xs text-slate-400">
                  No scheduled events yet. Host a watch party, study sprint, or game night!
                </p>
                <button
                  type="button"
                  onClick={onOpenEvents}
                  className="mt-3 cursor-pointer rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500/40"
                >
                  Schedule an Event
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {feed.upcomingEvents.map((evt) => (
                  <div
                    key={evt.eventId}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.04] p-3.5 transition hover:bg-white/[0.07]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-pink-500/20 px-2 py-0.5 text-[10px] font-bold text-pink-300">
                          {formatCountdown(evt.startAt)}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {evt.rsvpCount} going
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm font-bold text-white">
                        {evt.title}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {formatEventDate(evt.startAt)} · u/{evt.hostUsername}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRsvpEvent(evt.eventId, !evt.isRsvped)}
                      className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                        evt.isRsvped
                          ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                          : 'bg-violet-500 text-white hover:bg-fuchsia-500'
                      }`}
                    >
                      {evt.isRsvped ? 'Going ✓' : 'RSVP'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="vc-glass rounded-3xl p-5">
            <h2 className="mb-3 text-base font-extrabold text-white">
              ⚡ Community Pulse
            </h2>
            {feed.socialActivity.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 p-5 text-center">
                <p className="text-xs text-slate-400">
                  Fresh vibes loading — activity appears here as members start rooms, events, and games.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {feed.socialActivity.slice(0, 6).map((act) => (
                  <button
                    key={act.activityId}
                    type="button"
                    onClick={() => {
                      if (act.type === 'ROOM_CREATED') onOpenRoom(act.entityId);
                      else if (act.type === 'EVENT_CREATED') onOpenEvents();
                      else if (act.type === 'GAME_STARTED') onOpenGames();
                      else onOpenProfile(act.actorId);
                    }}
                    className="flex cursor-pointer items-center gap-3 rounded-2xl bg-white/[0.03] p-2.5 text-left transition hover:bg-white/[0.07]"
                  >
                    <Avatar
                      username={act.actorUsername}
                      avatarUrl={act.actorAvatarUrl}
                      seed={act.actorId}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-white">
                        <span className="text-violet-300">u/{act.actorUsername}</span>{' '}
                        · {act.title}
                      </p>
                      <p className="truncate text-[11px] text-slate-400">
                        {act.subtitle}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] text-slate-500">
                      {formatRelativeTime(act.createdAt)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
};
