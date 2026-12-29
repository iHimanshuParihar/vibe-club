import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  CATEGORY_META,
  LIMITS,
  ROOM_CATEGORIES,
} from '../../shared/constants/index';
import type { RoomCategory } from '../../shared/constants/index';
import type { Room, RoomVisibility } from '../../shared/types/index';
import { roomApi } from '../services/api';
import { IconLock, IconSparkles } from '../components/common/Icons';

type CreateRoomPageProps = {
  onCreated: (room: Room) => void;
  notify: (msg: string) => void;
};

export const CreateRoomPage = ({ onCreated, notify }: CreateRoomPageProps) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<RoomCategory>('General');
  const [visibility, setVisibility] = useState<RoomVisibility>('COMMUNITY');
  const [maxParticipants, setMaxParticipants] = useState(50);
  const [slowModeSec, setSlowModeSec] = useState(0);
  const [rules, setRules] = useState('Be respectful, keep it chill, no spam.');
  const [submitting, setSubmitting] = useState(false);

  const meta = CATEGORY_META[category];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      notify('Room title must be at least 3 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const room = await roomApi.create({
        title: title.trim(),
        description: description.trim(),
        category,
        visibility,
        maxParticipants,
        slowModeSec,
        rules: rules.trim(),
        scheduledStartAt: null,
      });
      notify(
        room.inviteCode
          ? `Private room live! Invite code: ${room.inviteCode}`
          : 'Your room is live! ✨'
      );
      onCreated(room);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create room');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="animate-vc-pop mx-auto max-w-2xl">
      <div className="mb-5">
        <h1 className="text-2xl font-black tracking-tight text-white">
          Create a Room
        </h1>
        <p className="text-xs text-slate-400">
          Set the vibe, pick your crowd, and start chatting live in seconds.
        </p>
      </div>

      {/* Live Preview Card */}
      <div className="vc-glass relative mb-5 overflow-hidden rounded-3xl p-4">
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b ${meta.gradient}`}
        />
        <div className="relative z-10 flex items-center justify-between">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeBg} ${meta.badgeText}`}
          >
            {meta.emoji} {meta.label}
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
            ● Live preview
          </span>
        </div>
        <h3 className="relative z-10 mt-2.5 text-base font-extrabold text-white">
          {title.trim() || 'Late night thoughts & hot takes'}
        </h3>
        <p className="relative z-10 mt-0.5 text-xs text-slate-300">
          {description.trim() || 'Tell everyone what you’re talking about tonight.'}
        </p>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="vc-glass flex flex-col gap-5 rounded-3xl p-5 sm:p-6">
        {/* Title */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-bold text-slate-200">
              Room Title *
            </label>
            <span className="text-[10px] text-slate-500">
              {title.length}/{LIMITS.ROOM_TITLE_MAX}
            </span>
          </div>
          <input
            value={title}
            maxLength={LIMITS.ROOM_TITLE_MAX}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. 2am existential vibes ☕"
            required
            className="h-11 w-full rounded-2xl border border-white/10 bg-black/30 px-4 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
          />
        </div>

        {/* Description */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-bold text-slate-200">
              Description
            </label>
            <span className="text-[10px] text-slate-500">
              {description.length}/{LIMITS.ROOM_DESC_MAX}
            </span>
          </div>
          <textarea
            value={description}
            maxLength={LIMITS.ROOM_DESC_MAX}
            rows={3}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What’s the topic? Who should pull up?"
            className="w-full resize-none rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
          />
        </div>

        {/* Category */}
        <div>
          <label className="mb-2 block text-xs font-bold text-slate-200">
            Vibe Category
          </label>
          <div className="flex flex-wrap gap-2">
            {ROOM_CATEGORIES.map((cat) => {
              const m = CATEGORY_META[cat];
              const selected = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    selected
                      ? 'bg-gradient-to-r from-violet-500 to-pink-500 text-white shadow-md shadow-violet-500/25'
                      : 'bg-white/6 text-slate-300 hover:bg-white/12'
                  }`}
                >
                  {m.emoji} {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Visibility */}
        <div>
          <label className="mb-2 block text-xs font-bold text-slate-200">
            Visibility
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setVisibility('COMMUNITY')}
              className={`flex cursor-pointer flex-col items-start rounded-2xl border p-3.5 text-left transition ${
                visibility === 'COMMUNITY'
                  ? 'border-violet-400 bg-violet-500/15'
                  : 'border-white/8 bg-white/[0.03] hover:border-white/20'
              }`}
            >
              <span className="text-xs font-bold text-white">
                🌐 Community Room
              </span>
              <span className="mt-1 text-[11px] text-slate-400">
                Visible in Home &amp; Discover for this subreddit.
              </span>
            </button>
            <button
              type="button"
              onClick={() => setVisibility('PRIVATE')}
              className={`flex cursor-pointer flex-col items-start rounded-2xl border p-3.5 text-left transition ${
                visibility === 'PRIVATE'
                  ? 'border-fuchsia-400 bg-fuchsia-500/15'
                  : 'border-white/8 bg-white/[0.03] hover:border-white/20'
              }`}
            >
              <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                <IconLock className="h-3.5 w-3.5 text-fuchsia-300" />
                Private (Invite Code)
              </span>
              <span className="mt-1 text-[11px] text-slate-400">
                Hidden from discovery. Generates a secret 6-char code.
              </span>
            </button>
          </div>
        </div>

        {/* Capacity & Slow Mode */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-bold text-slate-200">
                Max People
              </label>
              <span className="text-xs font-extrabold text-violet-300">
                {maxParticipants}
              </span>
            </div>
            <input
              type="range"
              min={LIMITS.ROOM_MIN_PARTICIPANTS}
              max={LIMITS.ROOM_MAX_PARTICIPANTS}
              value={maxParticipants}
              onChange={(e) => setMaxParticipants(Number(e.target.value))}
              className="w-full accent-violet-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-200">
              Slow Mode
            </label>
            <div className="flex flex-wrap gap-1.5">
              {LIMITS.SLOW_MODE_OPTIONS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setSlowModeSec(sec)}
                  className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                    slowModeSec === sec
                      ? 'bg-cyan-500/30 text-cyan-200 ring-1 ring-cyan-400/50'
                      : 'bg-white/6 text-slate-400 hover:bg-white/12'
                  }`}
                >
                  {sec === 0 ? 'Off' : `${sec}s`}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Rules */}
        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-200">
            Room Rules
          </label>
          <textarea
            value={rules}
            maxLength={LIMITS.ROOM_RULES_MAX}
            rows={2}
            onChange={(e) => setRules(e.target.value)}
            className="w-full resize-none rounded-2xl border border-white/10 bg-black/30 px-4 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || title.trim().length < 3}
          className="vc-gradient-btn flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          <IconSparkles className="h-4.5 w-4.5" />
          {submitting ? 'Launching room...' : 'Go Live Now'}
        </button>
      </form>
    </div>
  );
};
