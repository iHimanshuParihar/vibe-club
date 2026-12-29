export const APP_NAME = 'VIBE CLUB';
export const APP_TAGLINE = 'Find your people. Join the conversation.';

export const ROOM_CATEGORIES = [
  'General',
  'Meet New People',
  'Relationships',
  'Gaming',
  'Technology',
  'Music',
  'Movies',
  'Debate',
  'Study',
  'Productivity',
  'Late Night Talks',
  'Entertainment',
] as const;

export type RoomCategory = (typeof ROOM_CATEGORIES)[number];

export type CategoryMeta = {
  label: RoomCategory;
  emoji: string;
  gradient: string;
  badgeBg: string;
  badgeText: string;
};

export const CATEGORY_META: Record<RoomCategory, CategoryMeta> = {
  General: {
    label: 'General',
    emoji: '✨',
    gradient: 'from-violet-500/25 to-fuchsia-500/20',
    badgeBg: 'bg-violet-500/20',
    badgeText: 'text-violet-300',
  },
  'Meet New People': {
    label: 'Meet New People',
    emoji: '🤝',
    gradient: 'from-pink-500/25 to-rose-500/20',
    badgeBg: 'bg-pink-500/20',
    badgeText: 'text-pink-300',
  },
  Relationships: {
    label: 'Relationships',
    emoji: '💗',
    gradient: 'from-rose-500/25 to-orange-500/20',
    badgeBg: 'bg-rose-500/20',
    badgeText: 'text-rose-300',
  },
  Gaming: {
    label: 'Gaming',
    emoji: '🎮',
    gradient: 'from-cyan-500/25 to-blue-500/20',
    badgeBg: 'bg-cyan-500/20',
    badgeText: 'text-cyan-300',
  },
  Technology: {
    label: 'Technology',
    emoji: '⚡',
    gradient: 'from-blue-500/25 to-indigo-500/20',
    badgeBg: 'bg-blue-500/20',
    badgeText: 'text-blue-300',
  },
  Music: {
    label: 'Music',
    emoji: '🎧',
    gradient: 'from-purple-500/25 to-pink-500/20',
    badgeBg: 'bg-purple-500/20',
    badgeText: 'text-purple-300',
  },
  Movies: {
    label: 'Movies',
    emoji: '🎬',
    gradient: 'from-amber-500/25 to-rose-500/20',
    badgeBg: 'bg-amber-500/20',
    badgeText: 'text-amber-300',
  },
  Debate: {
    label: 'Debate',
    emoji: '🔥',
    gradient: 'from-orange-500/25 to-red-500/20',
    badgeBg: 'bg-orange-500/20',
    badgeText: 'text-orange-300',
  },
  Study: {
    label: 'Study',
    emoji: '📚',
    gradient: 'from-emerald-500/25 to-teal-500/20',
    badgeBg: 'bg-emerald-500/20',
    badgeText: 'text-emerald-300',
  },
  Productivity: {
    label: 'Productivity',
    emoji: '🚀',
    gradient: 'from-teal-500/25 to-cyan-500/20',
    badgeBg: 'bg-teal-500/20',
    badgeText: 'text-teal-300',
  },
  'Late Night Talks': {
    label: 'Late Night Talks',
    emoji: '🌙',
    gradient: 'from-indigo-500/25 to-purple-500/25',
    badgeBg: 'bg-indigo-500/20',
    badgeText: 'text-indigo-300',
  },
  Entertainment: {
    label: 'Entertainment',
    emoji: '🍿',
    gradient: 'from-fuchsia-500/25 to-pink-500/20',
    badgeBg: 'bg-fuchsia-500/20',
    badgeText: 'text-fuchsia-300',
  },
};

export const QUICK_REACTIONS = ['🔥', '💀', '💜', '😂', '✨', '💯'] as const;

export const LIMITS = {
  ROOM_TITLE_MAX: 60,
  ROOM_DESC_MAX: 300,
  ROOM_RULES_MAX: 500,
  ROOM_MIN_PARTICIPANTS: 2,
  ROOM_MAX_PARTICIPANTS: 200,
  MESSAGE_MAX_LENGTH: 1000,
  EVENT_TITLE_MAX: 80,
  EVENT_DESC_MAX: 400,
  EVENT_MAX_RSVP: 500,
  REPORT_DETAILS_MAX: 500,
  SCENARIO_MAX_LENGTH: 220,
  MESSAGES_PER_PAGE: 40,
  MAX_STORED_MESSAGES: 300,
  ROOMS_PER_PAGE: 12,
  MAX_ACTIVE_ROOMS_PER_USER: 5,
  MAX_NOTIFICATIONS: 50,
  MAX_ACTIVITY_ITEMS: 40,
  MAX_AUDIT_LOGS: 200,
  DEFAULT_SLOW_MODE_SEC: 0,
  SLOW_MODE_OPTIONS: [0, 3, 5, 10, 30, 60] as const,
} as const;

export const BADGE_DEFINITIONS = [
  {
    id: 'first_room',
    label: 'First Room',
    emoji: '🏠',
    description: 'Hosted your very first room',
    color: 'from-violet-500 to-fuchsia-500',
  },
  {
    id: 'first_conversation',
    label: 'Icebreaker',
    emoji: '💬',
    description: 'Sent your first live chat message',
    color: 'from-cyan-500 to-blue-500',
  },
  {
    id: 'social_butterfly',
    label: 'Social Butterfly',
    emoji: '🦋',
    description: 'Joined 3+ different rooms',
    color: 'from-pink-500 to-rose-500',
  },
  {
    id: 'great_host',
    label: 'Great Host',
    emoji: '👑',
    description: 'Hosted 3+ hangout rooms',
    color: 'from-amber-400 to-orange-500',
  },
  {
    id: 'regular',
    label: 'Regular',
    emoji: '🔥',
    description: 'Visited on 3+ different days',
    color: 'from-orange-500 to-red-500',
  },
  {
    id: 'event_host',
    label: 'Event Host',
    emoji: '🎉',
    description: 'Created a community event',
    color: 'from-emerald-400 to-teal-500',
  },
  {
    id: 'game_champion',
    label: 'Game Champ',
    emoji: '🏆',
    description: 'Played or won community games',
    color: 'from-yellow-400 to-amber-500',
  },
] as const;

export type BadgeId = (typeof BADGE_DEFINITIONS)[number]['id'];

export const sanitizeChannelSegment = (value: string): string =>
  value.replace(/[^a-zA-Z0-9_]/g, '_');

export const communityChannel = (communityId: string): string =>
  `vc_community_${sanitizeChannelSegment(communityId)}`;

export const roomChannel = (roomId: string): string =>
  `vc_room_${sanitizeChannelSegment(roomId)}`;

export const WOULD_YOU_RATHER_PROMPTS = [
  {
    prompt: 'Would you rather...',
    optionA: 'Know everyone’s honest first impression of you',
    optionB: 'Never have to worry about what anyone thinks again',
  },
  {
    prompt: 'Would you rather...',
    optionA: 'Live in a world without music',
    optionB: 'Live in a world without movies or shows',
  },
  {
    prompt: 'Would you rather...',
    optionA: 'Have unlimited free flights but only economy',
    optionB: 'One luxury first-class trip per year anywhere',
  },
  {
    prompt: 'Would you rather...',
    optionA: 'Always know when someone is texting you back',
    optionB: 'Disable read receipts permanently for everyone',
  },
  {
    prompt: 'Would you rather...',
    optionA: 'Peak at 22 and coast forever',
    optionB: 'Struggle until 35 then become unstoppable',
  },
  {
    prompt: 'Would you rather...',
    optionA: 'Lose all your photos and memories on your phone',
    optionB: 'Leak your entire camera roll to your close friends',
  },
] as const;

export const RED_GREEN_FLAG_SCENARIOS = [
  'Leaves you on read for 3 days then replies “omg sorry I forgot to hit send”',
  'Remembers your hyper-specific coffee order after hearing it once',
  'Still checks in on their ex’s Spotify playlists every Friday night',
  'Puts their phone face-down in another room when hanging out with you',
  'Says “I’m brutally honest” as an excuse for zero filter',
  'Sends you random memes at 2am with “this reminded me of you”',
] as const;

export const QUICK_QUIZ_QUESTIONS = [
  {
    question: 'Which planet has the most confirmed moons?',
    options: ['Jupiter', 'Saturn', 'Uranus', 'Neptune'],
    correctIndex: 1,
  },
  {
    question: 'In what year was Reddit officially launched?',
    options: ['2003', '2005', '2007', '2009'],
    correctIndex: 1,
  },
  {
    question: 'Which audio frequency range is roughly human hearing?',
    options: ['20 Hz – 20 kHz', '1 Hz – 5 kHz', '100 Hz – 50 kHz', '5 Hz – 10 kHz'],
    correctIndex: 0,
  },
  {
    question: 'What does “HTTP 418” mean?',
    options: ['Payment Required', 'I’m a teapot', 'Too Many Requests', 'Ghost Gateway'],
    correctIndex: 1,
  },
  {
    question: 'Which city hosted the 2024 Summer Olympics?',
    options: ['Tokyo', 'Los Angeles', 'Paris', 'London'],
    correctIndex: 2,
  },
] as const;

export const GUESS_WORD_BANK = [
  { word: 'headphones', category: 'Everyday', hint: 'Blocks out the world with music' },
  { word: 'midnight', category: 'Time', hint: 'When all the real talks happen' },
  { word: 'coffee', category: 'Drink', hint: 'Fuel for morning lectures' },
  { word: 'nostalgia', category: 'Feeling', hint: 'Missing a moment you did not realize was peak' },
  { word: 'algorithm', category: 'Tech', hint: 'Knows what you want to watch before you do' },
  { word: 'playlist', category: 'Music', hint: 'Curated mood in song order' },
  { word: 'sneakers', category: 'Fashion', hint: 'Shoes people collect like trophies' },
  { word: 'sunset', category: 'Nature', hint: 'Daily sky gradient flex' },
] as const;

export const ROOM_TRACKS = [
  {
    id: 'midnight_lofi',
    title: 'Midnight Lo-Fi',
    artist: 'Vibe Club Tape',
    bpm: 78,
    mood: 'Chill',
    emoji: '🌙',
    accent: 'from-violet-500 to-fuchsia-500',
  },
  {
    id: 'neon_synth',
    title: 'Neon Synthwave',
    artist: 'Retro Arcade',
    bpm: 102,
    mood: 'Retro',
    emoji: '🌆',
    accent: 'from-pink-500 to-orange-400',
  },
  {
    id: 'rainy_study',
    title: 'Rainy Study Chill',
    artist: 'Lo-Fi Drops',
    bpm: 68,
    mood: 'Focus',
    emoji: '🌧️',
    accent: 'from-cyan-400 to-blue-500',
  },
  {
    id: 'sunset_house',
    title: 'Sunset Deep House',
    artist: 'Club Rooftop',
    bpm: 118,
    mood: 'Upbeat',
    emoji: '🌅',
    accent: 'from-amber-400 to-rose-500',
  },
  {
    id: 'space_ambient',
    title: 'Cosmic Ambient',
    artist: 'Starlight Drift',
    bpm: 60,
    mood: 'Dreamy',
    emoji: '🪐',
    accent: 'from-indigo-400 to-emerald-400',
  },
] as const;

export type RoomTrackId = (typeof ROOM_TRACKS)[number]['id'];

export const ROOM_RANKS = [
  { id: 'NEWBIE', label: 'Newbie', emoji: '🌱', color: 'text-slate-300 bg-white/10' },
  { id: 'REGULAR', label: 'Regular', emoji: '💫', color: 'text-sky-200 bg-sky-500/20' },
  { id: 'TRUSTED', label: 'Trusted', emoji: '✨', color: 'text-emerald-200 bg-emerald-500/20' },
  { id: 'VIP', label: 'VIP', emoji: '⭐', color: 'text-amber-200 bg-amber-500/20' },
  { id: 'LEGEND', label: 'Legend', emoji: '💎', color: 'text-fuchsia-200 bg-fuchsia-500/25' },
] as const;

export type RoomRankId = (typeof ROOM_RANKS)[number]['id'];

export const GIFT_CATALOG = [
  { id: 'coffee', label: 'Iced Coffee', emoji: '☕', cost: 10, repBonus: 3 },
  { id: 'rose', label: 'Vibe Rose', emoji: '🌹', cost: 25, repBonus: 8 },
  { id: 'fire', label: 'Fire Drop', emoji: '🔥', cost: 50, repBonus: 16 },
  { id: 'headphones', label: 'Gold Beats', emoji: '🎧', cost: 100, repBonus: 35 },
  { id: 'crown', label: 'Club Crown', emoji: '👑', cost: 250, repBonus: 90 },
] as const;

export type GiftId = (typeof GIFT_CATALOG)[number]['id'];

