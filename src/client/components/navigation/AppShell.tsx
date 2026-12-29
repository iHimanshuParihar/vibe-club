import type { ReactNode } from 'react';
import type { Room } from '../../../shared/types/index';
import { AudioControls } from '../common/AudioControls';
import {
  IconBell,
  IconCalendar,
  IconClose,
  IconCompass,
  IconGamepad,
  IconHome,
  IconPlusCircle,
  IconShield,
  IconSparkles,
  IconUser,
  IconUsers,
} from '../common/Icons';
import { LiveDot } from '../common/UI';

export type NavTab =
  | 'home'
  | 'discover'
  | 'create'
  | 'events'
  | 'games'
  | 'clans'
  | 'profile'
  | 'mod';

type AppShellProps = {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  subredditName: string;
  unreadNotifications: number;
  isMod: boolean;
  onOpenNotifications: () => void;
  joinedRoom?: Room | null | undefined;
  onReopenRoom?: ((roomId: string) => void) | undefined;
  onLeaveJoinedRoom?: ((roomId: string) => void) | undefined;
  hideChrome?: boolean;
  children: ReactNode;
};

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: (className: string) => ReactNode;
  accent?: boolean;
}> = [
  { id: 'home', label: 'Home', icon: (c) => <IconHome className={c} /> },
  { id: 'discover', label: 'Discover', icon: (c) => <IconCompass className={c} /> },
  {
    id: 'create',
    label: 'Create',
    icon: (c) => <IconPlusCircle className={c} />,
    accent: true,
  },
  { id: 'events', label: 'Events', icon: (c) => <IconCalendar className={c} /> },
  { id: 'games', label: 'Games', icon: (c) => <IconGamepad className={c} /> },
  { id: 'clans', label: 'Clans', icon: (c) => <IconShield className={c} /> },
  { id: 'profile', label: 'Profile', icon: (c) => <IconUser className={c} /> },
];

export const AppShell = ({
  activeTab,
  onSelectTab,
  subredditName,
  unreadNotifications,
  isMod,
  onOpenNotifications,
  joinedRoom,
  onReopenRoom,
  onLeaveJoinedRoom,
  hideChrome = false,
  children,
}: AppShellProps) => {
  if (hideChrome) {
    return (
      <div className="vc-aurora flex h-full w-full flex-col overflow-hidden text-white">
        {children}
      </div>
    );
  }

  return (
    <div className="vc-aurora flex h-full w-full overflow-hidden text-white">
      {/* Desktop Sidebar */}
      <aside className="vc-glass-strong hidden w-56 shrink-0 flex-col border-r border-white/8 p-4 md:flex lg:w-64">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="mb-6 flex cursor-pointer items-center gap-2.5 px-2 text-left"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-cyan-400 p-[1.5px] shadow-lg shadow-violet-500/30">
            <div className="flex h-full w-full items-center justify-center rounded-[10px] bg-[#0b0a14]">
              <IconSparkles className="h-4.5 w-4.5 text-fuchsia-300" />
            </div>
          </div>
          <div>
            <p className="vc-gradient-text text-base font-black leading-none tracking-tight">
              VIBE CLUB
            </p>
            <p className="mt-0.5 text-[10px] font-medium text-slate-400">
              r/{subredditName}
            </p>
          </div>
        </button>

        <nav className="flex flex-1 flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex cursor-pointer items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  item.accent && !active
                    ? 'bg-gradient-to-r from-violet-500/20 to-pink-500/20 text-violet-200 hover:from-violet-500/30 hover:to-pink-500/30'
                    : active
                      ? 'bg-violet-500/25 text-white ring-1 ring-violet-400/40'
                      : 'text-slate-400 hover:bg-white/6 hover:text-white'
                }`}
              >
                {item.icon(`h-5 w-5 ${active ? 'text-fuchsia-300' : ''}`)}
                <span>{item.label}</span>
              </button>
            );
          })}

          {isMod ? (
            <button
              type="button"
              onClick={() => onSelectTab('mod')}
              className={`mt-2 flex cursor-pointer items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === 'mod'
                  ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/40'
                  : 'text-cyan-400/80 hover:bg-cyan-500/10 hover:text-cyan-200'
              }`}
            >
              <IconShield className="h-5 w-5" />
              <span>Moderation</span>
            </button>
          ) : null}
        </nav>

        <div className="mt-4 flex flex-col gap-2">
          <div className="flex justify-center">
            <AudioControls />
          </div>
          <button
            type="button"
            onClick={onOpenNotifications}
            className="vc-glass flex cursor-pointer items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-violet-400/40"
          >
            <span className="flex items-center gap-2.5">
              <IconBell className="h-4.5 w-4.5 text-violet-300" />
              Activity
            </span>
            {unreadNotifications > 0 ? (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-pink-500 px-1.5 text-[10px] font-bold text-white">
                {unreadNotifications > 9 ? '9+' : unreadNotifications}
              </span>
            ) : null}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile Top Bar */}
        <header className="vc-glass-strong flex items-center justify-between border-b border-white/8 px-4 py-3 md:hidden">
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="flex cursor-pointer items-center gap-2"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-cyan-400 p-[1.5px]">
              <div className="flex h-full w-full items-center justify-center rounded-[10px] bg-[#0b0a14]">
                <IconSparkles className="h-4 w-4 text-fuchsia-300" />
              </div>
            </div>
            <div className="text-left">
              <p className="vc-gradient-text text-sm font-black leading-none">
                VIBE CLUB
              </p>
              <p className="text-[10px] text-slate-400">r/{subredditName}</p>
            </div>
          </button>

          <div className="flex items-center gap-1.5">
            <AudioControls compact />
            {isMod ? (
              <button
                type="button"
                onClick={() => onSelectTab('mod')}
                aria-label="Moderation"
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition ${
                  activeTab === 'mod'
                    ? 'bg-cyan-500/25 text-cyan-200'
                    : 'bg-white/6 text-cyan-300 hover:bg-white/12'
                }`}
              >
                <IconShield className="h-4.5 w-4.5" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="Notifications"
              className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/6 text-slate-200 transition hover:bg-white/12"
            >
              <IconBell className="h-4.5 w-4.5" />
              {unreadNotifications > 0 ? (
                <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-[#0b0a14] bg-pink-500" />
              ) : null}
            </button>
          </div>
        </header>

        <main
          className={`vc-scrollbar flex-1 overflow-y-auto px-4 pt-4 md:px-6 md:pt-6 ${
            joinedRoom ? 'pb-40 md:pb-24' : 'pb-24 md:pb-8'
          }`}
        >
          <div className="mx-auto w-full max-w-5xl">{children}</div>
        </main>

        {/* Persistent Currently-Joined Room Mini-Bar */}
        {joinedRoom && onReopenRoom ? (
          <div className="fixed inset-x-3 bottom-[74px] z-30 md:bottom-4 md:left-[236px] md:right-6 lg:left-[272px]">
            <div className="animate-vc-pop mx-auto flex max-w-xl items-center justify-between gap-2.5 rounded-2xl border border-violet-400/45 bg-[#15122b]/95 px-3.5 py-2.5 shadow-[0_12px_40px_-8px_rgba(139,92,246,0.65)] backdrop-blur-xl">
              <button
                type="button"
                onClick={() => onReopenRoom(joinedRoom.roomId)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-sm shadow-md">
                  <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
                    <span className="animate-vc-eq h-3 w-[2.5px] rounded-full bg-white" />
                    <span
                      className="animate-vc-eq h-3 w-[2.5px] rounded-full bg-white"
                      style={{ animationDelay: '0.2s' }}
                    />
                    <span
                      className="animate-vc-eq h-3 w-[2.5px] rounded-full bg-white"
                      style={{ animationDelay: '0.4s' }}
                    />
                  </span>
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <LiveDot label="IN ROOM" />
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400">
                      <IconUsers className="h-3 w-3 text-violet-300" />
                      {joinedRoom.participantCount}
                    </span>
                  </div>
                  <p className="truncate text-xs font-extrabold text-white">
                    {joinedRoom.title}
                  </p>
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onReopenRoom(joinedRoom.roomId)}
                  className="cursor-pointer rounded-full bg-violet-500 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-fuchsia-500"
                >
                  Open
                </button>
                {onLeaveJoinedRoom ? (
                  <button
                    type="button"
                    onClick={() => onLeaveJoinedRoom(joinedRoom.roomId)}
                    title="Leave room"
                    aria-label="Leave room"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-white/10 text-slate-300 transition hover:bg-rose-500/30 hover:text-rose-200"
                  >
                    <IconClose className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {/* Mobile Bottom Navigation */}
        <nav className="vc-glass-strong fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-white/10 px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 md:hidden">
          {NAV_ITEMS.filter((i) => i.id !== 'events').map((item) => {
            const active = activeTab === item.id;
            if (item.accent) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-label={item.label}
                  className="vc-gradient-btn -mt-5 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full text-white ring-4 ring-[#08080e]"
                >
                  {item.icon('h-6 w-6')}
                </button>
              );
            }
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex min-w-[48px] cursor-pointer flex-col items-center gap-0.5 rounded-xl px-1.5 py-1 transition ${
                  active ? 'text-violet-300' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {item.icon('h-5 w-5')}
                <span className="text-[10px] font-semibold">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};
