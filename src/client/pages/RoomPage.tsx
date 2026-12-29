import { navigateTo } from '@devvit/web/client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  CATEGORY_META,
  GIFT_CATALOG,
  LIMITS,
  QUICK_REACTIONS,
  ROOM_RANKS,
  roomChannel,
} from '../../shared/constants/index';
import type { GiftId } from '../../shared/constants/index';
import type {
  AttachmentKind,
  ChatMessage,
  CurrentUserProfile,
  RealtimeEnvelope,
  ReportReason,
  Room,
  RoomMember,
} from '../../shared/types/index';
import {
  chatApi,
  moderationApi,
  rewardApi,
  roomApi,
  userApi,
} from '../services/api';
import { sfx, stopMusic } from '../services/audio';
import { useRealtime } from '../hooks/useRealtime';
import { formatClock } from '../utils/format';
import { AudioControls } from '../components/common/AudioControls';
import { Avatar } from '../components/common/Avatar';
import { ConfettiBurst } from '../components/common/Confetti';
import { JukeboxModal } from '../components/rooms/JukeboxModal';
import {
  IconArrowLeft,
  IconClose,
  IconEdit,
  IconFlag,
  IconHeart,
  IconMore,
  IconPin,
  IconReply,
  IconSend,
  IconTrash,
} from '../components/common/Icons';
import { LiveDot, Modal, RolePill } from '../components/common/UI';

type RoomPageProps = {
  roomId: string;
  currentUser: CurrentUserProfile;
  onBack: () => void;
  onRoomSync?: ((room: Room) => void) | undefined;
  onLeftRoom?: (() => void) | undefined;
  onOpenProfile: (userId: string) => void;
  onStartGameInRoom: (roomId: string) => void;
  notify: (msg: string) => void;
};

const REPORT_REASONS: Array<[ReportReason, string]> = [
  ['SPAM', 'Spam or flooding'],
  ['HARASSMENT', 'Harassment or bullying'],
  ['HATE_SPEECH', 'Hate speech'],
  ['INAPPROPRIATE', 'Inappropriate content'],
  ['OFF_TOPIC', 'Off-topic'],
  ['OTHER', 'Other'],
];

const TIMEOUT_PRESETS: Array<[number, string]> = [
  [1, '1m'],
  [5, '5m'],
  [10, '10m'],
  [30, '30m'],
  [60, '1h'],
];

const makeNonce = () =>
  `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

export const RoomPage = ({
  roomId,
  currentUser,
  onBack,
  onRoomSync,
  onLeftRoom,
  onOpenProfile,
  onStartGameInRoom,
  notify,
}: RoomPageProps) => {
  const [room, setRoom] = useState<Room | null>(null);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pinnedMessage, setPinnedMessage] = useState<ChatMessage | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [slowCooldown, setSlowCooldown] = useState(0);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [activeMsgActions, setActiveMsgActions] = useState<string | null>(null);

  const [selectedMember, setSelectedMember] = useState<RoomMember | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [showVoiceNote, setShowVoiceNote] = useState(false);
  const [showJukebox, setShowJukebox] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [shareTitle, setShareTitle] = useState('');
  const [shareKind, setShareKind] = useState<AttachmentKind>('VIDEO');
  const [shareCaption, setShareCaption] = useState('');
  const [giftNote, setGiftNote] = useState('');
  const [confetti, setConfetti] = useState(false);
  const [handBusy, setHandBusy] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    messageId?: string;
    reportedUserId?: string;
    label: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason>('SPAM');
  const [reportDetails, setReportDetails] = useState('');

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(0);
  const onRoomSyncRef = useRef(onRoomSync);
  useEffect(() => {
    onRoomSyncRef.current = onRoomSync;
  }, [onRoomSync]);

  const isMod =
    currentUser.isSubredditMod ||
    room?.myRole === 'HOST' ||
    room?.myRole === 'CO_HOST' ||
    room?.myRole === 'MODERATOR';

  const isHostOrCoHost =
    currentUser.isSubredditMod ||
    room?.myRole === 'HOST' ||
    room?.myRole === 'CO_HOST';

  const myMember = members.find((m) => m.redditUserId === currentUser.redditUserId);
  const myHandRaised = myMember?.handRaised ?? room?.handRaised ?? false;
  const myCanSpeak =
    isMod || myMember?.canSpeak === true || room?.canSpeak === true;

  const syncMessages = useCallback(async () => {
    try {
      const res = await chatApi.getMessages(
        roomId,
        undefined,
        LIMITS.MESSAGES_PER_PAGE
      );
      setMessages(res.messages);
      setPinnedMessage(res.pinnedMessage);
      setHasMore(res.hasMore);
      setNextCursor(res.nextCursor);
    } catch {
      // ignore transient error
    }
  }, [roomId]);

  const syncRoomAndMembers = useCallback(async () => {
    try {
      const [r, m] = await Promise.all([
        roomApi.get(roomId),
        roomApi.getMembers(roomId),
      ]);
      setRoom(r);
      setMembers(m);
      onRoomSyncRef.current?.(r);
    } catch {
      // ignore transient error
    }
  }, [roomId]);

  const initialLoad = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const joined = await roomApi.join(roomId);
      setRoom(joined);
      onRoomSyncRef.current?.(joined);
      const [msgRes, memberList] = await Promise.all([
        chatApi.getMessages(roomId, undefined, LIMITS.MESSAGES_PER_PAGE),
        roomApi.getMembers(roomId),
      ]);
      setMessages(msgRes.messages);
      setPinnedMessage(msgRes.pinnedMessage);
      setHasMore(msgRes.hasMore);
      setNextCursor(msgRes.nextCursor);
      setMembers(memberList);
      sfx.join();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to enter room.');
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    void initialLoad();
  }, [initialLoad]);

  useEffect(() => {
    if (slowCooldown <= 0) return;
    const t = setInterval(() => setSlowCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [slowCooldown]);

  const handleRealtime = useCallback(
    (event: RealtimeEnvelope) => {
      switch (event.type) {
        case 'CHAT_MESSAGE':
          if (event.payload.redditUserId !== currentUser.redditUserId) {
            sfx.receive();
          }
          void syncMessages();
          break;
        case 'MESSAGE_UPDATED':
        case 'MESSAGE_DELETED':
        case 'REACTION_UPDATED':
        case 'PIN_UPDATED':
          void syncMessages();
          break;
        case 'STAGE_UPDATED':
          if (event.payload.handRaised === true) sfx.vote();
          void syncRoomAndMembers();
          void syncMessages();
          break;
        case 'USER_JOINED':
        case 'USER_LEFT':
        case 'ROOM_UPDATED':
        case 'MEMBER_MUTED':
        case 'MEMBER_ROLE_UPDATED':
        case 'ROOM_ENDED':
          void syncRoomAndMembers();
          if (event.type === 'ROOM_ENDED') {
            void syncMessages();
            notify('This room has ended.');
          }
          break;
        case 'MEMBER_REMOVED':
          void syncRoomAndMembers();
          if (event.entityId === currentUser.redditUserId) {
            notify('You were removed from this room.');
            if (onLeftRoom) onLeftRoom();
            else onBack();
          }
          break;
        default:
          break;
      }
    },
    [syncMessages, syncRoomAndMembers, currentUser.redditUserId, notify, onBack, onLeftRoom]
  );

  const { connected } = useRealtime(
    room ? roomChannel(room.roomId) : null,
    handleRealtime
  );

  useEffect(() => {
    if (!room) return;
    if (connected) {
      void syncMessages();
      void syncRoomAndMembers();
      return;
    }
    const interval = setInterval(() => {
      void syncMessages();
      void syncRoomAndMembers();
    }, 5000);
    return () => clearInterval(interval);
  }, [connected, room, syncMessages, syncRoomAndMembers]);

  useEffect(() => {
    if (messages.length > prevMsgCountRef.current) {
      const container = scrollRef.current;
      const nearBottom =
        !container ||
        container.scrollHeight - container.scrollTop - container.clientHeight < 160 ||
        prevMsgCountRef.current === 0;
      if (nearBottom) {
        bottomRef.current?.scrollIntoView({
          behavior: prevMsgCountRef.current === 0 ? 'auto' : 'smooth',
        });
      }
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length]);

  const loadOlder = async () => {
    if (!hasMore || nextCursor === null) return;
    try {
      const res = await chatApi.getMessages(
        roomId,
        nextCursor,
        LIMITS.MESSAGES_PER_PAGE
      );
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.messageId));
        const older = res.messages.filter((m) => !seen.has(m.messageId));
        return [...older, ...prev];
      });
      setHasMore(res.hasMore);
      setNextCursor(res.nextCursor);
    } catch {
      notify('Could not load older messages');
    }
  };

  const handleToggleHand = async () => {
    if (handBusy || !room) return;
    setHandBusy(true);
    const next = !myHandRaised;
    try {
      await roomApi.setHandRaised(roomId, next);
      sfx.vote();
      await syncRoomAndMembers();
      notify(next ? 'Hand raised ✋ Waiting for mod approval' : 'Hand lowered');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update hand');
    } finally {
      setHandBusy(false);
    }
  };

  const handleToggleChatMode = async () => {
    if (!room || !isMod) return;
    const next = room.chatMode === 'SPEAKERS_ONLY' ? 'ALL' : 'SPEAKERS_ONLY';
    try {
      const updated = await roomApi.update(roomId, { chatMode: next });
      setRoom(updated);
      onRoomSync?.(updated);
      sfx.click();
      notify(
        next === 'SPEAKERS_ONLY'
          ? 'Chat restricted to Host, Mods & Speakers'
          : 'Chat opened to everyone!'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not change chat mode');
    }
  };

  const handleSend = async (e?: FormEvent) => {
    e?.preventDefault();
    const content = draft.trim();
    if (!content || sending || !room) return;

    setSending(true);
    try {
      if (editingMsg) {
        const updated = await chatApi.edit(roomId, editingMsg.messageId, content);
        setMessages((prev) =>
          prev.map((m) => (m.messageId === updated.messageId ? updated : m))
        );
        setEditingMsg(null);
        setDraft('');
      } else {
        const sent = await chatApi.send(roomId, {
          content,
          replyToId: replyTo?.messageId ?? null,
          clientNonce: makeNonce(),
        });
        setMessages((prev) =>
          prev.some((m) => m.messageId === sent.messageId) ? prev : [...prev, sent]
        );
        setDraft('');
        setReplyTo(null);
        sfx.send();
        if (!isMod && room.slowModeSec > 0) setSlowCooldown(room.slowModeSec);
      }
    } catch (err) {
      sfx.wrong();
      notify(err instanceof Error ? err.message : 'Message failed to send');
    } finally {
      setSending(false);
    }
  };

  const handleReact = async (messageId: string, emoji: string) => {
    sfx.react();
    try {
      const { reactions } = await chatApi.react(roomId, messageId, emoji);
      setMessages((prev) =>
        prev.map((m) => (m.messageId === messageId ? { ...m, reactions } : m))
      );
      setActiveMsgActions(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not react');
    }
  };

  const handleDeleteMsg = async (messageId: string) => {
    try {
      await chatApi.remove(roomId, messageId);
      setMessages((prev) =>
        prev.map((m) =>
          m.messageId === messageId
            ? {
                ...m,
                content: 'Message deleted',
                deletedAt: Date.now(),
                reactions: [],
                isPinned: false,
              }
            : m
        )
      );
      if (pinnedMessage?.messageId === messageId) setPinnedMessage(null);
      setActiveMsgActions(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not delete');
    }
  };

  const handlePinMsg = async (messageId: string) => {
    try {
      await chatApi.togglePin(roomId, messageId);
      await syncMessages();
      setActiveMsgActions(null);
      notify('Pin updated');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not pin');
    }
  };

  const handleLeave = async () => {
    stopMusic();
    try {
      await roomApi.leave(roomId);
    } catch {
      // still exit smoothly
    }
    if (onLeftRoom) onLeftRoom();
    else onBack();
  };

  const handleShareSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const url = shareUrl.trim();
    if (!url.startsWith('https://') && !url.startsWith('http://')) {
      notify('Enter a valid https:// Reddit post or video URL.');
      return;
    }
    setSending(true);
    try {
      const sent = await chatApi.send(roomId, {
        content: shareCaption.trim() || `Shared a ${shareKind.toLowerCase()} with the room`,
        attachment: {
          kind: shareKind,
          url,
          title:
            shareTitle.trim() ||
            (shareKind === 'VIDEO' ? 'Shared Video' : shareKind === 'POST' ? 'Shared Reddit Post' : 'Shared Link'),
        },
        clientNonce: makeNonce(),
      });
      setMessages((prev) =>
        prev.some((m) => m.messageId === sent.messageId) ? prev : [...prev, sent]
      );
      setShareUrl('');
      setShareTitle('');
      setShareCaption('');
      setShowShareModal(false);
      sfx.send();
      notify('Shared to the room! 📎');
    } catch (err) {
      sfx.wrong();
      notify(err instanceof Error ? err.message : 'Failed to share');
    } finally {
      setSending(false);
    }
  };

  const handleSendGift = async (giftId: GiftId, toUserId: string, toUsername: string) => {
    try {
      const res = await rewardApi.sendGift({
        giftId,
        toUserId,
        message: giftNote.trim(),
        roomId,
      });
      setGiftNote('');
      setSelectedMember(null);
      setConfetti(true);
      window.setTimeout(() => setConfetti(false), 1800);
      sfx.fanfare();
      void syncMessages();
      notify(`Gift sent to u/${toUsername}! (${res.newBalance} coins left)`);
    } catch (err) {
      sfx.wrong();
      notify(err instanceof Error ? err.message : 'Gift failed');
    }
  };

  const handleSubmitReport = async () => {
    if (!reportTarget) return;
    try {
      await moderationApi.submitReport({
        roomId,
        reportedUserId: reportTarget.reportedUserId ?? null,
        messageId: reportTarget.messageId ?? null,
        reason: reportReason,
        details: reportDetails.trim(),
      });
      notify('Report sent to moderators.');
      setReportTarget(null);
      setReportDetails('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to submit report');
    }
  };

  if (loading) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
        <p className="text-sm font-semibold text-slate-300">Entering the stage...</p>
      </div>
    );
  }

  if (errorMsg || !room) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="text-4xl">🚫</div>
        <h2 className="text-lg font-extrabold text-white">Couldn’t join room</h2>
        <p className="max-w-xs text-xs text-slate-400">
          {errorMsg ?? 'Room not found.'}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="vc-gradient-btn cursor-pointer rounded-full px-6 py-2.5 text-xs font-bold text-white"
        >
          Back to Home
        </button>
      </div>
    );
  }

  const cat = CATEGORY_META[room.category] ?? CATEGORY_META.General;
  const speakersOnly = room.chatMode === 'SPEAKERS_ONLY';
  const canChat =
    room.status !== 'ENDED' &&
    !(room.status === 'PAUSED' && !isMod) &&
    !(room.isMuted && !isMod) &&
    !(room.myRole === 'RESTRICTED' && !isMod) &&
    !(speakersOnly && !myCanSpeak);

  // Partition members cleanly for the top Stage view
  const stageMembers = members.filter(
    (m) =>
      m.role === 'HOST' ||
      m.role === 'CO_HOST' ||
      m.role === 'MODERATOR' ||
      m.canSpeak === true
  );
  const audienceMembers = members
    .filter(
      (m) =>
        m.role !== 'HOST' &&
        m.role !== 'CO_HOST' &&
        m.role !== 'MODERATOR' &&
        m.canSpeak !== true
    )
    .sort((a, b) => Number(b.handRaised === true) - Number(a.handRaised === true));
  const raisedCount = audienceMembers.filter((m) => m.handRaised).length;

  const canModerateSelected =
    selectedMember !== null &&
    isMod &&
    selectedMember.redditUserId !== currentUser.redditUserId &&
    (selectedMember.role !== 'HOST' || currentUser.isSubredditMod);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      <ConfettiBurst active={confetti} />
      {/* Compact Sticky Header */}
      <header className="vc-glass-strong z-20 flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            title="Minimize to browse (stays joined)"
            aria-label="Back (stays in room)"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-slate-200 transition hover:bg-white/20"
          >
            <IconArrowLeft className="h-4.5 w-4.5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-extrabold text-white">
                {room.title}
              </h1>
              {room.status === 'LIVE' ? (
                <LiveDot label={connected ? 'LIVE' : 'SYNC'} />
              ) : (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                  {room.status}
                </span>
              )}
            </div>
            <p className="truncate text-[10px] text-slate-400">
              {cat.emoji} {cat.label} · {members.length} inside
              {room.slowModeSec > 0 ? ` · ${room.slowModeSec}s slow` : ''}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowJukebox(true)}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-fuchsia-400/40 bg-fuchsia-500/20 px-2.5 text-[11px] font-bold text-fuchsia-100 transition hover:bg-fuchsia-500/35"
          >
            <span>🎵</span>
            <span className="hidden sm:inline">Music</span>
          </button>
          <AudioControls compact />
          <button
            type="button"
            onClick={() => setShowInfo(true)}
            aria-label="Room options"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/10 text-slate-200 transition hover:bg-white/20"
          >
            <IconMore className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* === TOP ~45%: LIVE STAGE (Host, Mods, Speakers & Audience) === */}
      <section className="vc-scrollbar relative flex max-h-[46%] min-h-[190px] shrink-0 flex-col overflow-y-auto border-b border-violet-400/20 bg-gradient-to-b from-[#171231]/90 via-[#110e24]/85 to-[#0b0a16]/95 px-3 py-3 sm:px-5">
        {/* Stage Status & Controls Strip */}
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowVoiceNote(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-2.5 py-1 text-[10px] font-bold text-violet-200 transition hover:bg-violet-500/25"
          >
            <span>🎙️</span>
            <span>Text Stage</span>
            <span className="text-violet-300/80">ⓘ</span>
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            {isMod ? (
              <button
                type="button"
                onClick={() => {
                  void handleToggleChatMode();
                }}
                className={`cursor-pointer rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                  speakersOnly
                    ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/40'
                    : 'bg-emerald-500/20 text-emerald-200'
                }`}
              >
                {speakersOnly ? '🔒 Chat: Stage Only' : '💬 Chat: Everyone'}
              </button>
            ) : (
              <span className="rounded-full bg-white/8 px-2.5 py-1 text-[10px] font-semibold text-slate-300">
                {speakersOnly ? '🔒 Stage-only chat' : '💬 Open chat'}
              </span>
            )}

            {!myCanSpeak ? (
              <button
                type="button"
                disabled={handBusy}
                onClick={() => {
                  void handleToggleHand();
                }}
                className={`cursor-pointer rounded-full px-3 py-1 text-[10px] font-bold transition ${
                  myHandRaised
                    ? 'bg-amber-400 text-black shadow-[0_0_16px_rgba(251,191,36,0.5)]'
                    : 'bg-violet-500/30 text-violet-100 hover:bg-violet-500/50'
                }`}
              >
                {myHandRaised ? '✋ Hand Raised' : '✋ Ask to Speak'}
              </button>
            ) : null}
          </div>
        </div>

        {/* STAGE: Host, Co-Hosts, Mods & Invited Speakers */}
        <div className="mb-3">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-violet-300/80">
            Stage · Host, Mods &amp; Speakers ({stageMembers.length})
          </p>
          <div className="flex flex-wrap gap-3">
            {stageMembers.map((m) => {
              const isHost = m.role === 'HOST';
              const isStageMod = m.role === 'CO_HOST' || m.role === 'MODERATOR';
              return (
                <button
                  key={m.redditUserId}
                  type="button"
                  onClick={() => setSelectedMember(m)}
                  className="group flex w-[70px] cursor-pointer flex-col items-center gap-1 text-center transition hover:scale-105"
                >
                  <div className="relative">
                    <Avatar
                      username={m.username}
                      avatarUrl={m.avatarUrl}
                      seed={m.redditUserId}
                      size="lg"
                      ring={isHost || isStageMod || !m.isMuted}
                    />
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#120e26] text-[10px] ${
                        m.isMuted
                          ? 'bg-rose-500 text-white'
                          : isHost
                            ? 'bg-amber-400 text-black'
                            : isStageMod
                              ? 'bg-cyan-400 text-black'
                              : 'bg-emerald-400 text-black'
                      }`}
                    >
                      {m.isMuted ? '🔇' : isHost ? '👑' : '🎙️'}
                    </span>
                  </div>
                  <span className="w-full truncate text-[11px] font-bold text-white">
                    {m.redditUserId === currentUser.redditUserId ? 'You' : m.username}
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-wide text-slate-400">
                    {isHost
                      ? 'Host'
                      : m.role === 'CO_HOST'
                        ? 'Co-host'
                        : m.role === 'MODERATOR'
                          ? 'Mod'
                          : 'Speaker'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* AUDIENCE / PARTICIPANTS */}
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Participants ({audienceMembers.length})
            {raisedCount > 0 ? (
              <span className="ml-2 rounded-full bg-amber-500/25 px-2 py-0.5 text-[9px] text-amber-200">
                ✋ {raisedCount} requesting floor
              </span>
            ) : null}
          </p>
          {audienceMembers.length === 0 ? (
            <p className="text-[11px] italic text-slate-500">
              No listeners in the audience yet — invite friends to join!
            </p>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              {audienceMembers.map((m) => (
                <button
                  key={m.redditUserId}
                  type="button"
                  onClick={() => setSelectedMember(m)}
                  className="flex w-[60px] cursor-pointer flex-col items-center gap-1 text-center transition hover:scale-105"
                >
                  <div className="relative">
                    <Avatar
                      username={m.username}
                      avatarUrl={m.avatarUrl}
                      seed={m.redditUserId}
                      size="md"
                      ring={Boolean(m.handRaised)}
                    />
                    {m.handRaised ? (
                      <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border border-black bg-amber-400 text-[10px] shadow">
                        ✋
                      </span>
                    ) : m.isMuted ? (
                      <span className="absolute -bottom-0.5 -right-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full border border-black bg-rose-500 text-[9px]">
                        🔇
                      </span>
                    ) : null}
                  </div>
                  <span className="w-full truncate text-[10px] font-semibold text-slate-300">
                    {m.redditUserId === currentUser.redditUserId ? 'You' : m.username}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Pinned message banner */}
      {pinnedMessage ? (
        <div className="flex shrink-0 items-center gap-2 border-b border-violet-500/20 bg-violet-500/10 px-4 py-1.5 text-[11px]">
          <IconPin className="h-3.5 w-3.5 shrink-0 text-violet-300" />
          <span className="font-bold text-violet-200">
            u/{pinnedMessage.username}:
          </span>
          <span className="min-w-0 flex-1 truncate text-slate-200">
            {pinnedMessage.content}
          </span>
          {isMod ? (
            <button
              type="button"
              onClick={() => {
                void handlePinMsg(pinnedMessage.messageId);
              }}
              className="shrink-0 cursor-pointer text-[10px] font-bold text-violet-300"
            >
              Unpin
            </button>
          ) : null}
        </div>
      ) : null}

      {/* === BOTTOM ~50%: LIVE CHAT === */}
      <div
        ref={scrollRef}
        className="vc-scrollbar flex-1 overflow-y-auto px-3 py-3 sm:px-5"
      >
        <div className="mx-auto flex max-w-3xl flex-col gap-2.5">
          {hasMore ? (
            <div className="flex justify-center pb-1">
              <button
                type="button"
                onClick={() => {
                  void loadOlder();
                }}
                className="vc-glass cursor-pointer rounded-full px-4 py-1 text-[11px] font-semibold text-violet-200"
              >
                Load earlier messages
              </button>
            </div>
          ) : null}

          {messages.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-2xl">💬</p>
              <p className="mt-1 text-xs font-bold text-white">Start the conversation!</p>
              <p className="text-[11px] text-slate-400">
                Drop a message below — everything updates live.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              if (msg.type === 'SYSTEM') {
                return (
                  <div key={msg.messageId} className="my-0.5 flex justify-center">
                    <span className="rounded-full bg-white/[0.05] px-3 py-0.5 text-[10px] font-medium text-slate-400">
                      {msg.content}
                    </span>
                  </div>
                );
              }

              if (msg.type === 'GIFT') {
                return (
                  <div key={msg.messageId} className="my-1 flex justify-center">
                    <span className="animate-vc-pop rounded-full border border-amber-400/40 bg-gradient-to-r from-amber-500/20 via-pink-500/20 to-violet-500/20 px-4 py-1.5 text-[11px] font-bold text-amber-100 shadow-lg">
                      {msg.content}
                    </span>
                  </div>
                );
              }

              const mine = msg.redditUserId === currentUser.redditUserId;
              const deleted = Boolean(msg.deletedAt);
              const showMenu = activeMsgActions === msg.messageId;

              return (
                <div
                  key={msg.messageId}
                  className={`animate-vc-pop flex gap-2 ${mine ? 'flex-row-reverse' : 'flex-row'}`}
                >
                  {!mine ? (
                    <button
                      type="button"
                      onClick={() => {
                        const m = members.find((x) => x.redditUserId === msg.redditUserId);
                        if (m) setSelectedMember(m);
                        else onOpenProfile(msg.redditUserId);
                      }}
                      className="mt-0.5 shrink-0 cursor-pointer self-start"
                    >
                      <Avatar
                        username={msg.username}
                        avatarUrl={msg.avatarUrl}
                        seed={msg.redditUserId}
                        size="xs"
                      />
                    </button>
                  ) : null}

                  <div className={`flex max-w-[82%] flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <div className="mb-0.5 flex items-center gap-1.5 px-1">
                      <span className="text-[10px] font-bold text-slate-300">
                        {mine ? 'You' : `u/${msg.username}`}
                      </span>
                      <RolePill role={msg.role} />
                      <span className="text-[9px] text-slate-500">
                        {formatClock(msg.createdAt)}
                      </span>
                      {msg.editedAt && !deleted ? (
                        <span className="text-[9px] italic text-slate-500">edited</span>
                      ) : null}
                    </div>

                    <div
                      onClick={() =>
                        !deleted &&
                        setActiveMsgActions(showMenu ? null : msg.messageId)
                      }
                      className={`cursor-pointer rounded-2xl px-3 py-2 text-xs leading-relaxed sm:text-sm ${
                        deleted
                          ? 'border border-white/6 bg-white/[0.03] italic text-slate-500'
                          : mine
                            ? 'rounded-tr-sm bg-gradient-to-br from-violet-600/90 to-fuchsia-600/80 text-white'
                            : 'vc-glass rounded-tl-sm text-slate-100'
                      }`}
                    >
                      {msg.replyTo && !deleted ? (
                        <div className="mb-1 rounded-lg border-l-2 border-cyan-300/70 bg-black/25 px-2 py-0.5 text-[10px]">
                          <p className="font-bold text-cyan-200">
                            u/{msg.replyTo.username}
                          </p>
                          <p className="truncate text-slate-300">{msg.replyTo.content}</p>
                        </div>
                      ) : null}
                      <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                      {msg.attachment && !deleted ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void navigateTo(msg.attachment!.url);
                          }}
                          className="mt-2 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-left transition hover:border-cyan-400/50 hover:bg-black/50"
                        >
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                              {msg.attachment.kind === 'VIDEO'
                                ? '🎬 Video'
                                : msg.attachment.kind === 'POST'
                                  ? '📰 Reddit Post'
                                  : '🔗 Link'}
                            </p>
                            <p className="truncate text-xs font-bold text-white">
                              {msg.attachment.title}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-cyan-500/25 px-2.5 py-1 text-[10px] font-bold text-cyan-100">
                            Open ↗
                          </span>
                        </button>
                      ) : null}
                    </div>

                    {msg.reactions.length > 0 ? (
                      <div className="mt-1 flex flex-wrap gap-1 px-1">
                        {msg.reactions.map((r) => (
                          <button
                            key={r.emoji}
                            type="button"
                            onClick={() => {
                              void handleReact(msg.messageId, r.emoji);
                            }}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              r.reactedByMe
                                ? 'bg-violet-500/35 text-violet-100 ring-1 ring-violet-400/50'
                                : 'bg-white/8 text-slate-300'
                            }`}
                          >
                            <span>{r.emoji}</span>
                            <span>{r.count}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}

                    {showMenu && !deleted ? (
                      <div className="vc-glass-strong animate-vc-pop mt-1 flex flex-wrap items-center gap-1 rounded-2xl p-1 shadow-xl">
                        {QUICK_REACTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => {
                              void handleReact(msg.messageId, emoji);
                            }}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-sm transition hover:scale-125 hover:bg-white/10"
                          >
                            {emoji}
                          </button>
                        ))}
                        <span className="mx-0.5 h-4 w-px bg-white/10" />
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTo(msg);
                            setEditingMsg(null);
                            setActiveMsgActions(null);
                          }}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-slate-300 hover:bg-white/10"
                        >
                          <IconReply className="h-3.5 w-3.5" />
                        </button>
                        {mine ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMsg(msg);
                              setReplyTo(null);
                              setDraft(msg.content);
                              setActiveMsgActions(null);
                            }}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-slate-300 hover:bg-white/10"
                          >
                            <IconEdit className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                        {isMod ? (
                          <button
                            type="button"
                            onClick={() => {
                              void handlePinMsg(msg.messageId);
                            }}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-violet-300 hover:bg-white/10"
                          >
                            <IconPin className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                        {mine || isMod ? (
                          <button
                            type="button"
                            onClick={() => {
                              void handleDeleteMsg(msg.messageId);
                            }}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-rose-400 hover:bg-rose-500/20"
                          >
                            <IconTrash className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                        {!mine ? (
                          <button
                            type="button"
                            onClick={() => {
                              setReportTarget({
                                messageId: msg.messageId,
                                reportedUserId: msg.redditUserId,
                                label: `message by u/${msg.username}`,
                              });
                              setActiveMsgActions(null);
                            }}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-amber-300 hover:bg-amber-500/20"
                          >
                            <IconFlag className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Composer */}
      <footer className="vc-glass-strong shrink-0 border-t border-white/10 px-3 pb-[max(0.65rem,env(safe-area-inset-bottom))] pt-2 sm:px-5">
        <div className="mx-auto max-w-3xl">
          {replyTo || editingMsg ? (
            <div className="mb-1.5 flex items-center justify-between gap-2 rounded-2xl bg-violet-500/15 px-3 py-1 text-[11px]">
              <p className="truncate text-violet-200">
                {editingMsg ? (
                  '✏️ Editing message'
                ) : (
                  <span>
                    Replying to <strong>u/{replyTo?.username}</strong>: {replyTo?.content}
                  </span>
                )}
              </p>
              <button
                type="button"
                onClick={() => {
                  setReplyTo(null);
                  setEditingMsg(null);
                  if (editingMsg) setDraft('');
                }}
                className="cursor-pointer text-slate-300"
              >
                <IconClose className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {!canChat ? (
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-white/[0.05] px-3 py-2.5 text-xs font-semibold text-slate-300">
              <span>
                {room.status === 'ENDED'
                  ? 'This room has ended.'
                  : room.isMuted
                    ? '🔇 You are currently timed out in this room.'
                    : speakersOnly && !myCanSpeak
                      ? '🔒 Stage-only chat — ask a mod for speak permission.'
                      : room.status === 'PAUSED'
                        ? 'Chat is paused by the host.'
                        : 'Your account is read-only.'}
              </span>
              {speakersOnly && !myCanSpeak && room.status !== 'ENDED' && !room.isMuted ? (
                <button
                  type="button"
                  onClick={() => {
                    void handleToggleHand();
                  }}
                  className="cursor-pointer rounded-full bg-amber-400 px-3 py-1 text-[11px] font-bold text-black"
                >
                  {myHandRaised ? 'Hand Raised ✋' : 'Raise Hand ✋'}
                </button>
              ) : null}
            </div>
          ) : (
            <form onSubmit={(e) => void handleSend(e)} className="flex items-end gap-2">
              <button
                type="button"
                onClick={() => setShowShareModal(true)}
                title="Share a post or video"
                aria-label="Share post or video"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-white/10 bg-white/8 text-sm text-cyan-200 transition hover:border-cyan-400/40 hover:bg-cyan-500/15"
              >
                📎
              </button>
              <textarea
                rows={1}
                value={draft}
                maxLength={LIMITS.MESSAGE_MAX_LENGTH}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder={
                  slowCooldown > 0
                    ? `Slow mode: wait ${slowCooldown}s...`
                    : 'Say something to the room...'
                }
                className="max-h-24 min-h-[42px] flex-1 resize-none rounded-2xl border border-white/10 bg-black/40 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim() || slowCooldown > 0}
                aria-label="Send message"
                className="vc-gradient-btn flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-2xl text-white disabled:opacity-40"
              >
                <IconSend className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>
      </footer>

      {/* Participant Action Modal (Speak permission, Role, Timeout, Kick, Ban) */}
      <Modal
        open={selectedMember !== null}
        title={selectedMember ? `u/${selectedMember.username}` : 'Member'}
        subtitle={
          selectedMember
            ? `Role: ${selectedMember.role.replace('_', ' ')}${selectedMember.canSpeak ? ' · On Stage' : ' · Audience'}`
            : undefined
        }
        onClose={() => setSelectedMember(null)}
      >
        {selectedMember ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3 rounded-2xl bg-white/[0.04] p-3.5">
              <Avatar
                username={selectedMember.username}
                avatarUrl={selectedMember.avatarUrl}
                seed={selectedMember.redditUserId}
                size="lg"
                ring={selectedMember.canSpeak === true}
              />
              <div>
                <p className="text-sm font-extrabold text-white">
                  u/{selectedMember.username}
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <RolePill role={selectedMember.role} />
                  {selectedMember.handRaised ? (
                    <span className="rounded-full bg-amber-500/25 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                      ✋ Wants to speak
                    </span>
                  ) : null}
                  {selectedMember.isMuted ? (
                    <span className="rounded-full bg-rose-500/25 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                      🔇 Timed out
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const id = selectedMember.redditUserId;
                  setSelectedMember(null);
                  onOpenProfile(id);
                }}
                className="flex-1 cursor-pointer rounded-2xl bg-white/10 py-2.5 text-xs font-bold text-white hover:bg-white/16"
              >
                View Profile
              </button>
              {selectedMember.redditUserId !== currentUser.redditUserId ? (
                <button
                  type="button"
                  onClick={() => {
                    setReportTarget({
                      reportedUserId: selectedMember.redditUserId,
                      label: `u/${selectedMember.username}`,
                    });
                    setSelectedMember(null);
                  }}
                  className="cursor-pointer rounded-2xl bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-300"
                >
                  Report
                </button>
              ) : null}
            </div>

            {selectedMember.redditUserId !== currentUser.redditUserId ? (
              <div className="rounded-2xl border border-amber-400/25 bg-amber-500/8 p-3.5">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  🎁 Send a Gift Reward
                </p>
                <input
                  value={giftNote}
                  maxLength={100}
                  onChange={(e) => setGiftNote(e.target.value)}
                  placeholder="Optional shoutout message..."
                  className="mb-2 h-9 w-full rounded-xl border border-white/10 bg-black/35 px-3 text-xs text-white"
                />
                <div className="flex flex-wrap gap-1.5">
                  {GIFT_CATALOG.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        void handleSendGift(
                          g.id,
                          selectedMember.redditUserId,
                          selectedMember.username
                        );
                      }}
                      className="flex cursor-pointer items-center gap-1 rounded-full bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-amber-400 hover:text-black"
                    >
                      <span>{g.emoji}</span>
                      <span>{g.cost}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {canModerateSelected ? (
              <div className="flex flex-col gap-3 rounded-2xl border border-cyan-500/25 bg-cyan-500/8 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                  Host / Mod Controls
                </p>

                {/* Speak Permission */}
                {selectedMember.role === 'MEMBER' || selectedMember.role === 'RESTRICTED' ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const nextSpeak = !selectedMember.canSpeak;
                      try {
                        await roomApi.setSpeakerPermission(
                          roomId,
                          selectedMember.redditUserId,
                          nextSpeak
                        );
                        sfx.join();
                        await syncRoomAndMembers();
                        setSelectedMember(null);
                        notify(
                          nextSpeak
                            ? `u/${selectedMember.username} invited to speak! 🎙️`
                            : `u/${selectedMember.username} moved to audience`
                        );
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Failed');
                      }
                    }}
                    className={`cursor-pointer rounded-2xl py-2.5 text-xs font-bold transition ${
                      selectedMember.canSpeak
                        ? 'bg-white/12 text-slate-200 hover:bg-white/20'
                        : 'vc-gradient-btn text-white'
                    }`}
                  >
                    {selectedMember.canSpeak
                      ? 'Move to Audience (Revoke Speak)'
                      : '🎙️ Invite to Stage (Allow to Speak)'}
                  </button>
                ) : null}

                {/* Role promotion (host only) */}
                {(room.hostId === currentUser.redditUserId || currentUser.isSubredditMod) &&
                selectedMember.role !== 'HOST' ? (
                  <div className="flex flex-wrap gap-1.5">
                    {(['CO_HOST', 'MODERATOR', 'MEMBER'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={async () => {
                          try {
                            await roomApi.setMemberRole(
                              roomId,
                              selectedMember.redditUserId,
                              r
                            );
                            await syncRoomAndMembers();
                            setSelectedMember(null);
                            notify(`u/${selectedMember.username} is now ${r.replace('_', ' ')}`);
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Failed');
                          }
                        }}
                        className={`cursor-pointer rounded-full px-3 py-1 text-[10px] font-bold ${
                          selectedMember.role === r
                            ? 'bg-cyan-400 text-black'
                            : 'bg-white/10 text-slate-200 hover:bg-white/20'
                        }`}
                      >
                        {r === 'CO_HOST' ? 'Co-host' : r === 'MODERATOR' ? 'Mod' : 'Member'}
                      </button>
                    ))}
                  </div>
                ) : null}

                {/* Rank Promotion (Host only) */}
                {room.hostId === currentUser.redditUserId || currentUser.isSubredditMod ? (
                  <div>
                    <p className="mb-1.5 text-[10px] font-bold uppercase text-fuchsia-300">
                      Promote Room Rank
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {ROOM_RANKS.map((rk) => (
                        <button
                          key={rk.id}
                          type="button"
                          onClick={async () => {
                            try {
                              await roomApi.setMemberRank(
                                roomId,
                                selectedMember.redditUserId,
                                rk.id
                              );
                              await syncRoomAndMembers();
                              setSelectedMember(null);
                              sfx.fanfare();
                              notify(`u/${selectedMember.username} promoted to ${rk.label}!`);
                            } catch (err) {
                              notify(err instanceof Error ? err.message : 'Failed');
                            }
                          }}
                          className={`cursor-pointer rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                            selectedMember.rank === rk.id
                              ? 'bg-fuchsia-500 text-white'
                              : 'bg-white/10 text-slate-200 hover:bg-white/20'
                          }`}
                        >
                          {rk.emoji} {rk.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* Timeout / Mute Presets */}
                <div>
                  <p className="mb-1.5 text-[10px] font-bold uppercase text-amber-300">
                    {selectedMember.isMuted ? 'Currently Timed Out' : 'Timeout (Mute)'}
                  </p>
                  {selectedMember.isMuted ? (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await moderationApi.unmute(roomId, selectedMember.redditUserId);
                          await syncRoomAndMembers();
                          setSelectedMember(null);
                          notify(`Unmuted u/${selectedMember.username}`);
                        } catch (err) {
                          notify(err instanceof Error ? err.message : 'Failed');
                        }
                      }}
                      className="w-full cursor-pointer rounded-xl bg-emerald-500/25 py-2 text-xs font-bold text-emerald-200"
                    >
                      Lift Timeout (Unmute)
                    </button>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {TIMEOUT_PRESETS.map(([mins, label]) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={async () => {
                            try {
                              await moderationApi.mute(
                                roomId,
                                selectedMember.redditUserId,
                                mins,
                                `Timed out for ${label}`
                              );
                              await syncRoomAndMembers();
                              setSelectedMember(null);
                              notify(`Timed out u/${selectedMember.username} for ${label}`);
                            } catch (err) {
                              notify(err instanceof Error ? err.message : 'Failed');
                            }
                          }}
                          className="cursor-pointer rounded-full bg-amber-500/20 px-3 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/35"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Kick & Ban */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await moderationApi.removeMember(
                          roomId,
                          selectedMember.redditUserId,
                          'Removed by host/mod'
                        );
                        await syncRoomAndMembers();
                        setSelectedMember(null);
                        notify(`Kicked u/${selectedMember.username}`);
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Failed');
                      }
                    }}
                    className="cursor-pointer rounded-xl bg-white/10 py-2 text-xs font-bold text-slate-100 hover:bg-white/20"
                  >
                    Kick
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await moderationApi.banMember(
                          roomId,
                          selectedMember.redditUserId,
                          'Banned/blocked by host/mod'
                        );
                        await syncRoomAndMembers();
                        setSelectedMember(null);
                        notify(`Banned u/${selectedMember.username} from room`);
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Failed');
                      }
                    }}
                    className="cursor-pointer rounded-xl bg-rose-500/30 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/45"
                  >
                    Ban / Block
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {/* Honest Voice/Mic Limitation Info Modal */}
      <Modal
        open={showVoiceNote}
        title="About Mic & Live Voice"
        onClose={() => setShowVoiceNote(false)}
      >
        <div className="flex flex-col gap-3 text-xs leading-relaxed text-slate-300">
          <p>
            Reddit Devvit Web iframes currently <strong className="text-white">block browser microphone access</strong> (`getUserMedia`) and do not provide WebRTC voice servers — so two-way live voice streaming is not possible inside Reddit posts yet.
          </p>
          <p>
            Instead, this room gives you a <strong className="text-violet-200">real server-backed Text Stage</strong>:
          </p>
          <ul className="list-disc space-y-1 pl-5 text-slate-300">
            <li>Host, Mods &amp; approved Speakers sit on the top Stage.</li>
            <li>Listeners tap <strong>✋ Ask to Speak</strong> to request permission.</li>
            <li>Mods can <strong>Invite to Stage</strong>, toggle <strong>Chat: Stage Only vs Everyone</strong>, <strong>Timeout (1m–1h)</strong>, <strong>Kick</strong>, or <strong>Ban/Block</strong>.</li>
            <li>Use the <strong>Music / SFX</strong> buttons in the top bar for live lo-fi vibes!</li>
          </ul>
        </div>
      </Modal>

      {/* Room Info & Actions Modal */}
      <Modal
        open={showInfo}
        title="Room Info & Actions"
        onClose={() => setShowInfo(false)}
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl bg-white/[0.04] p-4">
            <h3 className="text-base font-extrabold text-white">{room.title}</h3>
            <p className="mt-1 text-xs text-slate-300">
              {room.description || 'No description provided.'}
            </p>
            {room.rules ? (
              <div className="mt-3 rounded-xl bg-black/30 p-3 text-xs text-slate-300">
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-violet-300">
                  Room Rules
                </p>
                {room.rules}
              </div>
            ) : null}
          </div>

          {room.inviteCode ? (
            <div className="flex items-center justify-between rounded-2xl border border-fuchsia-500/30 bg-fuchsia-500/10 p-3.5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-300">
                  Private Invite Code
                </p>
                <p className="mt-0.5 font-mono text-lg font-black tracking-widest text-white">
                  {room.inviteCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard
                    ?.writeText(room.inviteCode ?? '')
                    .then(() => notify('Invite code copied!'))
                    .catch(() => notify(`Code: ${room.inviteCode}`));
                }}
                className="cursor-pointer rounded-full bg-fuchsia-500 px-4 py-1.5 text-xs font-bold text-white"
              >
                Copy
              </button>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  if (room.isFavorited) await userApi.removeFavorite(roomId);
                  else await userApi.addFavorite(roomId);
                  setRoom((prev) =>
                    prev ? { ...prev, isFavorited: !prev.isFavorited } : prev
                  );
                  notify(room.isFavorited ? 'Removed from favorites' : 'Saved to favorites 💜');
                } catch (err) {
                  notify(err instanceof Error ? err.message : 'Failed');
                }
              }}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-white/8 py-2.5 text-xs font-bold text-white hover:bg-white/14"
            >
              <IconHeart className="h-4 w-4 text-pink-400" filled={Boolean(room.isFavorited)} />
              {room.isFavorited ? 'Favorited' : 'Favorite'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowInfo(false);
                onStartGameInRoom(roomId);
              }}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-violet-500/25 py-2.5 text-xs font-bold text-violet-100"
            >
              🎮 Room Games
            </button>
          </div>

          {isHostOrCoHost && room.status !== 'ENDED' ? (
            <div className="rounded-2xl border border-cyan-500/25 bg-cyan-500/8 p-3.5">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                Host Controls
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void handleToggleChatMode();
                  }}
                  className="cursor-pointer rounded-full bg-violet-500/25 px-3 py-1.5 text-xs font-bold text-violet-200"
                >
                  {speakersOnly ? 'Open Chat to All' : 'Stage-Only Chat'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const next = room.status === 'PAUSED' ? 'LIVE' : 'PAUSED';
                    try {
                      const u = await roomApi.update(roomId, { status: next });
                      setRoom(u);
                      onRoomSync?.(u);
                      notify(next === 'PAUSED' ? 'Chat paused' : 'Chat resumed');
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Failed');
                    }
                  }}
                  className="cursor-pointer rounded-full bg-amber-500/25 px-3 py-1.5 text-xs font-bold text-amber-200"
                >
                  {room.status === 'PAUSED' ? 'Resume Chat' : 'Pause Chat'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const next = room.status === 'LOCKED' ? 'LIVE' : 'LOCKED';
                    try {
                      const u = await roomApi.update(roomId, { status: next });
                      setRoom(u);
                      onRoomSync?.(u);
                      notify(next === 'LOCKED' ? 'Room locked' : 'Room unlocked');
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Failed');
                    }
                  }}
                  className="cursor-pointer rounded-full bg-white/12 px-3 py-1.5 text-xs font-bold text-white"
                >
                  {room.status === 'LOCKED' ? 'Unlock' : 'Lock'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const next = room.slowModeSec === 0 ? 5 : room.slowModeSec === 5 ? 15 : 0;
                    try {
                      const u = await roomApi.update(roomId, { slowModeSec: next });
                      setRoom(u);
                      onRoomSync?.(u);
                      notify(next === 0 ? 'Slow mode off' : `Slow mode: ${next}s`);
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Failed');
                    }
                  }}
                  className="cursor-pointer rounded-full bg-cyan-500/25 px-3 py-1.5 text-xs font-bold text-cyan-200"
                >
                  Slow: {room.slowModeSec === 0 ? 'Off' : `${room.slowModeSec}s`}
                </button>
                {room.hostId === currentUser.redditUserId || currentUser.isSubredditMod ? (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const ended = await roomApi.end(roomId);
                        setRoom(ended);
                        onRoomSync?.(ended);
                        setShowInfo(false);
                        notify('Room ended');
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Failed');
                      }
                    }}
                    className="cursor-pointer rounded-full bg-rose-500/30 px-3 py-1.5 text-xs font-bold text-rose-200"
                  >
                    End Room
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setShowInfo(false);
                setReportTarget({ label: `room "${room.title}"` });
              }}
              className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl bg-amber-500/15 py-2.5 text-xs font-bold text-amber-300"
            >
              <IconFlag className="h-3.5 w-3.5" /> Report Room
            </button>
            <button
              type="button"
              onClick={() => {
                void handleLeave();
              }}
              className="flex flex-1 cursor-pointer items-center justify-center rounded-2xl bg-rose-500/15 py-2.5 text-xs font-bold text-rose-300"
            >
              Leave Room
            </button>
          </div>
        </div>
      </Modal>

      <JukeboxModal open={showJukebox} onClose={() => setShowJukebox(false)} />

      {/* Share Post / Video / Link Modal */}
      <Modal
        open={showShareModal}
        title="Share Post or Video"
        subtitle="Shares a safe clickable card inside the live chat"
        onClose={() => setShowShareModal(false)}
      >
        <form onSubmit={(e) => void handleShareSubmit(e)} className="flex flex-col gap-3">
          <div className="flex gap-2">
            {(['VIDEO', 'POST', 'LINK'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setShareKind(k)}
                className={`flex-1 cursor-pointer rounded-full py-1.5 text-xs font-bold ${
                  shareKind === k
                    ? 'bg-cyan-500 text-black'
                    : 'bg-white/8 text-slate-300'
                }`}
              >
                {k === 'VIDEO' ? '🎬 Video' : k === 'POST' ? '📰 Post' : '🔗 Link'}
              </button>
            ))}
          </div>
          <input
            required
            value={shareUrl}
            onChange={(e) => setShareUrl(e.target.value)}
            placeholder="https://reddit.com/r/... or video URL"
            className="h-10 w-full rounded-2xl border border-white/10 bg-black/35 px-3.5 text-xs text-white"
          />
          <input
            value={shareTitle}
            maxLength={120}
            onChange={(e) => setShareTitle(e.target.value)}
            placeholder="Title (e.g. Watch this crazy clip)"
            className="h-10 w-full rounded-2xl border border-white/10 bg-black/35 px-3.5 text-xs text-white"
          />
          <input
            value={shareCaption}
            maxLength={200}
            onChange={(e) => setShareCaption(e.target.value)}
            placeholder="Optional comment..."
            className="h-10 w-full rounded-2xl border border-white/10 bg-black/35 px-3.5 text-xs text-white"
          />
          <button
            type="submit"
            disabled={sending || !shareUrl.trim()}
            className="vc-gradient-btn h-10 cursor-pointer rounded-full text-xs font-bold text-white disabled:opacity-40"
          >
            Share to Room
          </button>
        </form>
      </Modal>

      {/* Report Modal */}
      <Modal
        open={reportTarget !== null}
        title="Report Content"
        onClose={() => setReportTarget(null)}
      >
        <div className="flex flex-col gap-4">
          <p className="text-xs text-slate-300">
            Reporting <strong className="text-white">{reportTarget?.label}</strong>.
          </p>
          <div className="flex flex-wrap gap-2">
            {REPORT_REASONS.map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setReportReason(val)}
                className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold ${
                  reportReason === val
                    ? 'bg-amber-500 text-black'
                    : 'bg-white/8 text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <textarea
            value={reportDetails}
            maxLength={LIMITS.REPORT_DETAILS_MAX}
            rows={3}
            onChange={(e) => setReportDetails(e.target.value)}
            placeholder="Optional context for moderators..."
            className="w-full resize-none rounded-2xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-xs text-white"
          />
          <button
            type="button"
            onClick={() => {
              void handleSubmitReport();
            }}
            className="cursor-pointer rounded-full bg-amber-500 py-2.5 text-xs font-bold text-black"
          >
            Submit Report
          </button>
        </div>
      </Modal>
    </div>
  );
};
