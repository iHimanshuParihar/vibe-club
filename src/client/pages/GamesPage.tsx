import { useCallback, useEffect, useRef, useState } from 'react';
import { communityChannel, LIMITS } from '../../shared/constants/index';
import type {
  CurrentUserProfile,
  GameSession,
  GameType,
  LeaderboardEntry,
  RealtimeEnvelope,
} from '../../shared/types/index';
import { gameApi } from '../services/api';
import { sfx } from '../services/audio';
import { useRealtime } from '../hooks/useRealtime';
import { ConfettiBurst } from '../components/common/Confetti';
import { EmptyState, LiveDot, Modal, SkeletonCard } from '../components/common/UI';

type GamesPageProps = {
  currentUser: CurrentUserProfile;
  roomIdContext?: string | null | undefined;
  onClearRoomContext?: (() => void) | undefined;
  notify: (msg: string) => void;
};

const GAME_CATALOG: Array<{
  type: GameType;
  emoji: string;
  title: string;
  tagline: string;
  gradient: string;
}> = [
  {
    type: 'WOULD_YOU_RATHER',
    emoji: '⚖️',
    title: 'Would You Rather?',
    tagline: 'Hot-take dilemmas. Live percentage splits.',
    gradient: 'from-violet-600/35 to-fuchsia-600/20',
  },
  {
    type: 'RED_GREEN_FLAG',
    emoji: '🚩',
    title: 'Red Flag / Green Flag',
    tagline: 'Judge dating & friend scenarios — or submit yours.',
    gradient: 'from-rose-600/35 to-amber-500/20',
  },
  {
    type: 'QUICK_QUIZ',
    emoji: '⚡',
    title: 'Quick Quiz Battle',
    tagline: 'Speed-scored trivia with a live leaderboard.',
    gradient: 'from-cyan-500/35 to-blue-600/20',
  },
  {
    type: 'GUESS_THE_WORD',
    emoji: '🕵️',
    title: 'Guess the Word',
    tagline: 'Give sneaky clues while the room races to guess.',
    gradient: 'from-emerald-500/35 to-teal-600/20',
  },
];

const LeaderboardBox = ({ entries }: { entries: LeaderboardEntry[] }) => {
  if (entries.length === 0) return null;
  const medals = ['🥇', '🥈', '🥉'];
  return (
    <div className="rounded-2xl border border-amber-400/20 bg-amber-500/8 p-3.5">
      <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-amber-300">
        🏆 Leaderboard
      </p>
      <div className="flex flex-col gap-1.5">
        {entries.slice(0, 5).map((entry, idx) => (
          <div
            key={entry.redditUserId}
            className="flex items-center justify-between rounded-xl bg-black/25 px-3 py-1.5 text-xs"
          >
            <span className="font-semibold text-slate-100">
              {medals[idx] ?? `${idx + 1}.`} u/{entry.username}
            </span>
            <span className="font-black text-amber-300">{entry.score} pts</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const GamesPage = ({
  currentUser,
  roomIdContext,
  onClearRoomContext,
  notify,
}: GamesPageProps) => {
  const [games, setGames] = useState<GameSession[]>([]);
  const [activeGame, setActiveGame] = useState<GameSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState<GameType | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const [clueInput, setClueInput] = useState('');
  const [guessInput, setGuessInput] = useState('');
  const [showScenarioModal, setShowScenarioModal] = useState(false);
  const [scenarioText, setScenarioText] = useState('');
  const [confetti, setConfetti] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const activeGameId = activeGame?.gameId ?? null;
  const reqSeqRef = useRef(0);

  const triggerConfetti = useCallback(() => {
    setConfetti(true);
    window.setTimeout(() => setConfetti(false), 1900);
  }, []);

  const loadGames = useCallback(async () => {
    try {
      const list = await gameApi.list(roomIdContext ?? undefined);
      setGames(list);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load games');
    } finally {
      setLoading(false);
    }
  }, [roomIdContext, notify]);

  useEffect(() => {
    setLoading(true);
    void loadGames();
  }, [loadGames]);

  const refreshActiveGame = useCallback(async (gameId: string) => {
    const seq = ++reqSeqRef.current;
    try {
      const fresh = await gameApi.get(gameId);
      if (seq === reqSeqRef.current) {
        setActiveGame(fresh);
        setGames((prev) =>
          prev.map((g) => (g.gameId === fresh.gameId ? fresh : g))
        );
      }
    } catch {
      // ignore transient poll error
    }
  }, []);

  // Poll only active open game with monotonic sequence protection
  useEffect(() => {
    if (!activeGameId) return;
    const poll = window.setInterval(() => {
      void refreshActiveGame(activeGameId);
    }, 3500);
    return () => window.clearInterval(poll);
  }, [activeGameId, refreshActiveGame]);

  // Live 1s countdown clock for timed rounds
  useEffect(() => {
    if (!activeGameId) return;
    const tick = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [activeGameId]);

  // Instant realtime updates for community game events
  const handleRealtime = useCallback(
    (event: RealtimeEnvelope) => {
      if (event.type !== 'GAME_UPDATED') return;
      void loadGames();
      if (activeGameId && event.entityId === activeGameId) {
        void refreshActiveGame(activeGameId);
      }
    },
    [loadGames, activeGameId, refreshActiveGame]
  );

  useRealtime(communityChannel(currentUser.communityId), handleRealtime);

  const handleLaunch = async (type: GameType) => {
    sfx.click();
    setCreating(type);
    try {
      const created = await gameApi.create(type, roomIdContext ?? null);
      reqSeqRef.current += 1;
      setGames((prev) => [created, ...prev]);
      setActiveGame(created);
      sfx.fanfare();
      notify(`${created.title} is live! 🎮`);
    } catch (err) {
      sfx.wrong();
      notify(err instanceof Error ? err.message : 'Could not start game');
    } finally {
      setCreating(null);
    }
  };

  const handleAction = async (
    gameId: string,
    payload: Record<string, unknown>
  ) => {
    if (actionBusy) return;
    setActionBusy(true);
    reqSeqRef.current += 1;
    try {
      const prev = activeGame;
      const updated = await gameApi.action(gameId, payload);
      setActiveGame(updated);
      setGames((list) =>
        list.map((g) => (g.gameId === updated.gameId ? updated : g))
      );

      if (payload.action === 'VOTE') {
        sfx.vote();
      } else if (payload.action === 'ANSWER' && updated.state.kind === 'QUICK_QUIZ') {
        if (updated.state.myAnswerCorrect) {
          sfx.correct();
          triggerConfetti();
          notify('Spot on! Points added 🎉');
        } else {
          sfx.wrong();
          notify('Ooh close one! Better luck next question');
        }
      } else if (payload.action === 'CLUE') {
        sfx.send();
        setClueInput('');
      } else if (payload.action === 'GUESS' && updated.state.kind === 'GUESS_THE_WORD') {
        setGuessInput('');
        const prevWinner =
          prev?.state.kind === 'GUESS_THE_WORD' ? prev.state.winnerUsername : null;
        if (!prevWinner && updated.state.winnerUsername) {
          sfx.fanfare();
          triggerConfetti();
          notify(`🎉 You guessed "${updated.state.secretWord}"! +150 pts`);
        } else {
          sfx.wrong();
        }
      } else if (payload.action === 'NEXT') {
        sfx.join();
      }
    } catch (err) {
      sfx.wrong();
      notify(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitScenario = async () => {
    try {
      const res = await gameApi.submitScenario(scenarioText.trim());
      setScenarioText('');
      setShowScenarioModal(false);
      sfx.fanfare();
      notify(
        res.status === 'APPROVED'
          ? 'Scenario added directly to the deck!'
          : 'Scenario sent for mod review. Thanks!'
      );
    } catch (err) {
      sfx.wrong();
      notify(err instanceof Error ? err.message : 'Failed to submit scenario');
    }
  };

  const pct = (part: number, total: number) =>
    total <= 0 ? 0 : Math.round((part / total) * 100);

  const timeLeft = (endsAt: number) => Math.max(0, Math.ceil((endsAt - nowMs) / 1000));

  const isGameHost =
    activeGame !== null &&
    (activeGame.hostId === currentUser.redditUserId || currentUser.isSubredditMod);

  return (
    <div className="animate-vc-pop flex flex-col gap-6">
      <ConfettiBurst active={confetti} />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-white">
            Social Games Arcade
          </h1>
          <p className="text-xs text-slate-400">
            Lightweight chaos with sounds, confetti &amp; live scoreboards.
          </p>
          {roomIdContext ? (
            <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-violet-500/20 px-3 py-1 text-[11px] font-semibold text-violet-200">
              <span>Linked to active room</span>
              {onClearRoomContext ? (
                <button
                  type="button"
                  onClick={onClearRoomContext}
                  className="cursor-pointer underline hover:text-white"
                >
                  Show all
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => {
            sfx.click();
            setShowScenarioModal(true);
          }}
          className="vc-glass cursor-pointer rounded-full px-4 py-2 text-xs font-bold text-rose-200 transition hover:border-rose-400/50"
        >
          🚩 Submit Flag Scenario
        </button>
      </div>

      {/* Launch Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {GAME_CATALOG.map((g) => (
          <button
            key={g.type}
            type="button"
            disabled={creating !== null}
            onClick={() => {
              void handleLaunch(g.type);
            }}
            className="vc-glass vc-card-hover relative flex cursor-pointer flex-col items-start overflow-hidden rounded-3xl p-4 text-left disabled:opacity-60"
          >
            <div
              className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${g.gradient}`}
            />
            <span className="relative z-10 text-3xl">{g.emoji}</span>
            <h3 className="relative z-10 mt-2.5 text-sm font-extrabold text-white">
              {g.title}
            </h3>
            <p className="relative z-10 mt-1 text-[11px] leading-snug text-slate-300">
              {g.tagline}
            </p>
            <span className="relative z-10 mt-3 rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
              {creating === g.type ? 'Starting...' : 'Start Round'}
            </span>
          </button>
        ))}
      </div>

      {/* Active Game Sessions */}
      <section>
        <div className="mb-3 flex items-center gap-2">
          <h2 className="text-lg font-extrabold text-white">Live Sessions</h2>
          <LiveDot label={`${games.length}`} />
        </div>

        {loading ? (
          <SkeletonCard className="h-32" />
        ) : games.length === 0 ? (
          <EmptyState
            emoji="🎮"
            title="No active games right now"
            subtitle="Pick any card above to launch a live round for the community."
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {games.map((g) => (
              <button
                key={g.gameId}
                type="button"
                onClick={() => {
                  sfx.click();
                  reqSeqRef.current += 1;
                  setActiveGame(g);
                }}
                className="vc-glass vc-card-hover flex cursor-pointer items-center justify-between gap-3 rounded-2xl p-4 text-left"
              >
                <div>
                  <p className="text-sm font-extrabold text-white">{g.title}</p>
                  <p className="text-[11px] text-slate-400">
                    Hosted by u/{g.hostUsername}
                  </p>
                </div>
                <span className="rounded-full bg-violet-500/35 px-3.5 py-1.5 text-xs font-bold text-violet-100">
                  Play →
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Active Game Modal — rendered via Portal over entire viewport */}
      <Modal
        open={activeGame !== null}
        title={activeGame?.title ?? 'Game'}
        subtitle={
          activeGame
            ? `Hosted by u/${activeGame.hostUsername} · ${activeGame.status === 'ACTIVE' ? 'Live round' : 'Ended'}`
            : undefined
        }
        size="lg"
        onClose={() => setActiveGame(null)}
      >
        {activeGame ? (
          <div className="flex flex-col gap-4">
            {/* WOULD YOU RATHER */}
            {activeGame.state.kind === 'WOULD_YOU_RATHER' ? (
              <>
                <div className="rounded-2xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/10 p-3 text-center">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-violet-200">
                    ⚖️ {activeGame.state.prompt}
                  </p>
                </div>
                <div className="flex flex-col gap-3">
                  {(
                    [
                      ['A', activeGame.state.optionA, activeGame.state.votesA, 'from-violet-500 to-indigo-500'],
                      ['B', activeGame.state.optionB, activeGame.state.votesB, 'from-pink-500 to-rose-500'],
                    ] as const
                  ).map(([choice, text, votes, bar]) => {
                    const total =
                      activeGame.state.kind === 'WOULD_YOU_RATHER'
                        ? activeGame.state.totalVotes
                        : 0;
                    const share = pct(votes, total);
                    const picked =
                      activeGame.state.kind === 'WOULD_YOU_RATHER' &&
                      activeGame.state.myVote === choice;
                    const voted =
                      activeGame.state.kind === 'WOULD_YOU_RATHER' &&
                      activeGame.state.myVote !== null;
                    return (
                      <button
                        key={choice}
                        type="button"
                        disabled={voted || actionBusy}
                        onClick={() => {
                          void handleAction(activeGame.gameId, {
                            action: 'VOTE',
                            choice,
                          });
                        }}
                        className={`relative overflow-hidden rounded-2xl border p-4 text-left transition ${
                          picked
                            ? 'border-violet-400 bg-violet-500/20 shadow-[0_0_24px_-6px_rgba(168,85,247,0.55)]'
                            : 'border-white/10 bg-white/[0.05] hover:border-violet-400/50 hover:bg-white/[0.08]'
                        } ${voted ? 'cursor-default' : 'cursor-pointer active:scale-[0.98]'}`}
                      >
                        {voted ? (
                          <div
                            className={`absolute inset-y-0 left-0 bg-gradient-to-r ${bar} opacity-30 transition-all duration-700 ease-out`}
                            style={{ width: `${share}%` }}
                          />
                        ) : null}
                        <div className="relative z-10 flex items-center justify-between gap-3">
                          <span className="text-sm font-bold text-white">
                            {picked ? '✓ ' : ''}{text}
                          </span>
                          {voted ? (
                            <span className="shrink-0 text-sm font-black text-white">
                              {share}%
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-center text-[11px] font-semibold text-slate-400">
                  {activeGame.state.totalVotes}{' '}
                  {activeGame.state.totalVotes === 1 ? 'vote' : 'votes'} locked in
                </p>
              </>
            ) : null}

            {/* RED FLAG / GREEN FLAG */}
            {activeGame.state.kind === 'RED_GREEN_FLAG' ? (
              <>
                <div className="rounded-2xl border border-rose-500/20 bg-gradient-to-br from-rose-500/12 to-amber-500/8 p-4 text-center text-sm font-bold leading-relaxed text-white">
                  “{activeGame.state.scenario}”
                </div>
                <div className="flex flex-col gap-2.5">
                  {(
                    [
                      ['RED', '🚩 Red Flag', activeGame.state.redVotes, 'bg-rose-500/40', 'border-rose-500/40 text-rose-100'],
                      ['GREEN', '🟢 Green Flag', activeGame.state.greenVotes, 'bg-emerald-500/40', 'border-emerald-500/40 text-emerald-100'],
                      ['DISASTER', '💀 Walking Disaster', activeGame.state.disasterVotes, 'bg-fuchsia-500/40', 'border-fuchsia-500/40 text-fuchsia-100'],
                    ] as const
                  ).map(([choice, label, votes, fill, border]) => {
                    const total =
                      activeGame.state.kind === 'RED_GREEN_FLAG'
                        ? activeGame.state.totalVotes
                        : 0;
                    const share = pct(votes, total);
                    const picked =
                      activeGame.state.kind === 'RED_GREEN_FLAG' &&
                      activeGame.state.myVote === choice;
                    const voted =
                      activeGame.state.kind === 'RED_GREEN_FLAG' &&
                      activeGame.state.myVote !== null;
                    return (
                      <button
                        key={choice}
                        type="button"
                        disabled={voted || actionBusy}
                        onClick={() => {
                          void handleAction(activeGame.gameId, {
                            action: 'VOTE',
                            choice,
                          });
                        }}
                        className={`relative overflow-hidden rounded-2xl border bg-white/[0.04] px-4 py-3.5 text-sm font-bold transition ${border} ${
                          picked ? 'ring-2 ring-white/60' : ''
                        } ${voted ? 'cursor-default' : 'cursor-pointer hover:bg-white/[0.09] active:scale-[0.98]'}`}
                      >
                        {voted ? (
                          <div
                            className={`absolute inset-y-0 left-0 ${fill} transition-all duration-700 ease-out`}
                            style={{ width: `${share}%` }}
                          />
                        ) : null}
                        <div className="relative z-10 flex items-center justify-between">
                          <span>
                            {picked ? '✓ ' : ''}
                            {label}
                          </span>
                          {voted ? (
                            <span>
                              {share}% ({votes})
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-center text-[11px] font-semibold text-slate-400">
                  {activeGame.state.totalVotes}{' '}
                  {activeGame.state.totalVotes === 1 ? 'verdict' : 'verdicts'} in
                </p>
              </>
            ) : null}

            {/* QUICK QUIZ */}
            {activeGame.state.kind === 'QUICK_QUIZ' ? (
              <>
                {(() => {
                  const left = timeLeft(activeGame.state.roundEndsAt);
                  const progress = Math.min(100, Math.round((left / 60) * 100));
                  return (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-cyan-300">
                          Question {activeGame.state.questionIndex + 1} /{' '}
                          {activeGame.state.totalQuestions}
                        </span>
                        <span
                          className={
                            left <= 10 ? 'animate-pulse text-rose-400' : 'text-slate-300'
                          }
                        >
                          {left > 0 ? `⏱ ${left}s left` : 'Time’s up!'}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            left <= 10
                              ? 'bg-rose-500'
                              : 'bg-gradient-to-r from-cyan-400 to-violet-500'
                          }`}
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  );
                })()}

                <div className="rounded-2xl border border-cyan-500/20 bg-white/[0.05] p-4 text-sm font-bold text-white">
                  {activeGame.state.question}
                </div>

                <div className="grid gap-2">
                  {activeGame.state.options.map((opt, idx) => {
                    const state = activeGame.state;
                    if (state.kind !== 'QUICK_QUIZ') return null;
                    const answered = state.myAnswerIndex !== null;
                    const expired = timeLeft(state.roundEndsAt) === 0;
                    const locked = answered || expired || actionBusy;
                    const isCorrect = state.correctIndex === idx;
                    const isMyPick = state.myAnswerIndex === idx;
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={locked}
                        onClick={() => {
                          void handleAction(activeGame.gameId, {
                            action: 'ANSWER',
                            answerIndex: idx,
                          });
                        }}
                        className={`rounded-2xl border px-4 py-3 text-left text-xs font-bold transition ${
                          (answered || expired) && isCorrect
                            ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                            : answered && isMyPick
                              ? 'border-rose-400 bg-rose-500/25 text-rose-100'
                              : locked
                                ? 'border-white/8 bg-white/[0.02] text-slate-400'
                                : 'cursor-pointer border-white/10 bg-white/[0.05] text-white hover:border-cyan-400/60 hover:bg-cyan-500/10 active:scale-[0.98]'
                        }`}
                      >
                        {opt}
                        {(answered || expired) && isCorrect ? '  ✅' : ''}
                        {answered && isMyPick && !isCorrect ? '  ❌' : ''}
                      </button>
                    );
                  })}
                </div>

                <p className="text-center text-[11px] text-slate-400">
                  {activeGame.state.answeredCount} answered this round
                </p>

                <LeaderboardBox entries={activeGame.state.leaderboard} />
              </>
            ) : null}

            {/* GUESS THE WORD */}
            {activeGame.state.kind === 'GUESS_THE_WORD' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-emerald-500/12 px-4 py-2.5 text-xs">
                  <span className="font-bold text-emerald-300">
                    {activeGame.state.category} · Round {activeGame.state.round}
                  </span>
                  <span className="font-semibold text-slate-200">
                    ⏱ {timeLeft(activeGame.state.roundEndsAt)}s
                  </span>
                </div>
                <p className="text-xs italic text-slate-300">
                  Clue-giver: <strong className="text-white">u/{activeGame.state.clueGiverUsername}</strong> · Hint: {activeGame.state.hint}
                </p>

                {activeGame.state.secretWord ? (
                  <div className="rounded-2xl border border-amber-400/35 bg-amber-500/15 p-3 text-center">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      {activeGame.state.winnerUsername
                        ? `🎉 u/${activeGame.state.winnerUsername} nailed it!`
                        : 'Secret Word (only you can see)'}
                    </p>
                    <p className="mt-1 font-mono text-xl font-black uppercase tracking-widest text-white">
                      {activeGame.state.secretWord}
                    </p>
                  </div>
                ) : null}

                {activeGame.state.clues.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {activeGame.state.clues.map((c, i) => (
                      <span
                        key={`${c}_${i}`}
                        className="rounded-full bg-violet-500/25 px-3 py-1 text-xs font-semibold text-violet-100"
                      >
                        💡 {c}
                      </span>
                    ))}
                  </div>
                ) : null}

                {activeGame.state.clueGiverId === currentUser.redditUserId ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleAction(activeGame.gameId, {
                        action: 'CLUE',
                        clue: clueInput,
                      });
                    }}
                    className="flex gap-2"
                  >
                    <input
                      value={clueInput}
                      onChange={(e) => setClueInput(e.target.value)}
                      placeholder="Drop a sneaky clue..."
                      className="h-10 flex-1 rounded-2xl border border-white/10 bg-black/35 px-3.5 text-xs text-white focus:border-emerald-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={actionBusy || !clueInput.trim()}
                      className="cursor-pointer rounded-2xl bg-emerald-500 px-4 text-xs font-bold text-black disabled:opacity-40"
                    >
                      Send
                    </button>
                  </form>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleAction(activeGame.gameId, {
                        action: 'GUESS',
                        guess: guessInput,
                      });
                    }}
                    className="flex gap-2"
                  >
                    <input
                      value={guessInput}
                      onChange={(e) => setGuessInput(e.target.value)}
                      placeholder="Type your guess..."
                      className="h-10 flex-1 rounded-2xl border border-white/10 bg-black/35 px-3.5 text-xs text-white focus:border-violet-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={actionBusy || !guessInput.trim()}
                      className="cursor-pointer rounded-2xl bg-violet-500 px-4 text-xs font-bold text-white disabled:opacity-40"
                    >
                      Guess
                    </button>
                  </form>
                )}

                {activeGame.state.recentGuesses.length > 0 ? (
                  <div className="vc-scrollbar flex max-h-32 flex-col gap-1 overflow-y-auto rounded-2xl bg-black/30 p-3 text-xs">
                    {activeGame.state.recentGuesses.map((g, i) => (
                      <div key={`${g.createdAt}_${i}`} className="flex justify-between">
                        <span className="text-slate-200">
                          <strong>u/{g.username}</strong>: {g.guess}
                        </span>
                        <span>{g.correct ? '✅' : '❌'}</span>
                      </div>
                    ))}
                  </div>
                ) : null}

                <LeaderboardBox entries={activeGame.state.leaderboard} />
              </>
            ) : null}

            {/* Controls */}
            {isGameHost && activeGame.status === 'ACTIVE' ? (
              <div className="flex gap-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => {
                    void handleAction(activeGame.gameId, { action: 'NEXT' });
                  }}
                  className="vc-gradient-btn flex-1 cursor-pointer rounded-full py-2.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  Next Round →
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => {
                    void handleAction(activeGame.gameId, { action: 'END' });
                    setActiveGame(null);
                  }}
                  className="cursor-pointer rounded-full bg-rose-500/20 px-4 py-2.5 text-xs font-bold text-rose-300"
                >
                  End
                </button>
              </div>
            ) : activeGame.status === 'ENDED' ? (
              <button
                type="button"
                onClick={() => {
                  const t = activeGame.type;
                  setActiveGame(null);
                  void handleLaunch(t);
                }}
                className="vc-gradient-btn w-full cursor-pointer rounded-full py-2.5 text-xs font-bold text-white"
              >
                Play Again ✨
              </button>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {/* Scenario submission modal */}
      <Modal
        open={showScenarioModal}
        title="Submit a Flag Scenario"
        subtitle="Community submissions go to mod review before joining the deck"
        onClose={() => setShowScenarioModal(false)}
      >
        <div className="flex flex-col gap-3">
          <textarea
            rows={3}
            maxLength={LIMITS.SCENARIO_MAX_LENGTH}
            value={scenarioText}
            onChange={(e) => setScenarioText(e.target.value)}
            placeholder="e.g. Says 'we need to talk' at 9am and doesn't reply until 6pm..."
            className="w-full resize-none rounded-2xl border border-white/10 bg-black/35 px-3.5 py-2.5 text-xs text-white focus:border-rose-400 focus:outline-none"
          />
          <button
            type="button"
            disabled={scenarioText.trim().length < 10}
            onClick={() => {
              void handleSubmitScenario();
            }}
            className="vc-gradient-btn h-10 cursor-pointer rounded-full text-xs font-bold text-white disabled:opacity-40"
          >
            Submit Scenario
          </button>
        </div>
      </Modal>
    </div>
  );
};
