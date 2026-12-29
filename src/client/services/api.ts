import type { GiftId, RoomRankId } from '../../shared/constants/index';
import type {
  ApiResponse,
  ChatMessage,
  Clan,
  ClanMember,
  ClanRole,
  ClanUpdate,
  CommunityInfo,
  CurrentUserProfile,
  EventItem,
  EventStatus,
  GameSession,
  GameType,
  GiftTransaction,
  HomeFeedData,
  MessageAttachment,
  ModActionLog,
  NotificationItem,
  PaginatedResult,
  PublicUser,
  ReactionSummary,
  ReportItem,
  ReportReason,
  RewardStatus,
  Room,
  RoomChatMode,
  RoomMember,
  RoomRole,
  RoomStatus,
  ScenarioSubmission,
} from '../../shared/types/index';
import type { CreateEventInput, CreateRoomInput } from '../../shared/validators/index';

export class ApiClientError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const request = async <T>(
  path: string,
  options?: RequestInit
): Promise<T> => {
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });

  const payload = (await res.json()) as ApiResponse<T>;
  if (!res.ok || !payload.success) {
    if (!payload.success) {
      throw new ApiClientError(payload.error.code, payload.error.message);
    }
    throw new ApiClientError('HTTP_ERROR', `Request failed (${res.status})`);
  }
  return payload.data;
};

export const userApi = {
  getMe: () => request<CurrentUserProfile>('/api/me'),
  getCommunity: () => request<CommunityInfo>('/api/community'),
  getHomeFeed: () => request<HomeFeedData>('/api/home'),
  getUser: (userId: string) =>
    request<PublicUser>(`/api/users/${encodeURIComponent(userId)}`),
  follow: (userId: string) =>
    request<{ isFollowing: boolean; target: PublicUser }>(
      `/api/users/${encodeURIComponent(userId)}/follow`,
      { method: 'POST' }
    ),
  unfollow: (userId: string) =>
    request<{ isFollowing: boolean; target: PublicUser }>(
      `/api/users/${encodeURIComponent(userId)}/follow`,
      { method: 'DELETE' }
    ),
  getFollowing: () => request<PublicUser[]>('/api/me/following'),
  getPopularHosts: () => request<PublicUser[]>('/api/hosts'),
  getFavorites: () => request<Room[]>('/api/me/favorites'),
  getHistory: () => request<Room[]>('/api/me/history'),
  getHosted: () => request<Room[]>('/api/me/hosted'),
  addFavorite: (roomId: string) =>
    request<{ roomId: string; isFavorited: boolean }>(
      `/api/me/favorites/${encodeURIComponent(roomId)}`,
      { method: 'POST' }
    ),
  removeFavorite: (roomId: string) =>
    request<{ roomId: string; isFavorited: boolean }>(
      `/api/me/favorites/${encodeURIComponent(roomId)}`,
      { method: 'DELETE' }
    ),
  getNotifications: () => request<NotificationItem[]>('/api/me/notifications'),
  markNotificationsRead: () =>
    request<{ read: boolean }>('/api/me/notifications/read', { method: 'POST' }),
};

export const roomApi = {
  list: (params: {
    search?: string;
    category?: string;
    sort?: 'active' | 'trending' | 'newest';
    offset?: number;
    limit?: number;
  }) => {
    const q = new URLSearchParams();
    if (params.search) q.set('search', params.search);
    if (params.category) q.set('category', params.category);
    if (params.sort) q.set('sort', params.sort);
    if (params.offset !== undefined) q.set('offset', String(params.offset));
    if (params.limit !== undefined) q.set('limit', String(params.limit));
    return request<PaginatedResult<Room>>(`/api/rooms?${q.toString()}`);
  },
  get: (roomId: string, inviteCode?: string) => {
    const q = inviteCode ? `?inviteCode=${encodeURIComponent(inviteCode)}` : '';
    return request<Room>(`/api/rooms/${encodeURIComponent(roomId)}${q}`);
  },
  create: (input: CreateRoomInput) =>
    request<Room>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  join: (roomId: string, inviteCode?: string) =>
    request<Room>(`/api/rooms/${encodeURIComponent(roomId)}/join`, {
      method: 'POST',
      body: JSON.stringify(inviteCode ? { inviteCode } : {}),
    }),
  joinByCode: (inviteCode: string) =>
    request<Room>('/api/rooms/join-by-code', {
      method: 'POST',
      body: JSON.stringify({ inviteCode }),
    }),
  leave: (roomId: string) =>
    request<{ left: boolean }>(`/api/rooms/${encodeURIComponent(roomId)}/leave`, {
      method: 'POST',
    }),
  end: (roomId: string) =>
    request<Room>(`/api/rooms/${encodeURIComponent(roomId)}/end`, {
      method: 'POST',
    }),
  update: (
    roomId: string,
    patch: {
      title?: string;
      description?: string;
      rules?: string;
      slowModeSec?: number;
      status?: RoomStatus;
      chatMode?: RoomChatMode;
    }
  ) =>
    request<Room>(`/api/rooms/${encodeURIComponent(roomId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  getMembers: (roomId: string) =>
    request<RoomMember[]>(`/api/rooms/${encodeURIComponent(roomId)}/members`),
  setMemberRole: (roomId: string, userId: string, role: RoomRole) =>
    request<RoomMember>(
      `/api/rooms/${encodeURIComponent(roomId)}/members/${encodeURIComponent(userId)}/role`,
      { method: 'PATCH', body: JSON.stringify({ role }) }
    ),
  setHandRaised: (roomId: string, raised: boolean) =>
    request<RoomMember>(`/api/rooms/${encodeURIComponent(roomId)}/hand`, {
      method: 'POST',
      body: JSON.stringify({ raised }),
    }),
  setSpeakerPermission: (roomId: string, userId: string, canSpeak: boolean) =>
    request<RoomMember>(
      `/api/rooms/${encodeURIComponent(roomId)}/members/${encodeURIComponent(userId)}/speak`,
      { method: 'PATCH', body: JSON.stringify({ canSpeak }) }
    ),
  setMemberRank: (roomId: string, userId: string, rank: RoomRankId) =>
    request<RoomMember>(
      `/api/rooms/${encodeURIComponent(roomId)}/members/${encodeURIComponent(userId)}/rank`,
      { method: 'PATCH', body: JSON.stringify({ rank }) }
    ),
};

export const chatApi = {
  getMessages: (roomId: string, before?: number, limit?: number) => {
    const q = new URLSearchParams();
    if (before !== undefined) q.set('before', String(before));
    if (limit !== undefined) q.set('limit', String(limit));
    const qs = q.toString();
    return request<{
      messages: ChatMessage[];
      pinnedMessage: ChatMessage | null;
      hasMore: boolean;
      nextCursor: number | null;
    }>(`/api/rooms/${encodeURIComponent(roomId)}/messages${qs ? `?${qs}` : ''}`);
  },
  send: (
    roomId: string,
    input: {
      content: string;
      replyToId?: string | null;
      attachment?: MessageAttachment | null;
      clientNonce: string;
    }
  ) =>
    request<ChatMessage>(`/api/rooms/${encodeURIComponent(roomId)}/messages`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  edit: (roomId: string, messageId: string, content: string) =>
    request<ChatMessage>(
      `/api/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}`,
      { method: 'PATCH', body: JSON.stringify({ content }) }
    ),
  remove: (roomId: string, messageId: string) =>
    request<{ deleted: boolean }>(
      `/api/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}`,
      { method: 'DELETE' }
    ),
  react: (roomId: string, messageId: string, emoji: string) =>
    request<{ reactions: ReactionSummary[] }>(
      `/api/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}/react`,
      { method: 'POST', body: JSON.stringify({ emoji }) }
    ),
  togglePin: (roomId: string, messageId: string) =>
    request<{ pinnedMessageId: string | null }>(
      `/api/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}/pin`,
      { method: 'POST' }
    ),
};

export const eventApi = {
  list: () => request<{ upcoming: EventItem[]; past: EventItem[] }>('/api/events'),
  create: (input: CreateEventInput) =>
    request<EventItem>('/api/events', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  rsvp: (eventId: string) =>
    request<EventItem>(`/api/events/${encodeURIComponent(eventId)}/join`, {
      method: 'POST',
    }),
  cancelRsvp: (eventId: string) =>
    request<EventItem>(`/api/events/${encodeURIComponent(eventId)}/join`, {
      method: 'DELETE',
    }),
  updateStatus: (eventId: string, status: EventStatus) =>
    request<EventItem>(`/api/events/${encodeURIComponent(eventId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};

export const gameApi = {
  list: (roomId?: string) => {
    const q = roomId ? `?roomId=${encodeURIComponent(roomId)}` : '';
    return request<GameSession[]>(`/api/games${q}`);
  },
  get: (gameId: string) =>
    request<GameSession>(`/api/games/${encodeURIComponent(gameId)}`),
  create: (type: GameType, roomId?: string | null) =>
    request<GameSession>('/api/games', {
      method: 'POST',
      body: JSON.stringify({ type, roomId: roomId ?? null }),
    }),
  action: (gameId: string, payload: Record<string, unknown>) =>
    request<GameSession>(`/api/games/${encodeURIComponent(gameId)}/action`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitScenario: (text: string) =>
    request<ScenarioSubmission>('/api/games/scenarios', {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  listPendingScenarios: () =>
    request<ScenarioSubmission[]>('/api/games/scenarios'),
  reviewScenario: (scenarioId: string, approve: boolean) =>
    request<ScenarioSubmission>(
      `/api/games/scenarios/${encodeURIComponent(scenarioId)}/review`,
      { method: 'POST', body: JSON.stringify({ approve }) }
    ),
};

export const moderationApi = {
  submitReport: (input: {
    roomId?: string | null;
    reportedUserId?: string | null;
    messageId?: string | null;
    reason: ReportReason;
    details: string;
  }) =>
    request<ReportItem>('/api/reports', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  getReports: (status: 'OPEN' | 'ALL' = 'OPEN') =>
    request<ReportItem[]>(`/api/moderation/reports?status=${status}`),
  reviewReport: (reportId: string, status: 'RESOLVED' | 'DISMISSED') =>
    request<ReportItem>(`/api/moderation/reports/${encodeURIComponent(reportId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  getLogs: () => request<ModActionLog[]>('/api/moderation/logs'),
  mute: (roomId: string, userId: string, durationMinutes = 10, reason = '') =>
    request<{ muted: boolean }>(
      `/api/rooms/${encodeURIComponent(roomId)}/members/${encodeURIComponent(userId)}/mute`,
      { method: 'POST', body: JSON.stringify({ durationMinutes, reason }) }
    ),
  unmute: (roomId: string, userId: string) =>
    request<{ muted: boolean }>(
      `/api/rooms/${encodeURIComponent(roomId)}/members/${encodeURIComponent(userId)}/mute`,
      { method: 'DELETE' }
    ),
  removeMember: (roomId: string, userId: string, reason = '') =>
    request<{ removed: boolean }>(
      `/api/rooms/${encodeURIComponent(roomId)}/members/${encodeURIComponent(userId)}/remove`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    ),
  banMember: (roomId: string, userId: string, reason = '') =>
    request<{ banned: boolean }>(
      `/api/rooms/${encodeURIComponent(roomId)}/members/${encodeURIComponent(userId)}/ban`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    ),
};

export const clanApi = {
  list: () => request<Clan[]>('/api/clans'),
  get: (clanId: string) =>
    request<{ clan: Clan; members: ClanMember[]; updates: ClanUpdate[] }>(
      `/api/clans/${encodeURIComponent(clanId)}`
    ),
  create: (input: {
    name: string;
    tag: string;
    emoji: string;
    description: string;
    category: string;
  }) =>
    request<Clan>('/api/clans', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  join: (clanId: string) =>
    request<Clan>(`/api/clans/${encodeURIComponent(clanId)}/join`, {
      method: 'POST',
    }),
  leave: (clanId: string) =>
    request<Clan>(`/api/clans/${encodeURIComponent(clanId)}/join`, {
      method: 'DELETE',
    }),
  postUpdate: (clanId: string, input: { title: string; body: string }) =>
    request<ClanUpdate>(`/api/clans/${encodeURIComponent(clanId)}/updates`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  setMemberRole: (clanId: string, userId: string, role: ClanRole) =>
    request<ClanMember>(
      `/api/clans/${encodeURIComponent(clanId)}/members/${encodeURIComponent(userId)}/role`,
      { method: 'PATCH', body: JSON.stringify({ role }) }
    ),
};

export const rewardApi = {
  getStatus: () => request<RewardStatus>('/api/rewards'),
  claimDaily: () => request<RewardStatus>('/api/rewards/claim', { method: 'POST' }),
  sendGift: (input: {
    giftId: GiftId;
    toUserId: string;
    message?: string;
    roomId?: string | null;
  }) =>
    request<{ tx: GiftTransaction; newBalance: number }>('/api/gifts', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
};
