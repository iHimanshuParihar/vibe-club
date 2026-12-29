import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  CATEGORY_META,
  LIMITS,
  ROOM_CATEGORIES,
} from '../../shared/constants/index';
import type { RoomCategory } from '../../shared/constants/index';
import type { CurrentUserProfile, EventItem } from '../../shared/types/index';
import { eventApi } from '../services/api';
import {
  formatCountdown,
  formatEventDate,
  toDatetimeLocalValue,
} from '../utils/format';
import { Avatar } from '../components/common/Avatar';
import { IconCalendar, IconPlusCircle } from '../components/common/Icons';
import { EmptyState, LiveDot, Modal, SkeletonCard } from '../components/common/UI';

type EventsPageProps = {
  currentUser: CurrentUserProfile;
  onOpenRoom: (roomId: string) => void;
  notify: (msg: string) => void;
};

export const EventsPage = ({
  currentUser,
  onOpenRoom,
  notify,
}: EventsPageProps) => {
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [upcoming, setUpcoming] = useState<EventItem[]>([]);
  const [past, setPast] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const defaultStart = Date.now() + 2 * 3_600_000;
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<RoomCategory>('General');
  const [startStr, setStartStr] = useState(toDatetimeLocalValue(defaultStart));
  const [durationMin, setDurationMin] = useState(60);
  const [maxAttendees, setMaxAttendees] = useState(100);
  const [createRoom, setCreateRoom] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await eventApi.list();
      setUpcoming(data.upcoming);
      setPast(data.past);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load events');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const startAt = new Date(startStr).getTime();
    if (!Number.isFinite(startAt)) {
      notify('Pick a valid date & time.');
      return;
    }
    const endAt = startAt + durationMin * 60_000;
    setSubmitting(true);
    try {
      await eventApi.create({
        title: title.trim(),
        description: description.trim(),
        category,
        startAt,
        endAt,
        maxAttendees,
        roomId: null,
        createRoom,
      });
      setTitle('');
      setDescription('');
      setShowCreate(false);
      notify('Event scheduled! 🎉');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create event');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRsvp = async (evt: EventItem) => {
    try {
      const updated = evt.isRsvped
        ? await eventApi.cancelRsvp(evt.eventId)
        : await eventApi.rsvp(evt.eventId);
      setUpcoming((prev) =>
        prev.map((x) => (x.eventId === updated.eventId ? updated : x))
      );
      notify(updated.isRsvped ? 'RSVP confirmed! 🎉' : 'RSVP cancelled');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleCancelEvent = async (evt: EventItem) => {
    try {
      await eventApi.updateStatus(evt.eventId, 'CANCELLED');
      notify('Event cancelled');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to cancel event');
    }
  };

  const list = tab === 'upcoming' ? upcoming : past;

  return (
    <div className="animate-vc-pop flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-white">
            Community Events
          </h1>
          <p className="text-xs text-slate-400">
            Watch parties, game nights, late-night Q&amp;As &amp; study sprints.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="vc-gradient-btn inline-flex cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold text-white"
        >
          <IconPlusCircle className="h-4.5 w-4.5" />
          Host an Event
        </button>
      </div>

      <div className="vc-glass inline-flex w-fit items-center gap-1 rounded-2xl p-1">
        <button
          type="button"
          onClick={() => setTab('upcoming')}
          className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === 'upcoming'
              ? 'bg-violet-500 text-white'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Upcoming ({upcoming.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('past')}
          className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === 'past'
              ? 'bg-violet-500 text-white'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Past ({past.length})
        </button>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <SkeletonCard className="h-40" />
          <SkeletonCard className="h-40" />
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          emoji="📅"
          title={tab === 'upcoming' ? 'No upcoming events yet' : 'No past events yet'}
          subtitle={
            tab === 'upcoming'
              ? 'Be the spark — plan a community hangout and auto-spin up a live room.'
              : 'Completed events will show up here.'
          }
          action={
            tab === 'upcoming' ? (
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="vc-gradient-btn cursor-pointer rounded-full px-5 py-2 text-xs font-bold text-white"
              >
                Create Event
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((evt) => {
            const meta = CATEGORY_META[evt.category] ?? CATEGORY_META.General;
            const isHost =
              evt.hostId === currentUser.redditUserId || currentUser.isSubredditMod;
            return (
              <div
                key={evt.eventId}
                className="vc-glass vc-card-hover relative overflow-hidden rounded-3xl p-5"
              >
                <div
                  className={`pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b ${meta.gradient} opacity-60`}
                />
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeBg} ${meta.badgeText}`}
                  >
                    {meta.emoji} {meta.label}
                  </span>
                  {evt.status === 'LIVE' ? (
                    <LiveDot label="HAPPENING NOW" />
                  ) : evt.status === 'SCHEDULED' ? (
                    <span className="rounded-full bg-pink-500/20 px-2.5 py-0.5 text-[10px] font-bold text-pink-300">
                      {formatCountdown(evt.startAt)}
                    </span>
                  ) : (
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-400">
                      {evt.status}
                    </span>
                  )}
                </div>

                <h3 className="relative z-10 mt-3 text-lg font-extrabold text-white">
                  {evt.title}
                </h3>
                <p className="relative z-10 mt-1 line-clamp-2 text-xs text-slate-300">
                  {evt.description || 'Pull up and hang with the community.'}
                </p>

                <div className="relative z-10 mt-3 flex items-center gap-2 text-xs text-slate-300">
                  <IconCalendar className="h-3.5 w-3.5 text-violet-300" />
                  <span>{formatEventDate(evt.startAt)}</span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-400">
                    {evt.rsvpCount}/{evt.maxAttendees} going
                  </span>
                </div>

                <div className="relative z-10 mt-4 flex items-center justify-between gap-2 border-t border-white/8 pt-3">
                  <div className="flex items-center gap-2">
                    <Avatar
                      username={evt.hostUsername}
                      avatarUrl={evt.hostAvatarUrl}
                      seed={evt.hostId}
                      size="xs"
                    />
                    <span className="text-xs font-semibold text-slate-300">
                      u/{evt.hostUsername}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {evt.roomId && (evt.status === 'LIVE' || evt.status === 'SCHEDULED') ? (
                      <button
                        type="button"
                        onClick={() => onOpenRoom(evt.roomId!)}
                        className="cursor-pointer rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-white/18"
                      >
                        Open Room
                      </button>
                    ) : null}
                    {evt.status === 'SCHEDULED' || evt.status === 'LIVE' ? (
                      <button
                        type="button"
                        onClick={() => {
                          void handleRsvp(evt);
                        }}
                        className={`cursor-pointer rounded-full px-3.5 py-1.5 text-[11px] font-bold transition ${
                          evt.isRsvped
                            ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                            : 'bg-violet-500 text-white hover:bg-fuchsia-500'
                        }`}
                      >
                        {evt.isRsvped ? 'Going ✓' : 'RSVP'}
                      </button>
                    ) : null}
                    {isHost && evt.status === 'SCHEDULED' ? (
                      <button
                        type="button"
                        onClick={() => {
                          void handleCancelEvent(evt);
                        }}
                        className="cursor-pointer rounded-full bg-rose-500/15 px-2.5 py-1.5 text-[10px] font-bold text-rose-300"
                      >
                        Cancel
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={showCreate}
        title="Schedule Community Event"
        onClose={() => setShowCreate(false)}
      >
        <form onSubmit={(e) => void handleCreate(e)} className="flex flex-col gap-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-200">
              Event Title *
            </label>
            <input
              required
              maxLength={LIMITS.EVENT_TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Friday Night Hot Takes & Quiz"
              className="h-11 w-full rounded-2xl border border-white/10 bg-black/30 px-4 text-sm text-white focus:border-violet-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-200">
              Description
            </label>
            <textarea
              rows={2}
              maxLength={LIMITS.EVENT_DESC_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What’s the plan?"
              className="w-full resize-none rounded-2xl border border-white/10 bg-black/30 px-4 py-2.5 text-xs text-white focus:border-violet-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-200">
              Category
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ROOM_CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    category === c
                      ? 'bg-violet-500 text-white'
                      : 'bg-white/6 text-slate-300'
                  }`}
                >
                  {CATEGORY_META[c].emoji} {c}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-200">
                Start Time
              </label>
              <input
                type="datetime-local"
                value={startStr}
                onChange={(e) => setStartStr(e.target.value)}
                className="h-10 w-full rounded-2xl border border-white/10 bg-black/30 px-3 text-xs text-white focus:border-violet-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-200">
                Duration (min)
              </label>
              <select
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
                className="h-10 w-full rounded-2xl border border-white/10 bg-[#141224] px-3 text-xs text-white focus:border-violet-400 focus:outline-none"
              >
                <option value={30}>30 minutes</option>
                <option value={60}>1 hour</option>
                <option value={90}>1.5 hours</option>
                <option value={120}>2 hours</option>
              </select>
            </div>
          </div>
          <div className="flex items-center justify-between rounded-2xl bg-white/[0.04] px-3.5 py-3">
            <div>
              <p className="text-xs font-bold text-white">Auto-create hangout room</p>
              <p className="text-[10px] text-slate-400">
                Spins up a linked chat room so attendees can jump right in.
              </p>
            </div>
            <input
              type="checkbox"
              checked={createRoom}
              onChange={(e) => setCreateRoom(e.target.checked)}
              className="h-4 w-4 accent-violet-500"
            />
          </div>
          <div className="flex items-center justify-between text-xs">
            <label className="font-bold text-slate-200">Max RSVPs</label>
            <input
              type="number"
              min={2}
              max={LIMITS.EVENT_MAX_RSVP}
              value={maxAttendees}
              onChange={(e) => setMaxAttendees(Number(e.target.value))}
              className="h-9 w-24 rounded-xl border border-white/10 bg-black/30 px-3 text-right text-xs text-white"
            />
          </div>
          <button
            type="submit"
            disabled={submitting || title.trim().length < 3}
            className="vc-gradient-btn h-11 cursor-pointer rounded-full text-xs font-bold text-white disabled:opacity-50"
          >
            {submitting ? 'Scheduling...' : 'Publish Event ✨'}
          </button>
        </form>
      </Modal>
    </div>
  );
};
