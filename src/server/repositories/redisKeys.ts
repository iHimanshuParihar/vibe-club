export const redisKeys = {
  // Community metadata
  communityMembers: (c: string) => `vc:${c}:members:all`,
  communityHosts: (c: string) => `vc:${c}:hosts:rank`,
  communityActivity: (c: string) => `vc:${c}:activity`,

  // Users
  user: (c: string, userId: string) => `vc:${c}:user:${userId}`,
  userBadges: (c: string, userId: string) => `vc:${c}:user:${userId}:badges`,
  userDays: (c: string, userId: string) => `vc:${c}:user:${userId}:days`,
  userFollowing: (c: string, userId: string) => `vc:${c}:user:${userId}:following`,
  userFollowers: (c: string, userId: string) => `vc:${c}:user:${userId}:followers`,
  userFavorites: (c: string, userId: string) => `vc:${c}:user:${userId}:favorites`,
  userHistory: (c: string, userId: string) => `vc:${c}:user:${userId}:history`,
  userHosted: (c: string, userId: string) => `vc:${c}:user:${userId}:hosted`,
  userCategories: (c: string, userId: string) => `vc:${c}:user:${userId}:categories`,
  userNotifications: (c: string, userId: string) =>
    `vc:${c}:user:${userId}:notifications`,
  userNotificationData: (c: string, userId: string) =>
    `vc:${c}:user:${userId}:notification_data`,
  userModCache: (c: string, userId: string) => `vc:${c}:user:${userId}:ismod`,

  // Rooms
  room: (c: string, roomId: string) => `vc:${c}:room:${roomId}`,
  roomInvite: (c: string, inviteCode: string) => `vc:${c}:invite:${inviteCode}`,
  roomsActive: (c: string) => `vc:${c}:rooms:active`,
  roomsAll: (c: string) => `vc:${c}:rooms:all`,
  roomsTrending: (c: string) => `vc:${c}:rooms:trending`,
  roomsByCategory: (c: string, category: string) =>
    `vc:${c}:rooms:cat:${encodeURIComponent(category)}`,

  // Room members & bans
  roomMembersIndex: (c: string, roomId: string) =>
    `vc:${c}:room:${roomId}:members`,
  roomMemberHash: (c: string, roomId: string, userId: string) =>
    `vc:${c}:room:${roomId}:member:${userId}`,
  roomBans: (c: string, roomId: string) => `vc:${c}:room:${roomId}:bans`,
  roomMutes: (c: string, roomId: string) => `vc:${c}:room:${roomId}:mutes`,
  roomSlowMode: (c: string, roomId: string, userId: string) =>
    `vc:${c}:room:${roomId}:slow:${userId}`,

  // Messages
  roomMessagesIndex: (c: string, roomId: string) =>
    `vc:${c}:room:${roomId}:messages`,
  roomMessageData: (c: string, roomId: string) =>
    `vc:${c}:room:${roomId}:message_data`,
  roomMsgReactions: (c: string, roomId: string, messageId: string) =>
    `vc:${c}:room:${roomId}:msg:${messageId}:reacts`,
  roomMsgNonce: (c: string, roomId: string, userId: string, nonce: string) =>
    `vc:${c}:nonce:${roomId}:${userId}:${nonce}`,

  // Events
  event: (c: string, eventId: string) => `vc:${c}:event:${eventId}`,
  eventsIndex: (c: string) => `vc:${c}:events`,
  eventRsvps: (c: string, eventId: string) => `vc:${c}:event:${eventId}:rsvps`,
  userRsvps: (c: string, userId: string) => `vc:${c}:user:${userId}:rsvps`,

  // Moderation
  reportData: (c: string) => `vc:${c}:reports:data`,
  reportsOpen: (c: string) => `vc:${c}:reports:open`,
  reportsAll: (c: string) => `vc:${c}:reports:all`,
  auditLogsIndex: (c: string) => `vc:${c}:audit:index`,
  auditLogsData: (c: string) => `vc:${c}:audit:data`,

  // Games
  game: (c: string, gameId: string) => `vc:${c}:game:${gameId}`,
  gamesActive: (c: string) => `vc:${c}:games:active`,
  gameVotes: (c: string, gameId: string, roundKey: string) =>
    `vc:${c}:game:${gameId}:votes:${roundKey}`,
  gameScores: (c: string, gameId: string) => `vc:${c}:game:${gameId}:scores`,
  gameLeaderboardNames: (c: string, gameId: string) =>
    `vc:${c}:game:${gameId}:names`,
  gameScenariosData: (c: string) => `vc:${c}:scenarios:data`,
  gameScenariosPending: (c: string) => `vc:${c}:scenarios:pending`,
  gameScenariosApproved: (c: string) => `vc:${c}:scenarios:approved`,

  // Rate limits
  rateLimit: (c: string, bucket: string, userId: string) =>
    `vc:${c}:rl:${bucket}:${userId}`,

  // Clans
  clan: (c: string, clanId: string) => `vc:${c}:clan:${clanId}`,
  clansIndex: (c: string) => `vc:${c}:clans:index`,
  clanMembersIndex: (c: string, clanId: string) => `vc:${c}:clan:${clanId}:members`,
  clanMemberHash: (c: string, clanId: string, userId: string) =>
    `vc:${c}:clan:${clanId}:member:${userId}`,
  clanUpdatesIndex: (c: string, clanId: string) => `vc:${c}:clan:${clanId}:updates`,
  clanUpdatesData: (c: string, clanId: string) => `vc:${c}:clan:${clanId}:update_data`,
  userClans: (c: string, userId: string) => `vc:${c}:user:${userId}:clans`,

  // Rewards & Gifts
  userGifts: (c: string, userId: string) => `vc:${c}:user:${userId}:gifts`,
};
