import type { BadgeId, GiftId, RoomCategory, RoomRankId } from '../constants/index';

export type RoomVisibility = 'COMMUNITY' | 'PRIVATE';
export type RoomStatus = 'LIVE' | 'PAUSED' | 'LOCKED' | 'ENDED';
export type RoomChatMode = 'ALL' | 'SPEAKERS_ONLY';
export type RoomRole = 'HOST' | 'CO_HOST' | 'MODERATOR' | 'MEMBER' | 'RESTRICTED';
export type ClanRole = 'LEADER' | 'CO_LEADER' | 'MEMBER';
export type MessageType = 'USER' | 'SYSTEM' | 'GIFT';
export type AttachmentKind = 'POST' | 'VIDEO' | 'LINK';

export type MessageAttachment = {
  kind: AttachmentKind;
  url: string;
  title: string;
};
export type EventStatus = 'SCHEDULED' | 'LIVE' | 'COMPLETED' | 'CANCELLED';
export type ReportStatus = 'OPEN' | 'RESOLVED' | 'DISMISSED';
export type ReportReason =
  | 'SPAM'
  | 'HARASSMENT'
  | 'HATE_SPEECH'
  | 'INAPPROPRIATE'
  | 'OFF_TOPIC'
  | 'OTHER';

export type ModActionType =
  | 'MUTE'
  | 'UNMUTE'
  | 'REMOVE'
  | 'BAN'
  | 'UNBAN'
  | 'DELETE_MESSAGE'
  | 'LOCK_ROOM'
  | 'PAUSE_ROOM'
  | 'RESUME_ROOM'
  | 'END_ROOM'
  | 'ROLE_CHANGED'
  | 'SLOW_MODE_UPDATED'
  | 'REPORT_RESOLVED'
  | 'REPORT_DISMISSED'
  | 'SCENARIO_APPROVED'
  | 'SCENARIO_REJECTED';

export type GameType =
  | 'WOULD_YOU_RATHER'
  | 'RED_GREEN_FLAG'
  | 'QUICK_QUIZ'
  | 'GUESS_THE_WORD';

export type GameStatus = 'ACTIVE' | 'ENDED';

export type BadgeRecord = {
  id: BadgeId;
  earnedAt: number;
};

export type CommunityInfo = {
  communityId: string;
  subredditName: string;
  activeRoomsCount: number;
  upcomingEventsCount: number;
  totalMembersSeen: number;
  activeGamesCount: number;
};

export type UserStats = {
  roomsHosted: number;
  roomsJoined: number;
  messagesSent: number;
  eventsCreated: number;
  gamesPlayed: number;
  gamesWon: number;
  daysActive: number;
  followersCount: number;
  followingCount: number;
};

export type PublicUser = {
  redditUserId: string;
  username: string;
  avatarUrl: string | null;
  createdAt: number;
  lastActiveAt: number;
  reputation: number;
  coins?: number;
  badges: BadgeRecord[];
  stats: UserStats;
  isSubredditMod: boolean;
  isFollowing?: boolean;
};

export type CurrentUserProfile = PublicUser & {
  communityId: string;
  subredditName: string;
  coins: number;
  canClaimDaily: boolean;
  favoriteRoomIds: string[];
  recentRoomIds: string[];
  unreadNotifications: number;
};

export type Room = {
  roomId: string;
  communityId: string;
  title: string;
  description: string;
  category: RoomCategory;
  visibility: RoomVisibility;
  hostId: string;
  hostUsername: string;
  hostAvatarUrl: string | null;
  coHostIds: string[];
  moderatorIds: string[];
  maxParticipants: number;
  participantCount: number;
  messageCount: number;
  slowModeSec: number;
  rules: string;
  status: RoomStatus;
  chatMode?: RoomChatMode;
  pinnedMessageId: string | null;
  scheduledStartAt: number | null;
  inviteCode?: string | null;
  trendingScore: number;
  createdAt: number;
  updatedAt: number;
  endedAt: number | null;
  isJoined?: boolean;
  isFavorited?: boolean;
  myRole?: RoomRole | null;
  isMuted?: boolean;
  muteExpiresAt?: number | null;
  canSpeak?: boolean;
  handRaised?: boolean;
  reasonTag?: string | null;
};

export type RoomMember = {
  roomId: string;
  redditUserId: string;
  username: string;
  avatarUrl: string | null;
  role: RoomRole;
  rank?: RoomRankId;
  joinedAt: number;
  isMuted: boolean;
  muteExpiresAt: number | null;
  canSpeak?: boolean;
  handRaised?: boolean;
};

export type ReactionSummary = {
  emoji: string;
  count: number;
  reactedByMe: boolean;
};

export type ReplyPreview = {
  messageId: string;
  username: string;
  content: string;
};

export type ChatMessage = {
  messageId: string;
  roomId: string;
  communityId: string;
  redditUserId: string;
  username: string;
  avatarUrl: string | null;
  role: RoomRole;
  rank?: RoomRankId;
  content: string;
  type: MessageType;
  attachment?: MessageAttachment | null;
  replyTo: ReplyPreview | null;
  reactions: ReactionSummary[];
  createdAt: number;
  editedAt: number | null;
  deletedAt: number | null;
  isPinned: boolean;
};

export type EventItem = {
  eventId: string;
  communityId: string;
  title: string;
  description: string;
  category: RoomCategory;
  hostId: string;
  hostUsername: string;
  hostAvatarUrl: string | null;
  roomId: string | null;
  startAt: number;
  endAt: number;
  maxAttendees: number;
  rsvpCount: number;
  status: EventStatus;
  createdAt: number;
  isRsvped?: boolean;
};

export type ReportItem = {
  reportId: string;
  communityId: string;
  roomId: string | null;
  roomTitle: string | null;
  reporterId: string;
  reporterUsername: string;
  reportedUserId: string | null;
  reportedUsername: string | null;
  messageId: string | null;
  messageExcerpt: string | null;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  createdAt: number;
  reviewedAt: number | null;
  reviewedBy: string | null;
};

export type ModActionLog = {
  actionId: string;
  communityId: string;
  roomId: string | null;
  moderatorId: string;
  moderatorUsername: string;
  targetUserId: string | null;
  targetUsername: string | null;
  actionType: ModActionType;
  reason: string;
  createdAt: number;
};

export type NotificationItem = {
  notificationId: string;
  type:
    | 'ROOM_STARTED'
    | 'EVENT_CREATED'
    | 'EVENT_REMINDER'
    | 'BADGE_EARNED'
    | 'FOLLOWED_YOU'
    | 'MOD_ACTION';
  title: string;
  body: string;
  entityId: string | null;
  createdAt: number;
  read: boolean;
};

export type SocialActivityItem = {
  activityId: string;
  type: 'ROOM_CREATED' | 'EVENT_CREATED' | 'GAME_STARTED' | 'BADGE_EARNED';
  actorId: string;
  actorUsername: string;
  actorAvatarUrl: string | null;
  title: string;
  subtitle: string;
  entityId: string;
  createdAt: number;
};

export type WouldYouRatherState = {
  kind: 'WOULD_YOU_RATHER';
  prompt: string;
  optionA: string;
  optionB: string;
  votesA: number;
  votesB: number;
  totalVotes: number;
  myVote: 'A' | 'B' | null;
};

export type RedGreenFlagState = {
  kind: 'RED_GREEN_FLAG';
  scenario: string;
  redVotes: number;
  greenVotes: number;
  disasterVotes: number;
  totalVotes: number;
  myVote: 'RED' | 'GREEN' | 'DISASTER' | null;
};

export type LeaderboardEntry = {
  redditUserId: string;
  username: string;
  score: number;
};

export type QuickQuizState = {
  kind: 'QUICK_QUIZ';
  questionIndex: number;
  totalQuestions: number;
  question: string;
  options: string[];
  correctIndex: number | null;
  roundEndsAt: number;
  myAnswerIndex: number | null;
  myAnswerCorrect: boolean | null;
  answeredCount: number;
  leaderboard: LeaderboardEntry[];
};

export type GuessWordState = {
  kind: 'GUESS_THE_WORD';
  round: number;
  clueGiverId: string;
  clueGiverUsername: string;
  category: string;
  hint: string;
  secretWord: string | null;
  clues: string[];
  recentGuesses: Array<{
    redditUserId: string;
    username: string;
    guess: string;
    correct: boolean;
    createdAt: number;
  }>;
  winnerUsername: string | null;
  roundEndsAt: number;
  leaderboard: LeaderboardEntry[];
};

export type GameState =
  | WouldYouRatherState
  | RedGreenFlagState
  | QuickQuizState
  | GuessWordState;

export type GameSession = {
  gameId: string;
  communityId: string;
  roomId: string | null;
  type: GameType;
  title: string;
  hostId: string;
  hostUsername: string;
  status: GameStatus;
  createdAt: number;
  updatedAt: number;
  state: GameState;
};

export type ScenarioSubmission = {
  scenarioId: string;
  communityId: string;
  authorId: string;
  authorUsername: string;
  text: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: number;
};

export type ApiError = {
  code: string;
  message: string;
};

export type ApiResponse<T> =
  | { success: true; data: T }
  | { success: false; error: ApiError };

export type PaginatedResult<T> = {
  items: T[];
  nextCursor: number | null;
  hasMore: boolean;
  total: number;
};

export type RealtimeEventType =
  | 'ROOM_CREATED'
  | 'ROOM_UPDATED'
  | 'ROOM_ENDED'
  | 'USER_JOINED'
  | 'USER_LEFT'
  | 'CHAT_MESSAGE'
  | 'MESSAGE_UPDATED'
  | 'MESSAGE_DELETED'
  | 'REACTION_UPDATED'
  | 'PIN_UPDATED'
  | 'MEMBER_MUTED'
  | 'MEMBER_REMOVED'
  | 'MEMBER_ROLE_UPDATED'
  | 'STAGE_UPDATED'
  | 'EVENT_UPDATED'
  | 'GAME_UPDATED';

export type RealtimeEnvelope = {
  eventId: string;
  type: RealtimeEventType;
  entityId: string;
  timestamp: number;
  payload: Record<string, string | number | boolean | null>;
};

export type HomeFeedData = {
  community: CommunityInfo;
  liveRooms: Room[];
  trendingRooms: Room[];
  recommendedRooms: Room[];
  upcomingEvents: EventItem[];
  socialActivity: SocialActivityItem[];
};

export type Clan = {
  clanId: string;
  communityId: string;
  name: string;
  tag: string;
  emoji: string;
  description: string;
  category: RoomCategory;
  leaderId: string;
  leaderUsername: string;
  memberCount: number;
  updateCount: number;
  createdAt: number;
  myRole?: ClanRole | null;
};

export type ClanMember = {
  clanId: string;
  redditUserId: string;
  username: string;
  avatarUrl: string | null;
  role: ClanRole;
  joinedAt: number;
};

export type ClanUpdate = {
  updateId: string;
  clanId: string;
  authorId: string;
  authorUsername: string;
  authorRole: ClanRole;
  title: string;
  body: string;
  createdAt: number;
};

export type GiftTransaction = {
  txId: string;
  giftId: GiftId;
  fromUserId: string;
  fromUsername: string;
  toUserId: string;
  toUsername: string;
  cost: number;
  message: string;
  createdAt: number;
};

export type RewardStatus = {
  coins: number;
  reputation: number;
  canClaimDaily: boolean;
  lastClaimDay: string | null;
  giftsSent: number;
  giftsReceived: number;
};
