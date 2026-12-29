import './index.css';

import { showToast } from '@devvit/web/client';
import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { communityChannel } from '../shared/constants/index';
import type {
  CurrentUserProfile,
  HomeFeedData,
  NotificationItem,
  RealtimeEnvelope,
  Room,
} from '../shared/types/index';
import { eventApi, roomApi, userApi } from './services/api';
import { stopMusic } from './services/audio';
import { useRealtime } from './hooks/useRealtime';
import { AppShell } from './components/navigation/AppShell';
import type { NavTab } from './components/navigation/AppShell';
import { Modal } from './components/common/UI';
import { formatRelativeTime } from './utils/format';
import { HomePage } from './pages/HomePage';
import { DiscoverPage } from './pages/DiscoverPage';
import { CreateRoomPage } from './pages/CreateRoomPage';
import { RoomPage } from './pages/RoomPage';
import { EventsPage } from './pages/EventsPage';
import { GamesPage } from './pages/GamesPage';
import { ClansPage } from './pages/ClansPage';
import { ProfilePage } from './pages/ProfilePage';
import { ModerationPage } from './pages/ModerationPage';

export const App = () => {
  const [user, setUser] = useState<CurrentUserProfile | null>(null);
  const [feed, setFeed] = useState<HomeFeedData | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [loadingFeed, setLoadingFeed] = useState(true);

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [joinedRoom, setJoinedRoom] = useState<Room | null>(null);
  const [viewingUserId, setViewingUserId] = useState<string | null>(null);
  const [gameRoomContext, setGameRoomContext] = useState<string | null>(null);

  const [showNotifs, setShowNotifs] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const notify = useCallback((msg: string) => {
    try {
      showToast(msg);
    } catch {
      console.log('[VIBE CLUB]', msg);
    }
  }, []);

  const refreshFeed = useCallback(async () => {
    setLoadingFeed(true);
    try {
      const data = await userApi.getHomeFeed();
      setFeed(data);
    } catch {
      // keep existing feed if transient error
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  const boot = useCallback(async () => {
    setBootError(null);
    try {
      const me = await userApi.getMe();
      setUser(me);
      const data = await userApi.getHomeFeed();
      setFeed(data);
    } catch (err) {
      setBootError(
        err instanceof Error ? err.message : 'Unable to connect to VIBE CLUB.'
      );
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    void boot();
  }, [boot]);

  const handleCommunityEvent = useCallback(
    (event: RealtimeEnvelope) => {
      if (
        event.type === 'ROOM_CREATED' ||
        event.type === 'ROOM_UPDATED' ||
        event.type === 'ROOM_ENDED' ||
        event.type === 'EVENT_UPDATED'
      ) {
        void refreshFeed();
      }
    },
    [refreshFeed]
  );

  useRealtime(
    user ? communityChannel(user.communityId) : null,
    handleCommunityEvent
  );

  const handleToggleFavorite = useCallback(
    (room: Room) => {
      const next = !room.isFavorited;
      const op = next
        ? userApi.addFavorite(room.roomId)
        : userApi.removeFavorite(room.roomId);
      op.then(() => {
        notify(next ? 'Saved to favorites 💜' : 'Removed from favorites');
        setFeed((prev) => {
          if (!prev) return prev;
          const patch = (list: Room[]) =>
            list.map((r) =>
              r.roomId === room.roomId ? { ...r, isFavorited: next } : r
            );
          return {
            ...prev,
            liveRooms: patch(prev.liveRooms),
            trendingRooms: patch(prev.trendingRooms),
            recommendedRooms: patch(prev.recommendedRooms),
          };
        });
      }).catch((err: unknown) => {
        notify(err instanceof Error ? err.message : 'Could not update favorite');
      });
    },
    [notify]
  );

  const handleRsvpFromHome = useCallback(
    (eventId: string, joining: boolean) => {
      const op = joining ? eventApi.rsvp(eventId) : eventApi.cancelRsvp(eventId);
      op.then((updated) => {
        notify(joining ? 'RSVP confirmed! 🎉' : 'RSVP cancelled');
        setFeed((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            upcomingEvents: prev.upcomingEvents.map((e) =>
              e.eventId === updated.eventId ? updated : e
            ),
          };
        });
      }).catch((err: unknown) => {
        notify(err instanceof Error ? err.message : 'Could not update RSVP');
      });
    },
    [notify]
  );

  const handleRoomSync = useCallback((r: Room) => {
    if (r.status === 'ENDED') setJoinedRoom(null);
    else setJoinedRoom(r);
  }, []);

  const handleRoomBack = useCallback(() => {
    setActiveRoomId(null);
    void refreshFeed();
  }, [refreshFeed]);

  const handleLeftRoom = useCallback(() => {
    setJoinedRoom(null);
    setActiveRoomId(null);
    void refreshFeed();
  }, [refreshFeed]);

  const openNotifications = () => {
    setShowNotifs(true);
    userApi
      .getNotifications()
      .then((list) => {
        setNotifications(list);
        return userApi.markNotificationsRead();
      })
      .then(() => {
        setUser((prev) =>
          prev ? { ...prev, unreadNotifications: 0 } : prev
        );
      })
      .catch(() => {});
  };

  if (bootError) {
    return (
      <div className="vc-aurora flex h-full flex-col items-center justify-center gap-4 p-6 text-center text-white">
        <div className="text-4xl">⚡</div>
        <h1 className="text-xl font-black">Connection hiccup</h1>
        <p className="max-w-xs text-xs text-slate-300">{bootError}</p>
        <button
          type="button"
          onClick={() => {
            void boot();
          }}
          className="vc-gradient-btn cursor-pointer rounded-full px-6 py-2.5 text-xs font-bold text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="vc-aurora flex h-full flex-col items-center justify-center gap-3 text-white">
        <div className="h-11 w-11 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
        <p className="vc-gradient-text text-sm font-black tracking-wide">
          VIBE CLUB
        </p>
        <p className="text-xs text-slate-400">Syncing your Reddit profile...</p>
      </div>
    );
  }

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setActiveRoomId(null);
        setViewingUserId(null);
        if (tab !== 'games') setGameRoomContext(null);
        setActiveTab(tab);
        if (tab === 'home') void refreshFeed();
      }}
      subredditName={user.subredditName}
      unreadNotifications={user.unreadNotifications}
      isMod={user.isSubredditMod}
      onOpenNotifications={openNotifications}
      joinedRoom={activeRoomId ? null : joinedRoom}
      onReopenRoom={(rId) => setActiveRoomId(rId)}
      onLeaveJoinedRoom={(rId) => {
        stopMusic();
        setJoinedRoom(null);
        void roomApi.leave(rId).catch(() => {});
        notify('Left room');
        void refreshFeed();
      }}
      hideChrome={activeRoomId !== null}
    >
      {activeRoomId ? (
        <RoomPage
          roomId={activeRoomId}
          currentUser={user}
          onBack={handleRoomBack}
          onRoomSync={handleRoomSync}
          onLeftRoom={handleLeftRoom}
          onOpenProfile={(userId) => {
            setActiveRoomId(null);
            setViewingUserId(userId);
            setActiveTab('profile');
          }}
          onStartGameInRoom={(rId) => {
            setActiveRoomId(null);
            setGameRoomContext(rId);
            setActiveTab('games');
          }}
          notify={notify}
        />
      ) : activeTab === 'home' ? (
        <HomePage
          user={user}
          feed={feed}
          loading={loadingFeed}
          onOpenRoom={(id) => setActiveRoomId(id)}
          onToggleFavorite={handleToggleFavorite}
          onCreateRoom={() => setActiveTab('create')}
          onExplore={() => setActiveTab('discover')}
          onOpenEvents={() => setActiveTab('events')}
          onOpenGames={() => setActiveTab('games')}
          onRsvpEvent={handleRsvpFromHome}
          onOpenProfile={(userId) => {
            setViewingUserId(userId);
            setActiveTab('profile');
          }}
        />
      ) : activeTab === 'discover' ? (
        <DiscoverPage
          onOpenRoom={(id) => setActiveRoomId(id)}
          onToggleFavorite={handleToggleFavorite}
          onOpenProfile={(userId) => {
            setViewingUserId(userId);
            setActiveTab('profile');
          }}
          onCreateRoom={() => setActiveTab('create')}
          onJoinedPrivate={(room) => setActiveRoomId(room.roomId)}
          notify={notify}
        />
      ) : activeTab === 'create' ? (
        <CreateRoomPage
          onCreated={(room) => {
            setActiveRoomId(room.roomId);
            void refreshFeed();
          }}
          notify={notify}
        />
      ) : activeTab === 'events' ? (
        <EventsPage
          currentUser={user}
          onOpenRoom={(id) => setActiveRoomId(id)}
          notify={notify}
        />
      ) : activeTab === 'games' ? (
        <GamesPage
          currentUser={user}
          roomIdContext={gameRoomContext}
          onClearRoomContext={() => setGameRoomContext(null)}
          notify={notify}
        />
      ) : activeTab === 'clans' ? (
        <ClansPage
          currentUser={user}
          onOpenProfile={(userId) => {
            setViewingUserId(userId);
            setActiveTab('profile');
          }}
          notify={notify}
        />
      ) : activeTab === 'profile' ? (
        <ProfilePage
          currentUser={user}
          targetUserId={viewingUserId}
          onBack={viewingUserId ? () => setViewingUserId(null) : undefined}
          onOpenRoom={(id) => setActiveRoomId(id)}
          onOpenProfile={(userId) => setViewingUserId(userId)}
          onToggleFavorite={handleToggleFavorite}
          notify={notify}
        />
      ) : (
        <ModerationPage notify={notify} />
      )}

      <Modal
        open={showNotifs}
        title="Notifications"
        onClose={() => setShowNotifs(false)}
      >
        {notifications.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-3xl">🔔</p>
            <p className="mt-2 text-xs text-slate-400">
              You’re all caught up! Pings from followed hosts, badges &amp; events show up here.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {notifications.map((n) => (
              <div
                key={n.notificationId}
                className={`rounded-2xl p-3.5 ${
                  n.read ? 'bg-white/[0.03]' : 'border border-violet-400/30 bg-violet-500/12'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-white">{n.title}</p>
                  <span className="text-[10px] text-slate-500">
                    {formatRelativeTime(n.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-300">{n.body}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </AppShell>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
