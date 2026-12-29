import { redis } from '@devvit/web/server';
import type {
  Clan,
  ClanMember,
  ClanRole,
  ClanUpdate,
} from '../../shared/types/index';
import { isValidCategory, sanitizePlainText } from '../../shared/validators/index';
import type { AuthContext } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { redisKeys } from '../repositories/redisKeys';
import {
  incrementUserStat,
  pushNotification,
  pushSocialActivity,
} from '../repositories/UserRepository';
import { makeId, parseIntSafe } from '../repositories/utils';

const isClanRole = (v: string | undefined): v is ClanRole =>
  v === 'LEADER' || v === 'CO_LEADER' || v === 'MEMBER';

const mapClan = (raw: Record<string, string>): Clan | null => {
  if (!raw.clanId || !raw.communityId) return null;
  return {
    clanId: raw.clanId,
    communityId: raw.communityId,
    name: raw.name ?? 'Clan',
    tag: raw.tag ?? 'CLAN',
    emoji: raw.emoji ?? '🛡️',
    description: raw.description ?? '',
    category: isValidCategory(raw.category) ? raw.category : 'General',
    leaderId: raw.leaderId ?? '',
    leaderUsername: raw.leaderUsername ?? 'leader',
    memberCount: parseIntSafe(raw.memberCount, 1),
    updateCount: parseIntSafe(raw.updateCount, 0),
    createdAt: parseIntSafe(raw.createdAt, Date.now()),
  };
};

const getClanMember = async (
  communityId: string,
  clanId: string,
  userId: string
): Promise<ClanMember | null> => {
  const raw = await redis.hGetAll(redisKeys.clanMemberHash(communityId, clanId, userId));
  if (!raw.redditUserId) return null;
  return {
    clanId,
    redditUserId: raw.redditUserId,
    username: raw.username ?? 'member',
    avatarUrl: raw.avatarUrl ? raw.avatarUrl : null,
    role: isClanRole(raw.role) ? raw.role : 'MEMBER',
    joinedAt: parseIntSafe(raw.joinedAt, Date.now()),
  };
};

const saveClanMember = async (communityId: string, m: ClanMember): Promise<void> => {
  await redis.hSet(redisKeys.clanMemberHash(communityId, m.clanId, m.redditUserId), {
    clanId: m.clanId,
    redditUserId: m.redditUserId,
    username: m.username,
    avatarUrl: m.avatarUrl ?? '',
    role: m.role,
    joinedAt: String(m.joinedAt),
  });
  await redis.zAdd(redisKeys.clanMembersIndex(communityId, m.clanId), {
    member: m.redditUserId,
    score: m.joinedAt,
  });
  await redis.zAdd(redisKeys.userClans(communityId, m.redditUserId), {
    member: m.clanId,
    score: m.joinedAt,
  });
  const count = await redis.zCard(redisKeys.clanMembersIndex(communityId, m.clanId));
  await redis.hSet(redisKeys.clan(communityId, m.clanId), {
    memberCount: String(count),
  });
};

export const createClan = async (
  auth: AuthContext,
  body: Record<string, unknown>
): Promise<Clan> => {
  const name = typeof body.name === 'string' ? sanitizePlainText(body.name) : '';
  if (name.length < 3 || name.length > 40) {
    throw new AppError('VALIDATION_ERROR', 'Clan name must be 3–40 characters.', 400);
  }
  const rawTag = typeof body.tag === 'string' ? body.tag.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() : '';
  const tag = rawTag.slice(0, 6) || 'VIBE';
  const emoji = typeof body.emoji === 'string' && body.emoji.trim() ? body.emoji.trim().slice(0, 4) : '🛡️';
  const description =
    typeof body.description === 'string' ? sanitizePlainText(body.description).slice(0, 240) : '';
  const category = isValidCategory(body.category) ? body.category : 'General';

  const now = Date.now();
  const clanId = makeId('clan');
  await redis.hSet(redisKeys.clan(auth.communityId, clanId), {
    clanId,
    communityId: auth.communityId,
    name,
    tag,
    emoji,
    description,
    category,
    leaderId: auth.redditUserId,
    leaderUsername: auth.username,
    memberCount: '1',
    updateCount: '0',
    createdAt: String(now),
  });
  await redis.zAdd(redisKeys.clansIndex(auth.communityId), {
    member: clanId,
    score: now,
  });

  await saveClanMember(auth.communityId, {
    clanId,
    redditUserId: auth.redditUserId,
    username: auth.username,
    avatarUrl: auth.avatarUrl,
    role: 'LEADER',
    joinedAt: now,
  });

  // Reward coins for starting a clan
  await incrementUserStat(auth.communityId, auth.redditUserId, 'coins', 20);
  await incrementUserStat(auth.communityId, auth.redditUserId, 'reputation', 15);
  await pushSocialActivity(auth.communityId, {
    type: 'ROOM_CREATED',
    actorId: auth.redditUserId,
    actorUsername: auth.username,
    actorAvatarUrl: auth.avatarUrl,
    title: `Clan [${tag}] ${name}`,
    subtitle: 'New clan formed — join for updates!',
    entityId: clanId,
  });

  return {
    clanId,
    communityId: auth.communityId,
    name,
    tag,
    emoji,
    description,
    category,
    leaderId: auth.redditUserId,
    leaderUsername: auth.username,
    memberCount: 1,
    updateCount: 0,
    createdAt: now,
    myRole: 'LEADER',
  };
};

export const listClans = async (auth: AuthContext): Promise<Clan[]> => {
  const rows = await redis.zRange(redisKeys.clansIndex(auth.communityId), 0, 49, {
    by: 'rank',
    reverse: true,
  });
  if (rows.length === 0) return [];
  const clans: Array<Clan | null> = await Promise.all(
    rows.map(async (r): Promise<Clan | null> => {
      const raw = await redis.hGetAll(redisKeys.clan(auth.communityId, r.member));
      const clan = mapClan(raw);
      if (!clan) return null;
      const member = await getClanMember(auth.communityId, clan.clanId, auth.redditUserId);
      return { ...clan, myRole: member?.role ?? null };
    })
  );
  return clans.filter((c): c is Clan => c !== null);
};

export const getClanDetails = async (
  auth: AuthContext,
  clanId: string
): Promise<{ clan: Clan; members: ClanMember[]; updates: ClanUpdate[] }> => {
  const raw = await redis.hGetAll(redisKeys.clan(auth.communityId, clanId));
  const clan = mapClan(raw);
  if (!clan) throw new AppError('CLAN_NOT_FOUND', 'Clan not found.', 404);

  const [myMember, memberRows, updateRows] = await Promise.all([
    getClanMember(auth.communityId, clanId, auth.redditUserId),
    redis.zRange(redisKeys.clanMembersIndex(auth.communityId, clanId), 0, 99, {
      by: 'rank',
    }),
    redis.zRange(redisKeys.clanUpdatesIndex(auth.communityId, clanId), 0, 29, {
      by: 'rank',
      reverse: true,
    }),
  ]);

  const membersRaw = await Promise.all(
    memberRows.map((r) => getClanMember(auth.communityId, clanId, r.member))
  );
  const roleRank: Record<ClanRole, number> = { LEADER: 0, CO_LEADER: 1, MEMBER: 2 };
  const members = membersRaw
    .filter((m): m is ClanMember => m !== null)
    .sort((a, b) => roleRank[a.role] - roleRank[b.role] || a.joinedAt - b.joinedAt);

const isClanUpdate = (v: unknown): v is ClanUpdate =>
  typeof v === 'object' &&
  v !== null &&
  'updateId' in v &&
  'clanId' in v &&
  'title' in v &&
  'body' in v;

  const updates: ClanUpdate[] = [];
  if (updateRows.length > 0) {
    const rawUpdates = await redis.hMGet(
      redisKeys.clanUpdatesData(auth.communityId, clanId),
      updateRows.map((r) => r.member)
    );
    for (const s of rawUpdates) {
      if (!s) continue;
      try {
        const parsed: unknown = JSON.parse(s);
        if (isClanUpdate(parsed)) {
          updates.push(parsed);
        }
      } catch {
        // skip
      }
    }
  }

  return {
    clan: { ...clan, myRole: myMember?.role ?? null },
    members,
    updates,
  };
};

export const joinOrLeaveClan = async (
  auth: AuthContext,
  clanId: string,
  join: boolean
): Promise<Clan> => {
  const raw = await redis.hGetAll(redisKeys.clan(auth.communityId, clanId));
  const clan = mapClan(raw);
  if (!clan) throw new AppError('CLAN_NOT_FOUND', 'Clan not found.', 404);

  const existing = await getClanMember(auth.communityId, clanId, auth.redditUserId);
  if (join) {
    if (!existing) {
      await saveClanMember(auth.communityId, {
        clanId,
        redditUserId: auth.redditUserId,
        username: auth.username,
        avatarUrl: auth.avatarUrl,
        role: clan.leaderId === auth.redditUserId ? 'LEADER' : 'MEMBER',
        joinedAt: Date.now(),
      });
    }
  } else {
    if (existing?.role === 'LEADER') {
      throw new AppError('FORBIDDEN', 'The clan leader cannot leave without transferring leadership.', 403);
    }
    await Promise.all([
      redis.del(redisKeys.clanMemberHash(auth.communityId, clanId, auth.redditUserId)),
      redis.zRem(redisKeys.clanMembersIndex(auth.communityId, clanId), [auth.redditUserId]),
      redis.zRem(redisKeys.userClans(auth.communityId, auth.redditUserId), [clanId]),
    ]);
    const count = await redis.zCard(redisKeys.clanMembersIndex(auth.communityId, clanId));
    await redis.hSet(redisKeys.clan(auth.communityId, clanId), {
      memberCount: String(count),
    });
  }

  const fresh = await getClanDetails(auth, clanId);
  return fresh.clan;
};

export const postClanUpdate = async (
  auth: AuthContext,
  clanId: string,
  body: Record<string, unknown>
): Promise<ClanUpdate> => {
  const raw = await redis.hGetAll(redisKeys.clan(auth.communityId, clanId));
  const clan = mapClan(raw);
  if (!clan) throw new AppError('CLAN_NOT_FOUND', 'Clan not found.', 404);

  const member = await getClanMember(auth.communityId, clanId, auth.redditUserId);
  if (!member || (member.role !== 'LEADER' && member.role !== 'CO_LEADER')) {
    throw new AppError(
      'FORBIDDEN',
      'Only the Clan Leader or Co-Leader can post updates.',
      403
    );
  }

  const title = typeof body.title === 'string' ? sanitizePlainText(body.title).slice(0, 80) : '';
  const text = typeof body.body === 'string' ? sanitizePlainText(body.body).slice(0, 500) : '';
  if (!title || !text) {
    throw new AppError('VALIDATION_ERROR', 'Update title and message are required.', 400);
  }

  const update: ClanUpdate = {
    updateId: makeId('cupd'),
    clanId,
    authorId: auth.redditUserId,
    authorUsername: auth.username,
    authorRole: member.role,
    title,
    body: text,
    createdAt: Date.now(),
  };

  await redis.hSet(redisKeys.clanUpdatesData(auth.communityId, clanId), {
    [update.updateId]: JSON.stringify(update),
  });
  await redis.zAdd(redisKeys.clanUpdatesIndex(auth.communityId, clanId), {
    member: update.updateId,
    score: update.createdAt,
  });
  await redis.hIncrBy(redisKeys.clan(auth.communityId, clanId), 'updateCount', 1);

  // Notify all clan members (bounded to 80)
  const memberRows = await redis.zRange(
    redisKeys.clanMembersIndex(auth.communityId, clanId),
    0,
    79,
    { by: 'rank' }
  );
  await Promise.all(
    memberRows
      .filter((r) => r.member !== auth.redditUserId)
      .map((r) =>
        pushNotification(auth.communityId, r.member, {
          type: 'EVENT_CREATED',
          title: `[${clan.tag}] ${title}`,
          body: `u/${auth.username}: ${text.slice(0, 100)}`,
          entityId: clanId,
        })
      )
  );

  return update;
};

export const updateClanMemberRole = async (
  auth: AuthContext,
  clanId: string,
  targetUserId: string,
  roleRaw: unknown
): Promise<ClanMember> => {
  if (roleRaw !== 'CO_LEADER' && roleRaw !== 'MEMBER') {
    throw new AppError('VALIDATION_ERROR', 'Role must be CO_LEADER or MEMBER.', 400);
  }
  const actor = await getClanMember(auth.communityId, clanId, auth.redditUserId);
  if (actor?.role !== 'LEADER') {
    throw new AppError('FORBIDDEN', 'Only the Clan Leader can promote or demote members.', 403);
  }
  const target = await getClanMember(auth.communityId, clanId, targetUserId);
  if (!target) throw new AppError('MEMBER_NOT_FOUND', 'Member not in clan.', 404);
  if (target.role === 'LEADER') {
    throw new AppError('FORBIDDEN', 'Cannot change the leader role.', 403);
  }
  const updated: ClanMember = { ...target, role: roleRaw };
  await saveClanMember(auth.communityId, updated);
  return updated;
};
