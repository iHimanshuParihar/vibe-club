import { LIMITS, ROOM_RANKS } from '../../shared/constants/index';
import type { RoomRankId } from '../../shared/constants/index';
import type {
  PaginatedResult,
  Room,
  RoomMember,
  RoomRole,
  RoomStatus,
} from '../../shared/types/index';
import {
  isValidCategory,
  isValidRoomRole,
  sanitizePlainText,
  validateCreateRoomInput,
} from '../../shared/validators/index';
import type { AuthContext } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import {
  addOrUpdateRoomMember,
  computeTrendingScore,
  getActiveRoomIds,
  getRoomById,
  getRoomIdByInviteCode,
  getRoomMember,
  getRoomMembers,
  isUserBannedFromRoom,
  refreshRoomTrending,
  removeRoomFromPublicIndexes,
  removeRoomMember,
  saveRoom,
  updateRoomFields,
} from '../repositories/RoomRepository';
import {
  addHistoryRoom,
  addHostedRoom,
  getFavoriteRoomIds,
  getFollowerIds,
  getHistoryRoomIds,
  getHostedRoomIds,
  incrementUserStat,
  pushNotification,
  pushSocialActivity,
} from '../repositories/UserRepository';
import { makeId, makeInviteCode } from '../repositories/utils';
import { publishCommunityEvent, publishRoomEvent } from './RealtimeService';
import { evaluateAndAwardBadges } from './UserService';
import { saveMessage } from '../repositories/ChatRepository';

export const hasModPower = (role: RoomRole | null | undefined, isSubredditMod: boolean): boolean =>
  isSubredditMod || role === 'HOST' || role === 'CO_HOST' || role === 'MODERATOR';

export const isHostOrCoHost = (role: RoomRole | null | undefined, isSubredditMod: boolean): boolean =>
  isSubredditMod || role === 'HOST' || role === 'CO_HOST';

const postSystemMessage = async (
  communityId: string,
  roomId: string,
  content: string
): Promise<void> => {
  const msg = {
    messageId: makeId('sys'),
    roomId,
    communityId,
    redditUserId: 'system',
    username: 'VIBE CLUB',
    avatarUrl: null,
    role: 'HOST' as const,
    content,
    type: 'SYSTEM' as const,
    replyTo: null,
    createdAt: Date.now(),
    editedAt: null,
    deletedAt: null,
  };
  await saveMessage(msg);
  await publishRoomEvent(roomId, 'CHAT_MESSAGE', msg.messageId, {
    roomId,
    type: 'SYSTEM',
  });
};

export const createRoom = async (
  auth: AuthContext,
  rawBody: unknown
): Promise<Room> => {
  const parsed = validateCreateRoomInput(rawBody);
  if (!parsed.ok) {
    throw new AppError('VALIDATION_ERROR', parsed.message, 400);
  }
  const input = parsed.value;

  // Enforce per-user active hosted room limit
  const hostedIds = await getHostedRoomIds(auth.communityId, auth.redditUserId);
  const hostedRooms = await Promise.all(
    hostedIds.slice(0, 10).map((id) => getRoomById(auth.communityId, id))
  );
  const activeHosted = hostedRooms.filter((r) => r && r.status !== 'ENDED').length;
  if (activeHosted >= LIMITS.MAX_ACTIVE_ROOMS_PER_USER) {
    throw new AppError(
      'ROOM_LIMIT_REACHED',
      `You can host up to ${LIMITS.MAX_ACTIVE_ROOMS_PER_USER} active rooms at a time. End an older room first.`,
      429
    );
  }

  const now = Date.now();
  const roomId = makeId('room');
  const inviteCode = input.visibility === 'PRIVATE' ? makeInviteCode() : null;

  const room: Room = {
    roomId,
    communityId: auth.communityId,
    title: input.title,
    description: input.description,
    category: input.category,
    visibility: input.visibility,
    hostId: auth.redditUserId,
    hostUsername: auth.username,
    hostAvatarUrl: auth.avatarUrl,
    coHostIds: [],
    moderatorIds: [],
    maxParticipants: input.maxParticipants,
    participantCount: 1,
    messageCount: 0,
    slowModeSec: input.slowModeSec,
    rules: input.rules,
    status: 'LIVE',
    pinnedMessageId: null,
    scheduledStartAt: input.scheduledStartAt,
    trendingScore: computeTrendingScore({
      participantCount: 1,
      messageCount: 0,
      createdAt: now,
      updatedAt: now,
      status: 'LIVE',
    }),
    createdAt: now,
    updatedAt: now,
    endedAt: null,
  };

  await saveRoom(room, inviteCode);

  const hostMember: RoomMember = {
    roomId,
    redditUserId: auth.redditUserId,
    username: auth.username,
    avatarUrl: auth.avatarUrl,
    role: 'HOST',
    joinedAt: now,
    isMuted: false,
    muteExpiresAt: null,
  };
  await addOrUpdateRoomMember(auth.communityId, hostMember);
  await addHostedRoom(auth.communityId, auth.redditUserId, roomId);
  await addHistoryRoom(auth.communityId, auth.redditUserId, roomId, room.category);
  await incrementUserStat(auth.communityId, auth.redditUserId, 'roomsHosted', 1);
  await incrementUserStat(auth.communityId, auth.redditUserId, 'roomsJoined', 1);
  await incrementUserStat(auth.communityId, auth.redditUserId, 'reputation', 15);
  await incrementUserStat(auth.communityId, auth.redditUserId, 'coins', 25);
  await evaluateAndAwardBadges(auth.communityId, auth.redditUserId);

  await postSystemMessage(
    auth.communityId,
    roomId,
    `u/${auth.username} started "${room.title}". Be kind & keep the vibe good! ✨`
  );

  if (room.visibility === 'COMMUNITY') {
    await pushSocialActivity(auth.communityId, {
      type: 'ROOM_CREATED',
      actorId: auth.redditUserId,
      actorUsername: auth.username,
      actorAvatarUrl: auth.avatarUrl,
      title: room.title,
      subtitle: `New ${room.category} room is live`,
      entityId: roomId,
    });

    // Notify followers (bounded)
    const followers = await getFollowerIds(auth.communityId, auth.redditUserId, 50);
    await Promise.all(
      followers.map((fId) =>
        pushNotification(auth.communityId, fId, {
          type: 'ROOM_STARTED',
          title: `u/${auth.username} went live!`,
          body: room.title,
          entityId: roomId,
        })
      )
    );

    await publishCommunityEvent(auth.communityId, 'ROOM_CREATED', roomId, {
      title: room.title,
      category: room.category,
      hostUsername: auth.username,
    });
  }

  return {
    ...room,
    inviteCode,
    isJoined: true,
    isFavorited: false,
    myRole: 'HOST',
    isMuted: false,
    muteExpiresAt: null,
  };
};

export const listRooms = async (
  auth: AuthContext,
  params: {
    search?: string;
    category?: string;
    sort?: 'active' | 'trending' | 'newest';
    offset?: number;
    limit?: number;
    scope?: 'all' | 'favorites' | 'history' | 'hosted';
  }
): Promise<PaginatedResult<Room>> => {
  const favIds = await getFavoriteRoomIds(auth.communityId, auth.redditUserId);
  const favSet = new Set(favIds);

  if (params.scope === 'favorites' || params.scope === 'history' || params.scope === 'hosted') {
    const ids =
      params.scope === 'favorites'
        ? favIds
        : params.scope === 'history'
          ? await getHistoryRoomIds(auth.communityId, auth.redditUserId)
          : await getHostedRoomIds(auth.communityId, auth.redditUserId);
    const rooms = await Promise.all(
      ids.map((id) => getRoomById(auth.communityId, id))
    );
    const filtered = rooms
      .filter((r): r is Room => {
        if (!r) return false;
        if (r.visibility === 'PRIVATE' && r.hostId !== auth.redditUserId) return false;
        return params.scope === 'hosted' ? true : r.status !== 'ENDED';
      })
      .map((r) => ({ ...r, isFavorited: favSet.has(r.roomId) }));

    return {
      items: filtered,
      nextCursor: null,
      hasMore: false,
      total: filtered.length,
    };
  }

  const limit = Math.min(30, Math.max(1, params.limit ?? LIMITS.ROOMS_PER_PAGE));
  const offset = Math.max(0, params.offset ?? 0);
  const category =
    params.category && params.category !== 'All' && isValidCategory(params.category)
      ? params.category
      : undefined;
  const searchTerm = params.search ? params.search.trim().toLowerCase() : '';

  const fetchLimit = searchTerm ? 50 : limit;
  const fetchOffset = searchTerm ? 0 : offset;

  const { ids, total } = await getActiveRoomIds(
    auth.communityId,
    fetchOffset,
    fetchLimit,
    params.sort ?? 'active',
    category
  );

  const fetched = await Promise.all(
    ids.map((id) => getRoomById(auth.communityId, id))
  );

  let items = fetched
    .filter(
      (r): r is Room =>
        r !== null && r.visibility === 'COMMUNITY' && r.status !== 'ENDED'
    )
    .map((r) => ({ ...r, isFavorited: favSet.has(r.roomId) }));

  if (searchTerm) {
    items = items.filter(
      (r) =>
        r.title.toLowerCase().includes(searchTerm) ||
        r.description.toLowerCase().includes(searchTerm) ||
        r.hostUsername.toLowerCase().includes(searchTerm) ||
        r.category.toLowerCase().includes(searchTerm)
    );
    if (params.sort === 'trending') {
      items.sort((a, b) => b.trendingScore - a.trendingScore);
    } else if (params.sort === 'newest') {
      items.sort((a, b) => b.createdAt - a.createdAt);
    }
    const paged = items.slice(offset, offset + limit);
    return {
      items: paged,
      hasMore: offset + limit < items.length,
      nextCursor: offset + limit < items.length ? offset + limit : null,
      total: items.length,
    };
  }

  if (params.sort === 'newest') {
    items.sort((a, b) => b.createdAt - a.createdAt);
  }

  return {
    items,
    hasMore: offset + fetchLimit < total,
    nextCursor: offset + fetchLimit < total ? offset + fetchLimit : null,
    total,
  };
};

export const getRoomDetails = async (
  auth: AuthContext,
  roomId: string,
  inviteCode?: string
): Promise<Room> => {
  const room = await getRoomById(auth.communityId, roomId, true);
  if (!room) {
    throw new AppError('ROOM_NOT_FOUND', 'This room does not exist.', 404);
  }

  const member = await getRoomMember(auth.communityId, roomId, auth.redditUserId);
  const canSeePrivate =
    room.visibility === 'COMMUNITY' ||
    room.hostId === auth.redditUserId ||
    member !== null ||
    auth.isSubredditMod ||
    (inviteCode !== undefined &&
      room.inviteCode !== undefined &&
      room.inviteCode !== null &&
      inviteCode.trim().toUpperCase() === room.inviteCode.toUpperCase());

  if (!canSeePrivate) {
    throw new AppError(
      'PRIVATE_ROOM',
      'This room is private. Enter a valid invite code to view it.',
      403
    );
  }

  const favIds = await getFavoriteRoomIds(auth.communityId, auth.redditUserId);
  const showInvite =
    room.visibility === 'PRIVATE' &&
    (room.hostId === auth.redditUserId ||
      auth.isSubredditMod ||
      member?.role === 'CO_HOST');

  const safeRoom: Room = {
    ...room,
    inviteCode: showInvite ? (room.inviteCode ?? null) : null,
    isJoined: member !== null,
    isFavorited: favIds.includes(roomId),
    myRole: member?.role ?? null,
    isMuted: member?.isMuted ?? false,
    muteExpiresAt: member?.muteExpiresAt ?? null,
    canSpeak: member?.canSpeak ?? false,
    handRaised: member?.handRaised ?? false,
  };

  return safeRoom;
};

export const joinRoom = async (
  auth: AuthContext,
  roomId: string,
  inviteCode?: string
): Promise<Room> => {
  const room = await getRoomById(auth.communityId, roomId, true);
  if (!room) {
    throw new AppError('ROOM_NOT_FOUND', 'Room not found.', 404);
  }
  if (room.status === 'ENDED') {
    throw new AppError('ROOM_ENDED', 'This hangout has already ended.', 409);
  }

  const banned = await isUserBannedFromRoom(auth.communityId, roomId, auth.redditUserId);
  if (banned && !auth.isSubredditMod) {
    throw new AppError('ROOM_BANNED', 'You have been banned from this room.', 403);
  }

  const existing = await getRoomMember(auth.communityId, roomId, auth.redditUserId);

  if (!existing) {
    if (room.status === 'LOCKED' && !auth.isSubredditMod) {
      throw new AppError(
        'ROOM_LOCKED',
        'This room is currently locked to new members.',
        403
      );
    }
    if (
      room.visibility === 'PRIVATE' &&
      room.hostId !== auth.redditUserId &&
      !auth.isSubredditMod
    ) {
      const valid =
        inviteCode !== undefined &&
        room.inviteCode !== null &&
        room.inviteCode !== undefined &&
        inviteCode.trim().toUpperCase() === room.inviteCode.toUpperCase();
      if (!valid) {
        throw new AppError(
          'INVALID_INVITE',
          'A valid invite code is required to join this private room.',
          403
        );
      }
    }

    if (room.participantCount >= room.maxParticipants && !auth.isSubredditMod) {
      throw new AppError('ROOM_FULL', 'This room is at max capacity.', 409);
    }

    const role: RoomRole =
      room.hostId === auth.redditUserId
        ? 'HOST'
        : room.coHostIds.includes(auth.redditUserId)
          ? 'CO_HOST'
          : room.moderatorIds.includes(auth.redditUserId)
            ? 'MODERATOR'
            : 'MEMBER';

    await addOrUpdateRoomMember(auth.communityId, {
      roomId,
      redditUserId: auth.redditUserId,
      username: auth.username,
      avatarUrl: auth.avatarUrl,
      role,
      joinedAt: Date.now(),
      isMuted: false,
      muteExpiresAt: null,
    });
    await addHistoryRoom(auth.communityId, auth.redditUserId, roomId, room.category);
    await incrementUserStat(auth.communityId, auth.redditUserId, 'roomsJoined', 1);
    await incrementUserStat(auth.communityId, auth.redditUserId, 'reputation', 2);
    await evaluateAndAwardBadges(auth.communityId, auth.redditUserId);
    await refreshRoomTrending(auth.communityId, roomId);
    await postSystemMessage(
      auth.communityId,
      roomId,
      `u/${auth.username} joined the vibe`
    );
    await publishRoomEvent(roomId, 'USER_JOINED', auth.redditUserId, {
      username: auth.username,
      roomId,
    });
    if (room.visibility === 'COMMUNITY') {
      await publishCommunityEvent(auth.communityId, 'ROOM_UPDATED', roomId, {});
    }
  }

  return getRoomDetails(auth, roomId, inviteCode);
};

export const joinByInviteCode = async (
  auth: AuthContext,
  inviteCode: string
): Promise<Room> => {
  const roomId = await getRoomIdByInviteCode(auth.communityId, inviteCode);
  if (!roomId) {
    throw new AppError('INVALID_INVITE', 'No room matched that invite code.', 404);
  }
  return joinRoom(auth, roomId, inviteCode);
};

export const leaveRoom = async (
  auth: AuthContext,
  roomId: string
): Promise<void> => {
  const room = await getRoomById(auth.communityId, roomId);
  if (!room) return;
  const member = await getRoomMember(auth.communityId, roomId, auth.redditUserId);
  if (!member) return;
  await removeRoomMember(auth.communityId, roomId, auth.redditUserId);
  await refreshRoomTrending(auth.communityId, roomId);
  await publishRoomEvent(roomId, 'USER_LEFT', auth.redditUserId, {
    username: auth.username,
    roomId,
  });
  if (room.visibility === 'COMMUNITY') {
    await publishCommunityEvent(auth.communityId, 'ROOM_UPDATED', roomId, {});
  }
};

export const updateRoomSettings = async (
  auth: AuthContext,
  roomId: string,
  body: Record<string, unknown>
): Promise<Room> => {
  const room = await getRoomById(auth.communityId, roomId);
  if (!room) throw new AppError('ROOM_NOT_FOUND', 'Room not found.', 404);
  const member = await getRoomMember(auth.communityId, roomId, auth.redditUserId);
  if (!isHostOrCoHost(member?.role, auth.isSubredditMod)) {
    throw new AppError('FORBIDDEN', 'Only the host or co-host can edit this room.', 403);
  }

  const updates: Record<string, string> = { updatedAt: String(Date.now()) };
  if (typeof body.title === 'string') {
    const title = sanitizePlainText(body.title);
    if (title.length < 3 || title.length > LIMITS.ROOM_TITLE_MAX) {
      throw new AppError('VALIDATION_ERROR', `Title must be 3–${LIMITS.ROOM_TITLE_MAX} chars.`, 400);
    }
    updates.title = title;
  }
  if (typeof body.description === 'string') {
    const desc = sanitizePlainText(body.description);
    if (desc.length > LIMITS.ROOM_DESC_MAX) {
      throw new AppError('VALIDATION_ERROR', `Description max ${LIMITS.ROOM_DESC_MAX} chars.`, 400);
    }
    updates.description = desc;
  }
  if (typeof body.rules === 'string') {
    const rules = sanitizePlainText(body.rules);
    if (rules.length > LIMITS.ROOM_RULES_MAX) {
      throw new AppError('VALIDATION_ERROR', `Rules max ${LIMITS.ROOM_RULES_MAX} chars.`, 400);
    }
    updates.rules = rules;
  }
  if (typeof body.slowModeSec === 'number' && Number.isFinite(body.slowModeSec)) {
    updates.slowModeSec = String(Math.max(0, Math.min(60, Math.floor(body.slowModeSec))));
  }
  if (
    body.status === 'LIVE' ||
    body.status === 'PAUSED' ||
    body.status === 'LOCKED'
  ) {
    const nextStatus: RoomStatus = body.status;
    updates.status = nextStatus;
  }
  if (body.chatMode === 'ALL' || body.chatMode === 'SPEAKERS_ONLY') {
    updates.chatMode = body.chatMode;
  }

  await updateRoomFields(auth.communityId, roomId, updates);
  await publishRoomEvent(roomId, 'ROOM_UPDATED', roomId, {
    status: updates.status ?? room.status,
  });
  if (room.visibility === 'COMMUNITY') {
    await publishCommunityEvent(auth.communityId, 'ROOM_UPDATED', roomId, {});
  }
  return getRoomDetails(auth, roomId);
};

export const endRoom = async (
  auth: AuthContext,
  roomId: string
): Promise<Room> => {
  const room = await getRoomById(auth.communityId, roomId);
  if (!room) throw new AppError('ROOM_NOT_FOUND', 'Room not found.', 404);
  if (room.hostId !== auth.redditUserId && !auth.isSubredditMod) {
    throw new AppError('FORBIDDEN', 'Only the host can end this room.', 403);
  }
  const now = Date.now();
  await updateRoomFields(auth.communityId, roomId, {
    status: 'ENDED',
    endedAt: String(now),
    updatedAt: String(now),
    trendingScore: '0',
  });
  await removeRoomFromPublicIndexes(auth.communityId, roomId, room.category);
  await postSystemMessage(
    auth.communityId,
    roomId,
    `This room was ended by u/${auth.username}. Thanks for hanging out! 💜`
  );
  await publishRoomEvent(roomId, 'ROOM_ENDED', roomId, {
    endedBy: auth.username,
  });
  if (room.visibility === 'COMMUNITY') {
    await publishCommunityEvent(auth.communityId, 'ROOM_ENDED', roomId, {});
  }
  return getRoomDetails(auth, roomId);
};

export const updateMemberRole = async (
  auth: AuthContext,
  roomId: string,
  targetUserId: string,
  nextRoleRaw: unknown
): Promise<RoomMember> => {
  if (!isValidRoomRole(nextRoleRaw) || nextRoleRaw === 'HOST') {
    throw new AppError('VALIDATION_ERROR', 'Invalid role selection.', 400);
  }
  const room = await getRoomById(auth.communityId, roomId);
  if (!room) throw new AppError('ROOM_NOT_FOUND', 'Room not found.', 404);
  if (room.hostId !== auth.redditUserId && !auth.isSubredditMod) {
    throw new AppError('FORBIDDEN', 'Only the host can assign roles.', 403);
  }
  if (targetUserId === room.hostId) {
    throw new AppError('FORBIDDEN', 'Cannot change the host role.', 403);
  }
  const target = await getRoomMember(auth.communityId, roomId, targetUserId);
  if (!target) throw new AppError('MEMBER_NOT_FOUND', 'Member is not in this room.', 404);

  const coHostSet = new Set(room.coHostIds);
  const modSet = new Set(room.moderatorIds);
  coHostSet.delete(targetUserId);
  modSet.delete(targetUserId);
  if (nextRoleRaw === 'CO_HOST') coHostSet.add(targetUserId);
  if (nextRoleRaw === 'MODERATOR') modSet.add(targetUserId);

  const updated: RoomMember = { ...target, role: nextRoleRaw };
  await addOrUpdateRoomMember(auth.communityId, updated);
  await updateRoomFields(auth.communityId, roomId, {
    coHostIds: Array.from(coHostSet).join(','),
    moderatorIds: Array.from(modSet).join(','),
  });
  await postSystemMessage(
    auth.communityId,
    roomId,
    `u/${target.username} is now ${nextRoleRaw.replace('_', ' ')}`
  );
  await publishRoomEvent(roomId, 'MEMBER_ROLE_UPDATED', targetUserId, {
    role: nextRoleRaw,
  });
  return updated;
};

export const listRoomMembers = async (
  auth: AuthContext,
  roomId: string
): Promise<RoomMember[]> => {
  await getRoomDetails(auth, roomId);
  return getRoomMembers(auth.communityId, roomId);
};

export const setHandRaised = async (
  auth: AuthContext,
  roomId: string,
  raised: boolean
): Promise<RoomMember> => {
  const room = await getRoomById(auth.communityId, roomId);
  if (!room) throw new AppError('ROOM_NOT_FOUND', 'Room not found.', 404);
  const member = await getRoomMember(auth.communityId, roomId, auth.redditUserId);
  if (!member) throw new AppError('NOT_JOINED', 'Join the room first.', 403);
  const updated: RoomMember = { ...member, handRaised: raised };
  await addOrUpdateRoomMember(auth.communityId, updated);
  await publishRoomEvent(roomId, 'STAGE_UPDATED', auth.redditUserId, {
    handRaised: raised,
    username: auth.username,
  });
  return updated;
};

export const setSpeakerPermission = async (
  auth: AuthContext,
  roomId: string,
  targetUserId: string,
  canSpeak: boolean
): Promise<RoomMember> => {
  const room = await getRoomById(auth.communityId, roomId);
  if (!room) throw new AppError('ROOM_NOT_FOUND', 'Room not found.', 404);
  const actor = await getRoomMember(auth.communityId, roomId, auth.redditUserId);
  if (!hasModPower(actor?.role, auth.isSubredditMod)) {
    throw new AppError(
      'FORBIDDEN',
      'Only hosts or moderators can manage stage speakers.',
      403
    );
  }
  const target = await getRoomMember(auth.communityId, roomId, targetUserId);
  if (!target) throw new AppError('MEMBER_NOT_FOUND', 'Member not in room.', 404);

  const updated: RoomMember = {
    ...target,
    canSpeak,
    handRaised: canSpeak ? false : target.handRaised,
  };
  await addOrUpdateRoomMember(auth.communityId, updated);
  await postSystemMessage(
    auth.communityId,
    roomId,
    canSpeak
      ? `u/${target.username} was invited onto the stage 🎙️`
      : `u/${target.username} moved back to the audience`
  );
  await publishRoomEvent(roomId, 'STAGE_UPDATED', targetUserId, {
    canSpeak,
    username: target.username,
  });
  return updated;
};

export const setMemberRank = async (
  auth: AuthContext,
  roomId: string,
  targetUserId: string,
  rankRaw: unknown
): Promise<RoomMember> => {
  const matched =
    typeof rankRaw === 'string'
      ? ROOM_RANKS.find((r) => r.id === rankRaw)
      : undefined;
  if (!matched) {
    throw new AppError('VALIDATION_ERROR', 'Choose a valid room rank.', 400);
  }
  const rank: RoomRankId = matched.id;
  const room = await getRoomById(auth.communityId, roomId);
  if (!room) throw new AppError('ROOM_NOT_FOUND', 'Room not found.', 404);
  if (room.hostId !== auth.redditUserId && !auth.isSubredditMod) {
    throw new AppError('FORBIDDEN', 'Only the room host can promote ranks.', 403);
  }
  const target = await getRoomMember(auth.communityId, roomId, targetUserId);
  if (!target) throw new AppError('MEMBER_NOT_FOUND', 'Member not in room.', 404);

  const updated: RoomMember = { ...target, rank };
  await addOrUpdateRoomMember(auth.communityId, updated);
  await postSystemMessage(
    auth.communityId,
    roomId,
    `u/${target.username} was promoted to ${rank} rank! ⭐`
  );
  await publishRoomEvent(roomId, 'MEMBER_ROLE_UPDATED', targetUserId, { rank });
  return updated;
};
