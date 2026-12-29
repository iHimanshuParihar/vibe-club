import { useEffect, useState } from 'react';
import { BADGE_DEFINITIONS, GIFT_CATALOG } from '../../shared/constants/index';
import type {
  CurrentUserProfile,
  PublicUser,
  RewardStatus,
  Room,
} from '../../shared/types/index';
import { rewardApi, userApi } from '../services/api';
import { sfx } from '../services/audio';
import { Avatar } from '../components/common/Avatar';
import { ConfettiBurst } from '../components/common/Confetti';
import { EmptyState } from '../components/common/UI';
import { RoomCard } from '../components/rooms/RoomCard';

type ProfilePageProps = {
  currentUser: CurrentUserProfile;
  targetUserId?: string | null | undefined;
  onBack?: (() => void) | undefined;
  onOpenRoom: (roomId: string) => void;
  onOpenProfile: (userId: string) => void;
  onToggleFavorite: (room: Room) => void;
  notify: (msg: string) => void;
};

export const ProfilePage = ({
  currentUser,
  targetUserId,
  onBack,
  onOpenRoom,
  onOpenProfile,
  onToggleFavorite,
  notify,
}: ProfilePageProps) => {
  const isSelf = !targetUserId || targetUserId === currentUser.redditUserId;
  const [profile, setProfile] = useState<PublicUser>(currentUser);
  const [tab, setTab] = useState<'hosted' | 'favorites' | 'history' | 'following'>('hosted');
  const [hosted, setHosted] = useState<Room[]>([]);
  const [favorites, setFavorites] = useState<Room[]>([]);
  const [history, setHistory] = useState<Room[]>([]);
  const [following, setFollowing] = useState<PublicUser[]>([]);
  const [rewards, setRewards] = useState<RewardStatus | null>(null);
  const [confetti, setConfetti] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);

  useEffect(() => {
    if (isSelf) {
      setProfile(currentUser);
      Promise.all([
        userApi.getHosted(),
        userApi.getFavorites(),
        userApi.getHistory(),
        userApi.getFollowing(),
        rewardApi.getStatus(),
      ])
        .then(([h, f, hi, fo, rw]) => {
          setHosted(h);
          setFavorites(f);
          setHistory(hi);
          setFollowing(fo);
          setRewards(rw);
        })
        .catch(() => {});
    } else if (targetUserId) {
      userApi
        .getUser(targetUserId)
        .then(setProfile)
        .catch(() => notify('Could not load profile'));
    }
  }, [isSelf, targetUserId, currentUser, notify]);

  const earnedSet = new Set(profile.badges.map((b) => b.id));

  const handleToggleFollow = async () => {
    setFollowBusy(true);
    try {
      const res = profile.isFollowing
        ? await userApi.unfollow(profile.redditUserId)
        : await userApi.follow(profile.redditUserId);
      setProfile(res.target);
      notify(
        res.isFollowing
          ? `Following u/${profile.username} 💜`
          : `Unfollowed u/${profile.username}`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setFollowBusy(false);
    }
  };

  return (
    <div className="animate-vc-pop flex flex-col gap-5">
      <ConfettiBurst active={confetti} />
      {!isSelf && onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="w-fit cursor-pointer text-xs font-bold text-violet-300 hover:text-white"
        >
          ← Back
        </button>
      ) : null}

      {/* Hero Card */}
      <section className="vc-glass relative overflow-hidden rounded-3xl p-6">
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-fuchsia-500/20 blur-3xl" />
        <div className="relative z-10 flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <Avatar
            username={profile.username}
            avatarUrl={profile.avatarUrl}
            seed={profile.redditUserId}
            size="xl"
            ring
          />
          <div className="flex-1">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h1 className="text-2xl font-black tracking-tight text-white">
                u/{profile.username}
              </h1>
              {profile.isSubredditMod ? (
                <span className="rounded-full bg-cyan-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
                  Subreddit Mod
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Vibing since{' '}
              {new Date(profile.createdAt).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}{' '}
              · {profile.stats.daysActive} active day{profile.stats.daysActive === 1 ? '' : 's'}
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
              <span className="rounded-full bg-violet-500/20 px-3 py-1 text-xs font-bold text-violet-200">
                ✨ {profile.reputation} Rep
              </span>
              <span className="rounded-full bg-white/8 px-3 py-1 text-xs font-semibold text-slate-200">
                {profile.stats.followersCount} followers
              </span>
              <span className="rounded-full bg-white/8 px-3 py-1 text-xs font-semibold text-slate-200">
                {profile.stats.followingCount} following
              </span>
            </div>
          </div>

          {!isSelf ? (
            <button
              type="button"
              disabled={followBusy}
              onClick={() => {
                void handleToggleFollow();
              }}
              className={`cursor-pointer rounded-full px-6 py-2.5 text-xs font-bold transition ${
                profile.isFollowing
                  ? 'bg-white/12 text-white hover:bg-rose-500/25 hover:text-rose-200'
                  : 'vc-gradient-btn text-white'
              }`}
            >
              {profile.isFollowing ? 'Following ✓' : 'Follow'}
            </button>
          ) : null}
        </div>

        {/* Stats row */}
        <div className="relative z-10 mt-5 grid grid-cols-2 gap-2.5 border-t border-white/8 pt-4 sm:grid-cols-4">
          {[
            ['Rooms Hosted', profile.stats.roomsHosted],
            ['Rooms Joined', profile.stats.roomsJoined],
            ['Messages Sent', profile.stats.messagesSent],
            ['Games Played', profile.stats.gamesPlayed],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-2xl bg-white/[0.04] p-3 text-center">
              <p className="text-xl font-black text-white">{value}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {label}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Rewards Wallet & Daily Claim / Gifting */}
      {isSelf && rewards ? (
        <section className="vc-glass flex flex-col gap-3 rounded-3xl p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
              🪙 Vibe Coins Wallet
            </p>
            <p className="mt-1 text-2xl font-black text-white">
              {rewards.coins} <span className="text-sm font-semibold text-slate-400">coins</span>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Gifts sent: {rewards.giftsSent} · Received: {rewards.giftsReceived} · Earn more by hosting rooms, chatting &amp; playing games!
            </p>
          </div>
          <button
            type="button"
            disabled={!rewards.canClaimDaily}
            onClick={async () => {
              try {
                const updated = await rewardApi.claimDaily();
                setRewards(updated);
                setConfetti(true);
                window.setTimeout(() => setConfetti(false), 1800);
                sfx.fanfare();
                notify('Claimed +50 Vibe Coins & +10 Rep! 🎉');
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Already claimed');
              }
            }}
            className={`shrink-0 rounded-full px-5 py-2.5 text-xs font-bold transition ${
              rewards.canClaimDaily
                ? 'vc-gradient-btn cursor-pointer text-white'
                : 'cursor-default bg-white/10 text-slate-400'
            }`}
          >
            {rewards.canClaimDaily ? 'Claim Daily +50 🎁' : 'Claimed Today ✓'}
          </button>
        </section>
      ) : !isSelf ? (
        <section className="vc-glass rounded-3xl p-4">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-amber-300">
            🎁 Give a Gift to u/{profile.username}
          </p>
          <div className="flex flex-wrap gap-2">
            {GIFT_CATALOG.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={async () => {
                  try {
                    const res = await rewardApi.sendGift({
                      giftId: g.id,
                      toUserId: profile.redditUserId,
                    });
                    setConfetti(true);
                    window.setTimeout(() => setConfetti(false), 1800);
                    sfx.fanfare();
                    notify(`Sent ${g.emoji} ${g.label}! (${res.newBalance} coins left)`);
                  } catch (err) {
                    sfx.wrong();
                    notify(err instanceof Error ? err.message : 'Gift failed');
                  }
                }}
                className="flex cursor-pointer items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-amber-400 hover:text-black"
              >
                <span>{g.emoji}</span>
                <span>{g.label}</span>
                <span className="text-[10px] opacity-80">({g.cost})</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* Badges Showcase */}
      <section className="vc-glass rounded-3xl p-5">
        <h2 className="mb-3 text-base font-extrabold text-white">
          🏅 Badges ({profile.badges.length}/{BADGE_DEFINITIONS.length})
        </h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {BADGE_DEFINITIONS.map((b) => {
            const earned = earnedSet.has(b.id);
            return (
              <div
                key={b.id}
                className={`rounded-2xl border p-3 transition ${
                  earned
                    ? 'border-violet-400/35 bg-violet-500/10'
                    : 'border-white/5 bg-white/[0.02] opacity-45'
                }`}
              >
                <div
                  className={`mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${b.color} text-lg`}
                >
                  {b.emoji}
                </div>
                <p className="text-xs font-bold text-white">{b.label}</p>
                <p className="mt-0.5 text-[10px] text-slate-400">{b.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Self library tabs */}
      {isSelf ? (
        <section className="flex flex-col gap-4">
          <div className="vc-glass inline-flex flex-wrap gap-1 rounded-2xl p-1">
            {(
              [
                ['hosted', `Hosted (${hosted.length})`],
                ['favorites', `Favorites (${favorites.length})`],
                ['history', `History (${history.length})`],
                ['following', `Following (${following.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  tab === id
                    ? 'bg-violet-500 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'hosted' ? (
            hosted.length === 0 ? (
              <EmptyState emoji="🏠" title="No hosted rooms yet" subtitle="Start your first room and watch people roll in." />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {hosted.map((r) => (
                  <RoomCard key={r.roomId} room={r} onOpen={onOpenRoom} onToggleFavorite={onToggleFavorite} />
                ))}
              </div>
            )
          ) : null}

          {tab === 'favorites' ? (
            favorites.length === 0 ? (
              <EmptyState emoji="💜" title="No favorite rooms yet" subtitle="Tap the heart icon on any room to save it here." />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {favorites.map((r) => (
                  <RoomCard key={r.roomId} room={r} onOpen={onOpenRoom} onToggleFavorite={onToggleFavorite} />
                ))}
              </div>
            )
          ) : null}

          {tab === 'history' ? (
            history.length === 0 ? (
              <EmptyState emoji="🕓" title="No room history yet" subtitle="Rooms you join will show up here for quick re-entry." />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {history.map((r) => (
                  <RoomCard key={r.roomId} room={r} onOpen={onOpenRoom} onToggleFavorite={onToggleFavorite} />
                ))}
              </div>
            )
          ) : null}

          {tab === 'following' ? (
            following.length === 0 ? (
              <EmptyState emoji="🤝" title="Not following anyone yet" subtitle="Follow favorite hosts to get pinged when they go live." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {following.map((u) => (
                  <button
                    key={u.redditUserId}
                    type="button"
                    onClick={() => onOpenProfile(u.redditUserId)}
                    className="vc-glass vc-card-hover flex cursor-pointer items-center gap-3 rounded-2xl p-3.5 text-left"
                  >
                    <Avatar
                      username={u.username}
                      avatarUrl={u.avatarUrl}
                      seed={u.redditUserId}
                      size="md"
                      ring
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">
                        u/{u.username}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {u.stats.roomsHosted} hosted · {u.reputation} rep
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )
          ) : null}
        </section>
      ) : null}
    </div>
  );
};
