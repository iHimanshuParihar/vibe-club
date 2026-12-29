import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { CATEGORY_META, ROOM_CATEGORIES } from '../../shared/constants/index';
import type { RoomCategory } from '../../shared/constants/index';
import type {
  Clan,
  ClanMember,
  ClanUpdate,
  CurrentUserProfile,
} from '../../shared/types/index';
import { clanApi } from '../services/api';
import { sfx } from '../services/audio';
import { formatRelativeTime } from '../utils/format';
import { Avatar } from '../components/common/Avatar';
import { ConfettiBurst } from '../components/common/Confetti';
import { EmptyState, Modal, SkeletonCard } from '../components/common/UI';

const CLAN_EMOJIS = ['🛡️', '🔥', '👑', '⚡', '🎧', '🌙', '🚀', '💜'];

export const ClansPage = ({
  currentUser,
  onOpenProfile,
  notify,
}: {
  currentUser: CurrentUserProfile;
  onOpenProfile: (userId: string) => void;
  notify: (msg: string) => void;
}) => {
  const [clans, setClans] = useState<Clan[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClanId, setSelectedClanId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    clan: Clan;
    members: ClanMember[];
    updates: ClanUpdate[];
  } | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [emoji, setEmoji] = useState('🛡️');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<RoomCategory>('General');

  const [updTitle, setUpdTitle] = useState('');
  const [updBody, setUpdBody] = useState('');
  const [confetti, setConfetti] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      setClans(await clanApi.list());
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load clans');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const loadDetail = useCallback(
    async (clanId: string) => {
      try {
        setDetail(await clanApi.get(clanId));
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to open clan');
      }
    },
    [notify]
  );

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedClanId) void loadDetail(selectedClanId);
    else setDetail(null);
  }, [selectedClanId, loadDetail]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const created = await clanApi.create({
        name: name.trim(),
        tag: tag.trim().toUpperCase(),
        emoji,
        description: description.trim(),
        category,
      });
      setShowCreate(false);
      setName('');
      setTag('');
      setDescription('');
      setConfetti(true);
      window.setTimeout(() => setConfetti(false), 1800);
      sfx.fanfare();
      notify(`Clan [${created.tag}] created! +20 Vibe Coins 🎉`);
      await loadList();
      setSelectedClanId(created.clanId);
    } catch (err) {
      sfx.wrong();
      notify(err instanceof Error ? err.message : 'Could not create clan');
    }
  };

  const handlePostUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    try {
      await clanApi.postUpdate(detail.clan.clanId, {
        title: updTitle.trim(),
        body: updBody.trim(),
      });
      setUpdTitle('');
      setUpdBody('');
      sfx.send();
      notify('Update broadcast to all clan members! 📢');
      await loadDetail(detail.clan.clanId);
      await loadList();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to post update');
    }
  };

  return (
    <div className="animate-vc-pop flex flex-col gap-5">
      <ConfettiBurst active={confetti} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-white">
            Clans
          </h1>
          <p className="text-xs text-slate-400">
            Join clans for official updates from Leaders &amp; Co-Leaders.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="vc-gradient-btn cursor-pointer rounded-full px-5 py-2.5 text-xs font-bold text-white"
        >
          🛡️ Create Clan (+20 coins)
        </button>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <SkeletonCard className="h-36" />
          <SkeletonCard className="h-36" />
        </div>
      ) : clans.length === 0 ? (
        <EmptyState
          emoji="🛡️"
          title="No clans yet — found the first!"
          subtitle="Start a clan as Leader, promote Co-Leaders, and broadcast announcements to your members."
          action={
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="vc-gradient-btn cursor-pointer rounded-full px-5 py-2 text-xs font-bold text-white"
            >
              Create First Clan
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {clans.map((c) => {
            const meta = CATEGORY_META[c.category] ?? CATEGORY_META.General;
            return (
              <button
                key={c.clanId}
                type="button"
                onClick={() => setSelectedClanId(c.clanId)}
                className="vc-glass vc-card-hover flex cursor-pointer flex-col items-start rounded-3xl p-5 text-left"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-500/20 text-2xl">
                    {c.emoji}
                  </span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[10px] font-bold text-violet-200">
                    [{c.tag}]
                  </span>
                </div>
                <h3 className="mt-3 text-base font-extrabold text-white">
                  {c.name}
                </h3>
                <p className="mt-1 line-clamp-2 text-xs text-slate-300">
                  {c.description || 'Community clan — join for leader updates.'}
                </p>
                <div className="mt-3 flex w-full items-center justify-between border-t border-white/8 pt-3 text-[11px] text-slate-400">
                  <span>
                    {meta.emoji} {c.memberCount} members · {c.updateCount} updates
                  </span>
                  {c.myRole ? (
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                      {c.myRole.replace('_', ' ')}
                    </span>
                  ) : (
                    <span className="font-bold text-violet-300">Open →</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Clan Detail Modal */}
      <Modal
        open={selectedClanId !== null}
        title={detail ? `${detail.clan.emoji} [${detail.clan.tag}] ${detail.clan.name}` : 'Clan'}
        subtitle={
          detail
            ? `Leader: u/${detail.clan.leaderUsername} · ${detail.clan.memberCount} members`
            : undefined
        }
        size="lg"
        onClose={() => setSelectedClanId(null)}
      >
        {detail ? (
          <div className="flex flex-col gap-4">
            <p className="text-xs text-slate-300">
              {detail.clan.description || 'Official updates from the Leader & Co-Leaders.'}
            </p>

            {/* Join / Leave button */}
            {detail.clan.myRole !== 'LEADER' ? (
              <button
                type="button"
                onClick={async () => {
                  try {
                    if (detail.clan.myRole) await clanApi.leave(detail.clan.clanId);
                    else await clanApi.join(detail.clan.clanId);
                    sfx.join();
                    await loadDetail(detail.clan.clanId);
                    await loadList();
                    notify(detail.clan.myRole ? 'Left clan' : 'Joined clan! You’ll receive updates 🛡️');
                  } catch (err) {
                    notify(err instanceof Error ? err.message : 'Failed');
                  }
                }}
                className={`cursor-pointer rounded-full py-2.5 text-xs font-bold ${
                  detail.clan.myRole
                    ? 'bg-rose-500/20 text-rose-200'
                    : 'vc-gradient-btn text-white'
                }`}
              >
                {detail.clan.myRole ? 'Leave Clan' : 'Join Clan for Updates'}
              </button>
            ) : null}

            {/* Update Composer (Leader & Co-Leader ONLY) */}
            {detail.clan.myRole === 'LEADER' || detail.clan.myRole === 'CO_LEADER' ? (
              <form
                onSubmit={(e) => void handlePostUpdate(e)}
                className="rounded-2xl border border-violet-400/25 bg-violet-500/10 p-3.5"
              >
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-violet-200">
                  📢 Post Official Update (Leader / Co-Leader)
                </p>
                <input
                  required
                  maxLength={80}
                  value={updTitle}
                  onChange={(e) => setUpdTitle(e.target.value)}
                  placeholder="Announcement title..."
                  className="mb-2 h-9 w-full rounded-xl border border-white/10 bg-black/35 px-3 text-xs text-white"
                />
                <textarea
                  required
                  rows={2}
                  maxLength={500}
                  value={updBody}
                  onChange={(e) => setUpdBody(e.target.value)}
                  placeholder="Share news, schedules, or room links with all clan members..."
                  className="mb-2 w-full resize-none rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  className="vc-gradient-btn w-full cursor-pointer rounded-full py-2 text-xs font-bold text-white"
                >
                  Broadcast Update
                </button>
              </form>
            ) : null}

            {/* Updates Feed */}
            <div>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Updates ({detail.updates.length})
              </p>
              {detail.updates.length === 0 ? (
                <p className="rounded-2xl bg-white/[0.03] p-4 text-center text-xs text-slate-400">
                  No updates posted yet.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {detail.updates.map((u) => (
                    <div key={u.updateId} className="rounded-2xl bg-white/[0.04] p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-white">{u.title}</p>
                        <span className="text-[10px] text-slate-500">
                          {formatRelativeTime(u.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">
                        {u.body}
                      </p>
                      <p className="mt-1.5 text-[10px] text-violet-300">
                        u/{u.authorUsername} · {u.authorRole.replace('_', ' ')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Members & Co-Leader Promotion */}
            <div>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Members ({detail.members.length})
              </p>
              <div className="flex flex-col gap-2">
                {detail.members.map((m) => {
                  const canPromote =
                    detail.clan.leaderId === currentUser.redditUserId &&
                    m.role !== 'LEADER';
                  return (
                    <div
                      key={m.redditUserId}
                      className="flex items-center justify-between gap-2 rounded-2xl bg-white/[0.04] p-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedClanId(null);
                          onOpenProfile(m.redditUserId);
                        }}
                        className="flex cursor-pointer items-center gap-2.5 text-left"
                      >
                        <Avatar
                          username={m.username}
                          avatarUrl={m.avatarUrl}
                          seed={m.redditUserId}
                          size="sm"
                        />
                        <div>
                          <p className="text-xs font-bold text-white">
                            u/{m.username}
                          </p>
                          <p
                            className={`text-[10px] font-bold ${
                              m.role === 'LEADER'
                                ? 'text-amber-300'
                                : m.role === 'CO_LEADER'
                                  ? 'text-cyan-300'
                                  : 'text-slate-400'
                            }`}
                          >
                            {m.role.replace('_', ' ')}
                          </p>
                        </div>
                      </button>
                      {canPromote ? (
                        <button
                          type="button"
                          onClick={async () => {
                            const nextRole =
                              m.role === 'CO_LEADER' ? 'MEMBER' : 'CO_LEADER';
                            try {
                              await clanApi.setMemberRole(
                                detail.clan.clanId,
                                m.redditUserId,
                                nextRole
                              );
                              await loadDetail(detail.clan.clanId);
                              notify(
                                nextRole === 'CO_LEADER'
                                  ? `u/${m.username} promoted to Co-Leader!`
                                  : `u/${m.username} moved to Member`
                              );
                            } catch (err) {
                              notify(err instanceof Error ? err.message : 'Failed');
                            }
                          }}
                          className="cursor-pointer rounded-full bg-cyan-500/20 px-3 py-1 text-[10px] font-bold text-cyan-200"
                        >
                          {m.role === 'CO_LEADER' ? 'Demote' : '+ Co-Leader'}
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Create Clan Modal */}
      <Modal
        open={showCreate}
        title="Found a New Clan"
        subtitle="You become Leader and can appoint Co-Leaders to post updates"
        onClose={() => setShowCreate(false)}
      >
        <form onSubmit={(e) => void handleCreate(e)} className="flex flex-col gap-3.5">
          <div className="flex flex-wrap gap-1.5">
            {CLAN_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setEmoji(em)}
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-lg ${
                  emoji === em ? 'bg-violet-500/40 ring-2 ring-violet-400' : 'bg-white/6'
                }`}
              >
                {em}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              required
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Clan Name"
              className="col-span-2 h-10 rounded-2xl border border-white/10 bg-black/35 px-3.5 text-xs text-white"
            />
            <input
              required
              maxLength={6}
              value={tag}
              onChange={(e) => setTag(e.target.value.toUpperCase())}
              placeholder="TAG"
              className="h-10 rounded-2xl border border-white/10 bg-black/35 px-3 font-mono text-xs text-white"
            />
          </div>
          <textarea
            rows={2}
            maxLength={240}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is your clan about?"
            className="w-full resize-none rounded-2xl border border-white/10 bg-black/35 px-3.5 py-2 text-xs text-white"
          />
          <div className="flex flex-wrap gap-1.5">
            {ROOM_CATEGORIES.slice(0, 6).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`cursor-pointer rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                  category === c ? 'bg-violet-500 text-white' : 'bg-white/8 text-slate-300'
                }`}
              >
                {CATEGORY_META[c].emoji} {c}
              </button>
            ))}
          </div>
          <button
            type="submit"
            disabled={name.trim().length < 3}
            className="vc-gradient-btn h-11 cursor-pointer rounded-full text-xs font-bold text-white disabled:opacity-40"
          >
            Launch Clan (+20 Coins)
          </button>
        </form>
      </Modal>
    </div>
  );
};
