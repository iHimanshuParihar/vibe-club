import { redis } from '@devvit/web/server';
import {
  GUESS_WORD_BANK,
  LIMITS,
  QUICK_QUIZ_QUESTIONS,
  RED_GREEN_FLAG_SCENARIOS,
  WOULD_YOU_RATHER_PROMPTS,
} from '../../shared/constants/index';
import type {
  GameSession,
  GameType,
  LeaderboardEntry,
  ScenarioSubmission,
} from '../../shared/types/index';
import { isValidGameType, sanitizePlainText } from '../../shared/validators/index';
import type { AuthContext } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { redisKeys } from '../repositories/redisKeys';
import {
  incrementUserStat,
  pushSocialActivity,
} from '../repositories/UserRepository';
import { makeId } from '../repositories/utils';
import { publishCommunityEvent, publishRoomEvent } from './RealtimeService';
import { evaluateAndAwardBadges } from './UserService';

type StoredGame = {
  gameId: string;
  communityId: string;
  roomId: string | null;
  type: GameType;
  title: string;
  hostId: string;
  hostUsername: string;
  status: 'ACTIVE' | 'ENDED';
  createdAt: number;
  updatedAt: number;
  promptIndex: number;
  roundNum?: number;
  // Would You Rather
  wyrPrompt?: string;
  wyrA?: string;
  wyrB?: string;
  wyrVotesA?: number;
  wyrVotesB?: number;
  // Red/Green Flag
  rgScenario?: string;
  rgRed?: number;
  rgGreen?: number;
  rgDisaster?: number;
  // Quick Quiz
  quizQuestionIndex?: number;
  quizEndsAt?: number;
  quizAnsweredCount?: number;
  // Guess the Word
  gwRound?: number;
  gwClueGiverId?: string;
  gwClueGiverUsername?: string;
  gwWord?: string;
  gwCategory?: string;
  gwHint?: string;
  gwClues?: string[];
  gwGuesses?: Array<{
    redditUserId: string;
    username: string;
    guess: string;
    correct: boolean;
    createdAt: number;
  }>;
  gwWinnerUsername?: string | null;
  gwEndsAt?: number;
};

const isStoredGame = (v: unknown): v is StoredGame =>
  typeof v === 'object' &&
  v !== null &&
  'gameId' in v &&
  'type' in v &&
  'communityId' in v;

const loadStoredGame = async (
  communityId: string,
  gameId: string
): Promise<StoredGame | null> => {
  const raw = await redis.get(redisKeys.game(communityId, gameId));
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isStoredGame(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const saveStoredGame = async (game: StoredGame): Promise<void> => {
  await redis.set(
    redisKeys.game(game.communityId, game.gameId),
    JSON.stringify(game)
  );
  if (game.status === 'ACTIVE') {
    await redis.zAdd(redisKeys.gamesActive(game.communityId), {
      member: game.gameId,
      score: game.updatedAt,
    });
  } else {
    await redis.zRem(redisKeys.gamesActive(game.communityId), [game.gameId]);
  }
};

const getLeaderboard = async (
  communityId: string,
  gameId: string
): Promise<LeaderboardEntry[]> => {
  const rows = await redis.zRange(
    redisKeys.gameScores(communityId, gameId),
    0,
    9,
    { by: 'rank', reverse: true }
  );
  if (rows.length === 0) return [];
  const names = await redis.hMGet(
    redisKeys.gameLeaderboardNames(communityId, gameId),
    rows.map((r) => r.member)
  );
  return rows.map((r, i) => ({
    redditUserId: r.member,
    username: names[i] ?? 'player',
    score: Math.round(r.score),
  }));
};

const hydrateGameSession = async (
  g: StoredGame,
  viewerId: string
): Promise<GameSession> => {
  const base = {
    gameId: g.gameId,
    communityId: g.communityId,
    roomId: g.roomId,
    type: g.type,
    title: g.title,
    hostId: g.hostId,
    hostUsername: g.hostUsername,
    status: g.status,
    createdAt: g.createdAt,
    updatedAt: g.updatedAt,
  };

  if (g.type === 'WOULD_YOU_RATHER') {
    const rNum = g.roundNum ?? 1;
    const myVoteRaw = await redis.hGet(
      redisKeys.gameVotes(g.communityId, g.gameId, `wyr_${rNum}`),
      viewerId
    );
    const myVote = myVoteRaw === 'A' || myVoteRaw === 'B' ? myVoteRaw : null;
    const votesA = g.wyrVotesA ?? 0;
    const votesB = g.wyrVotesB ?? 0;
    return {
      ...base,
      state: {
        kind: 'WOULD_YOU_RATHER',
        prompt: g.wyrPrompt ?? 'Would you rather...',
        optionA: g.wyrA ?? '',
        optionB: g.wyrB ?? '',
        votesA,
        votesB,
        totalVotes: votesA + votesB,
        myVote,
      },
    };
  }

  if (g.type === 'RED_GREEN_FLAG') {
    const rNum = g.roundNum ?? 1;
    const myVoteRaw = await redis.hGet(
      redisKeys.gameVotes(g.communityId, g.gameId, `rg_${rNum}`),
      viewerId
    );
    const myVote =
      myVoteRaw === 'RED' || myVoteRaw === 'GREEN' || myVoteRaw === 'DISASTER'
        ? myVoteRaw
        : null;
    const redVotes = g.rgRed ?? 0;
    const greenVotes = g.rgGreen ?? 0;
    const disasterVotes = g.rgDisaster ?? 0;
    return {
      ...base,
      state: {
        kind: 'RED_GREEN_FLAG',
        scenario: g.rgScenario ?? '',
        redVotes,
        greenVotes,
        disasterVotes,
        totalVotes: redVotes + greenVotes + disasterVotes,
        myVote,
      },
    };
  }

  if (g.type === 'QUICK_QUIZ') {
    const qIdx = g.quizQuestionIndex ?? 0;
    const q = QUICK_QUIZ_QUESTIONS[qIdx % QUICK_QUIZ_QUESTIONS.length];
    const myAnsRaw = await redis.hGet(
      redisKeys.gameVotes(g.communityId, g.gameId, `quiz_${qIdx}`),
      viewerId
    );
    const myAnswerIndex = myAnsRaw !== undefined ? Number.parseInt(myAnsRaw, 10) : null;
    const roundClosed = g.status === 'ENDED' || Date.now() >= (g.quizEndsAt ?? 0);
    const leaderboard = await getLeaderboard(g.communityId, g.gameId);
    return {
      ...base,
      state: {
        kind: 'QUICK_QUIZ',
        questionIndex: qIdx,
        totalQuestions: QUICK_QUIZ_QUESTIONS.length,
        question: q?.question ?? '',
        options: q ? [...q.options] : [],
        correctIndex: myAnswerIndex !== null || roundClosed ? (q?.correctIndex ?? 0) : null,
        roundEndsAt: g.quizEndsAt ?? Date.now(),
        myAnswerIndex: Number.isNaN(myAnswerIndex) ? null : myAnswerIndex,
        myAnswerCorrect:
          myAnswerIndex !== null && q ? myAnswerIndex === q.correctIndex : null,
        answeredCount: g.quizAnsweredCount ?? 0,
        leaderboard,
      },
    };
  }

  const leaderboard = await getLeaderboard(g.communityId, g.gameId);
  const canSeeSecret =
    g.gwClueGiverId === viewerId ||
    g.gwWinnerUsername !== null ||
    g.status === 'ENDED' ||
    Date.now() >= (g.gwEndsAt ?? 0);

  return {
    ...base,
    state: {
      kind: 'GUESS_THE_WORD',
      round: g.gwRound ?? 1,
      clueGiverId: g.gwClueGiverId ?? g.hostId,
      clueGiverUsername: g.gwClueGiverUsername ?? g.hostUsername,
      category: g.gwCategory ?? 'General',
      hint: g.gwHint ?? '',
      secretWord: canSeeSecret ? (g.gwWord ?? null) : null,
      clues: g.gwClues ?? [],
      recentGuesses: (g.gwGuesses ?? []).slice(-12),
      winnerUsername: g.gwWinnerUsername ?? null,
      roundEndsAt: g.gwEndsAt ?? Date.now(),
      leaderboard,
    },
  };
};

const getApprovedScenarioPool = async (communityId: string): Promise<string[]> => {
  const rows = await redis.zRange(
    redisKeys.gameScenariosApproved(communityId),
    0,
    49,
    { by: 'rank', reverse: true }
  );
  const custom: string[] = [];
  if (rows.length > 0) {
    const rawList = await redis.hMGet(
      redisKeys.gameScenariosData(communityId),
      rows.map((r) => r.member)
    );
    for (const raw of rawList) {
      if (!raw) continue;
      try {
        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed === 'object' && parsed !== null && 'text' in parsed && typeof parsed.text === 'string') {
          custom.push(parsed.text);
        }
      } catch {
        // skip
      }
    }
  }
  return [...custom, ...RED_GREEN_FLAG_SCENARIOS];
};

export const createGame = async (
  auth: AuthContext,
  body: Record<string, unknown>
): Promise<GameSession> => {
  if (!isValidGameType(body.type)) {
    throw new AppError('VALIDATION_ERROR', 'Choose a valid game type.', 400);
  }
  const type = body.type;
  const roomId =
    typeof body.roomId === 'string' && body.roomId.trim().length > 0
      ? body.roomId.trim()
      : null;

  const now = Date.now();
  const gameId = makeId('game');
  let game: StoredGame;

  if (type === 'WOULD_YOU_RATHER') {
    const idx = Math.floor(Math.random() * WOULD_YOU_RATHER_PROMPTS.length);
    const picked = WOULD_YOU_RATHER_PROMPTS[idx] ?? WOULD_YOU_RATHER_PROMPTS[0];
    game = {
      gameId,
      communityId: auth.communityId,
      roomId,
      type,
      title: 'Would You Rather?',
      hostId: auth.redditUserId,
      hostUsername: auth.username,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
      promptIndex: idx,
      wyrPrompt: picked.prompt,
      wyrA: picked.optionA,
      wyrB: picked.optionB,
      wyrVotesA: 0,
      wyrVotesB: 0,
    };
  } else if (type === 'RED_GREEN_FLAG') {
    const pool = await getApprovedScenarioPool(auth.communityId);
    const idx = Math.floor(Math.random() * pool.length);
    const scenario = pool[idx] ?? RED_GREEN_FLAG_SCENARIOS[0];
    game = {
      gameId,
      communityId: auth.communityId,
      roomId,
      type,
      title: 'Red Flag or Green Flag',
      hostId: auth.redditUserId,
      hostUsername: auth.username,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
      promptIndex: idx,
      rgScenario: scenario,
      rgRed: 0,
      rgGreen: 0,
      rgDisaster: 0,
    };
  } else if (type === 'QUICK_QUIZ') {
    game = {
      gameId,
      communityId: auth.communityId,
      roomId,
      type,
      title: 'Quick Quiz Battle',
      hostId: auth.redditUserId,
      hostUsername: auth.username,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
      promptIndex: 0,
      roundNum: 1,
      quizQuestionIndex: 0,
      quizEndsAt: now + 60_000,
      quizAnsweredCount: 0,
    };
  } else {
    const idx = Math.floor(Math.random() * GUESS_WORD_BANK.length);
    const entry = GUESS_WORD_BANK[idx] ?? GUESS_WORD_BANK[0];
    game = {
      gameId,
      communityId: auth.communityId,
      roomId,
      type,
      title: 'Guess the Word',
      hostId: auth.redditUserId,
      hostUsername: auth.username,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
      promptIndex: idx,
      gwRound: 1,
      gwClueGiverId: auth.redditUserId,
      gwClueGiverUsername: auth.username,
      gwWord: entry.word,
      gwCategory: entry.category,
      gwHint: entry.hint,
      gwClues: [],
      gwGuesses: [],
      gwWinnerUsername: null,
      gwEndsAt: now + 90_000,
    };
  }

  await saveStoredGame(game);
  await pushSocialActivity(auth.communityId, {
    type: 'GAME_STARTED',
    actorId: auth.redditUserId,
    actorUsername: auth.username,
    actorAvatarUrl: auth.avatarUrl,
    title: game.title,
    subtitle: 'Jump in and play live',
    entityId: gameId,
  });
  await publishCommunityEvent(auth.communityId, 'GAME_UPDATED', gameId, {
    type: game.type,
  });
  if (roomId) {
    await publishRoomEvent(roomId, 'GAME_UPDATED', gameId, { type: game.type });
  }
  return hydrateGameSession(game, auth.redditUserId);
};

export const listGames = async (
  auth: AuthContext,
  roomId?: string
): Promise<GameSession[]> => {
  const rows = await redis.zRange(
    redisKeys.gamesActive(auth.communityId),
    0,
    24,
    { by: 'rank', reverse: true }
  );
  if (rows.length === 0) return [];
  const loaded = await Promise.all(
    rows.map((r) => loadStoredGame(auth.communityId, r.member))
  );
  const filtered = loaded.filter((g): g is StoredGame => {
    if (!g) return false;
    if (roomId && g.roomId !== roomId) return false;
    return true;
  });
  return Promise.all(filtered.map((g) => hydrateGameSession(g, auth.redditUserId)));
};

export const getGame = async (
  auth: AuthContext,
  gameId: string
): Promise<GameSession> => {
  const g = await loadStoredGame(auth.communityId, gameId);
  if (!g) throw new AppError('GAME_NOT_FOUND', 'Game not found.', 404);
  return hydrateGameSession(g, auth.redditUserId);
};

export const performGameAction = async (
  auth: AuthContext,
  gameId: string,
  body: Record<string, unknown>
): Promise<GameSession> => {
  const g = await loadStoredGame(auth.communityId, gameId);
  if (!g) throw new AppError('GAME_NOT_FOUND', 'Game not found.', 404);
  const action = typeof body.action === 'string' ? body.action : '';

  if (action === 'END') {
    if (g.hostId !== auth.redditUserId && !auth.isSubredditMod) {
      throw new AppError('FORBIDDEN', 'Only the host can end this game.', 403);
    }
    g.status = 'ENDED';
    g.updatedAt = Date.now();
    await saveStoredGame(g);
    await publishCommunityEvent(auth.communityId, 'GAME_UPDATED', gameId, {
      status: 'ENDED',
    });
    return hydrateGameSession(g, auth.redditUserId);
  }

  if (g.status !== 'ACTIVE') {
    throw new AppError('GAME_ENDED', 'This game round has ended.', 409);
  }

  const recordPlayed = async () => {
    await incrementUserStat(auth.communityId, auth.redditUserId, 'gamesPlayed', 1);
    await incrementUserStat(auth.communityId, auth.redditUserId, 'reputation', 5);
    await incrementUserStat(auth.communityId, auth.redditUserId, 'coins', 8);
    await evaluateAndAwardBadges(auth.communityId, auth.redditUserId);
  };

  if (g.type === 'WOULD_YOU_RATHER') {
    const rNum = g.roundNum ?? 1;
    if (action === 'VOTE') {
      const choice = body.choice === 'A' || body.choice === 'B' ? body.choice : null;
      if (!choice) throw new AppError('VALIDATION_ERROR', 'Choose A or B.', 400);
      const voteKey = redisKeys.gameVotes(auth.communityId, gameId, `wyr_${rNum}`);
      const added = await redis.hSetNX(voteKey, auth.redditUserId, choice);
      if (added !== 1) throw new AppError('ALREADY_VOTED', 'You already voted on this round.', 409);
      if (choice === 'A') g.wyrVotesA = (g.wyrVotesA ?? 0) + 1;
      else g.wyrVotesB = (g.wyrVotesB ?? 0) + 1;
      await recordPlayed();
    } else if (action === 'NEXT') {
      if (g.hostId !== auth.redditUserId && !auth.isSubredditMod) {
        throw new AppError('FORBIDDEN', 'Only the host can advance the prompt.', 403);
      }
      const nextIdx = (g.promptIndex + 1) % WOULD_YOU_RATHER_PROMPTS.length;
      const picked = WOULD_YOU_RATHER_PROMPTS[nextIdx] ?? WOULD_YOU_RATHER_PROMPTS[0];
      g.promptIndex = nextIdx;
      g.roundNum = rNum + 1;
      g.wyrPrompt = picked.prompt;
      g.wyrA = picked.optionA;
      g.wyrB = picked.optionB;
      g.wyrVotesA = 0;
      g.wyrVotesB = 0;
    } else {
      throw new AppError('INVALID_ACTION', 'Unknown game action.', 400);
    }
  } else if (g.type === 'RED_GREEN_FLAG') {
    const rNum = g.roundNum ?? 1;
    if (action === 'VOTE') {
      const choice =
        body.choice === 'RED' || body.choice === 'GREEN' || body.choice === 'DISASTER'
          ? body.choice
          : null;
      if (!choice) throw new AppError('VALIDATION_ERROR', 'Pick a valid flag.', 400);
      const voteKey = redisKeys.gameVotes(auth.communityId, gameId, `rg_${rNum}`);
      const added = await redis.hSetNX(voteKey, auth.redditUserId, choice);
      if (added !== 1) throw new AppError('ALREADY_VOTED', 'You already voted on this scenario.', 409);
      if (choice === 'RED') g.rgRed = (g.rgRed ?? 0) + 1;
      else if (choice === 'GREEN') g.rgGreen = (g.rgGreen ?? 0) + 1;
      else g.rgDisaster = (g.rgDisaster ?? 0) + 1;
      await recordPlayed();
    } else if (action === 'NEXT') {
      if (g.hostId !== auth.redditUserId && !auth.isSubredditMod) {
        throw new AppError('FORBIDDEN', 'Only the host can load the next scenario.', 403);
      }
      const pool = await getApprovedScenarioPool(auth.communityId);
      const nextIdx = (g.promptIndex + 1) % pool.length;
      g.promptIndex = nextIdx;
      g.roundNum = rNum + 1;
      g.rgScenario = pool[nextIdx] ?? RED_GREEN_FLAG_SCENARIOS[0];
      g.rgRed = 0;
      g.rgGreen = 0;
      g.rgDisaster = 0;
    } else {
      throw new AppError('INVALID_ACTION', 'Unknown game action.', 400);
    }
  } else if (g.type === 'QUICK_QUIZ') {
    const qIdx = g.quizQuestionIndex ?? 0;
    const q = QUICK_QUIZ_QUESTIONS[qIdx % QUICK_QUIZ_QUESTIONS.length];
    if (action === 'ANSWER') {
      if (Date.now() > (g.quizEndsAt ?? 0)) {
        throw new AppError('ROUND_CLOSED', 'Time is up for this question!', 409);
      }
      const answerIndex =
        typeof body.answerIndex === 'number' ? Math.floor(body.answerIndex) : -1;
      if (!q || answerIndex < 0 || answerIndex >= q.options.length) {
        throw new AppError('VALIDATION_ERROR', 'Choose a valid option.', 400);
      }
      const voteKey = redisKeys.gameVotes(auth.communityId, gameId, `quiz_${qIdx}`);
      const added = await redis.hSetNX(voteKey, auth.redditUserId, String(answerIndex));
      if (added !== 1) throw new AppError('ALREADY_ANSWERED', 'You already answered this question.', 409);
      g.quizAnsweredCount = (g.quizAnsweredCount ?? 0) + 1;
      await redis.hSet(redisKeys.gameLeaderboardNames(auth.communityId, gameId), {
        [auth.redditUserId]: auth.username,
      });
      if (answerIndex === q.correctIndex) {
        const remainingSec = Math.max(0, Math.ceil(((g.quizEndsAt ?? 0) - Date.now()) / 1000));
        const points = 100 + remainingSec * 3;
        await redis.zIncrBy(redisKeys.gameScores(auth.communityId, gameId), auth.redditUserId, points);
        await incrementUserStat(auth.communityId, auth.redditUserId, 'gamesWon', 1);
      }
      await recordPlayed();
    } else if (action === 'NEXT') {
      if (g.hostId !== auth.redditUserId && !auth.isSubredditMod) {
        throw new AppError('FORBIDDEN', 'Only the host can start the next question.', 403);
      }
      const next = qIdx + 1;
      if (next >= QUICK_QUIZ_QUESTIONS.length) {
        g.status = 'ENDED';
      } else {
        g.quizQuestionIndex = next;
        g.quizEndsAt = Date.now() + 60_000;
        g.quizAnsweredCount = 0;
      }
    } else {
      throw new AppError('INVALID_ACTION', 'Unknown quiz action.', 400);
    }
  } else if (g.type === 'GUESS_THE_WORD') {
    if (action === 'CLUE') {
      if (auth.redditUserId !== g.gwClueGiverId) {
        throw new AppError('FORBIDDEN', 'Only the clue-giver can submit clues.', 403);
      }
      const clue = typeof body.clue === 'string' ? sanitizePlainText(body.clue).slice(0, 80) : '';
      if (!clue) throw new AppError('VALIDATION_ERROR', 'Clue cannot be empty.', 400);
      if (g.gwWord && clue.toLowerCase().includes(g.gwWord.toLowerCase())) {
        throw new AppError('VALIDATION_ERROR', 'Your clue cannot contain the secret word!', 400);
      }
      g.gwClues = [...(g.gwClues ?? []).slice(-7), clue];
    } else if (action === 'GUESS') {
      if (auth.redditUserId === g.gwClueGiverId) {
        throw new AppError('FORBIDDEN', 'You cannot guess your own word.', 403);
      }
      if (g.gwWinnerUsername) {
        throw new AppError('ROUND_CLOSED', 'Someone already guessed the word! Start the next round.', 409);
      }
      if (Date.now() > (g.gwEndsAt ?? 0)) {
        throw new AppError('ROUND_CLOSED', 'Time is up for this round!', 409);
      }
      const guess = typeof body.guess === 'string' ? sanitizePlainText(body.guess).slice(0, 40) : '';
      if (!guess) throw new AppError('VALIDATION_ERROR', 'Enter a word to guess.', 400);
      const correct =
        g.gwWord !== undefined &&
        guess.toLowerCase() === g.gwWord.toLowerCase();
      const entry = {
        redditUserId: auth.redditUserId,
        username: auth.username,
        guess,
        correct,
        createdAt: Date.now(),
      };
      g.gwGuesses = [...(g.gwGuesses ?? []).slice(-19), entry];
      await redis.hSet(redisKeys.gameLeaderboardNames(auth.communityId, gameId), {
        [auth.redditUserId]: auth.username,
        ...(g.gwClueGiverId && g.gwClueGiverUsername
          ? { [g.gwClueGiverId]: g.gwClueGiverUsername }
          : {}),
      });
      if (correct) {
        g.gwWinnerUsername = auth.username;
        await redis.zIncrBy(redisKeys.gameScores(auth.communityId, gameId), auth.redditUserId, 150);
        if (g.gwClueGiverId) {
          await redis.zIncrBy(redisKeys.gameScores(auth.communityId, gameId), g.gwClueGiverId, 75);
        }
        await incrementUserStat(auth.communityId, auth.redditUserId, 'gamesWon', 1);
      }
      await recordPlayed();
    } else if (action === 'NEXT') {
      if (g.hostId !== auth.redditUserId && !auth.isSubredditMod) {
        throw new AppError('FORBIDDEN', 'Only the host can start the next round.', 403);
      }
      const nextIdx = (g.promptIndex + 1) % GUESS_WORD_BANK.length;
      const entry = GUESS_WORD_BANK[nextIdx] ?? GUESS_WORD_BANK[0];
      g.promptIndex = nextIdx;
      g.gwRound = (g.gwRound ?? 1) + 1;
      g.gwWord = entry.word;
      g.gwCategory = entry.category;
      g.gwHint = entry.hint;
      g.gwClues = [];
      g.gwGuesses = [];
      g.gwWinnerUsername = null;
      g.gwEndsAt = Date.now() + 90_000;
    } else {
      throw new AppError('INVALID_ACTION', 'Unknown action.', 400);
    }
  }

  g.updatedAt = Date.now();
  await saveStoredGame(g);
  await publishCommunityEvent(auth.communityId, 'GAME_UPDATED', gameId, {
    type: g.type,
  });
  if (g.roomId) {
    await publishRoomEvent(g.roomId, 'GAME_UPDATED', gameId, { type: g.type });
  }
  return hydrateGameSession(g, auth.redditUserId);
};

export const submitScenario = async (
  auth: AuthContext,
  textRaw: unknown
): Promise<ScenarioSubmission> => {
  const text = typeof textRaw === 'string' ? sanitizePlainText(textRaw) : '';
  if (text.length < 10 || text.length > LIMITS.SCENARIO_MAX_LENGTH) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Scenario must be 10–${LIMITS.SCENARIO_MAX_LENGTH} characters.`,
      400
    );
  }
  const submission: ScenarioSubmission = {
    scenarioId: makeId('scn'),
    communityId: auth.communityId,
    authorId: auth.redditUserId,
    authorUsername: auth.username,
    text,
    status: auth.isSubredditMod ? 'APPROVED' : 'PENDING',
    createdAt: Date.now(),
  };
  await redis.hSet(redisKeys.gameScenariosData(auth.communityId), {
    [submission.scenarioId]: JSON.stringify(submission),
  });
  const targetIdx = auth.isSubredditMod
    ? redisKeys.gameScenariosApproved(auth.communityId)
    : redisKeys.gameScenariosPending(auth.communityId);
  await redis.zAdd(targetIdx, { member: submission.scenarioId, score: submission.createdAt });
  return submission;
};

const isScenarioSubmission = (v: unknown): v is ScenarioSubmission =>
  typeof v === 'object' &&
  v !== null &&
  'scenarioId' in v &&
  'text' in v &&
  'authorId' in v &&
  'authorUsername' in v;

export const listPendingScenarios = async (
  auth: AuthContext
): Promise<ScenarioSubmission[]> => {
  if (!auth.isSubredditMod) {
    throw new AppError('FORBIDDEN', 'Moderator access required.', 403);
  }
  const rows = await redis.zRange(
    redisKeys.gameScenariosPending(auth.communityId),
    0,
    49,
    { by: 'rank', reverse: true }
  );
  if (rows.length === 0) return [];
  const rawList = await redis.hMGet(
    redisKeys.gameScenariosData(auth.communityId),
    rows.map((r) => r.member)
  );
  const out: ScenarioSubmission[] = [];
  for (const raw of rawList) {
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isScenarioSubmission(parsed)) {
        out.push(parsed);
      }
    } catch {
      // skip
    }
  }
  return out;
};

export const reviewScenario = async (
  auth: AuthContext,
  scenarioId: string,
  approve: boolean
): Promise<ScenarioSubmission> => {
  if (!auth.isSubredditMod) {
    throw new AppError('FORBIDDEN', 'Moderator access required.', 403);
  }
  const raw = await redis.hGet(redisKeys.gameScenariosData(auth.communityId), scenarioId);
  if (!raw) throw new AppError('NOT_FOUND', 'Scenario not found.', 404);
  const parsed: unknown = JSON.parse(raw);
  if (!isScenarioSubmission(parsed)) {
    throw new AppError('CORRUPT_DATA', 'Scenario record is invalid.', 500);
  }
  const updated: ScenarioSubmission = {
    ...parsed,
    status: approve ? 'APPROVED' : 'REJECTED',
  };
  await redis.hSet(redisKeys.gameScenariosData(auth.communityId), {
    [scenarioId]: JSON.stringify(updated),
  });
  await redis.zRem(redisKeys.gameScenariosPending(auth.communityId), [scenarioId]);
  if (approve) {
    await redis.zAdd(redisKeys.gameScenariosApproved(auth.communityId), {
      member: scenarioId,
      score: Date.now(),
    });
  }
  return updated;
};
