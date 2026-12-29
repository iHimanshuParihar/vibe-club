import './index.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

export const Splash = () => {
  const communityLabel = context.subredditName
    ? `r/${context.subredditName}`
    : 'your community';

  return (
    <div className="vc-aurora relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden px-5 py-6 text-white">
      {/* Ambient floating orbs */}
      <div className="pointer-events-none absolute -left-16 top-6 h-48 w-48 rounded-full bg-violet-600/25 blur-3xl" />
      <div className="pointer-events-none absolute -right-12 bottom-4 h-44 w-44 rounded-full bg-pink-600/20 blur-3xl" />

      <div className="animate-vc-pop relative z-10 flex w-full max-w-md flex-col items-center text-center">
        {/* Live pill */}
        <div className="vc-glass mb-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium text-violet-200">
          <span className="relative flex h-2 w-2">
            <span className="animate-vc-pulse-ring absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          Live hangout hub in {communityLabel}
        </div>

        {/* Glowing brand mark */}
        <div className="animate-vc-float mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-cyan-400 p-[2px] shadow-[0_0_40px_rgba(168,85,247,0.45)]">
          <div className="flex h-full w-full items-center justify-center rounded-[14px] bg-[#0b0a14]">
            <svg
              viewBox="0 0 24 24"
              className="h-8 w-8"
              fill="none"
              stroke="url(#vcSplashGrad)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <defs>
                <linearGradient id="vcSplashGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#c4b5fd" />
                  <stop offset="55%" stopColor="#f472b6" />
                  <stop offset="100%" stopColor="#22d3ee" />
                </linearGradient>
              </defs>
              <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
              <path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z" />
            </svg>
          </div>
        </div>

        <h1 className="vc-gradient-text text-4xl font-black tracking-tight sm:text-5xl">
          VIBE CLUB
        </h1>
        <p className="mt-2 max-w-xs text-sm leading-relaxed text-slate-300 sm:text-base">
          Find your people. Join the conversation. Live rooms, events &amp; chaos
          games — right inside Reddit.
        </p>

        {/* Feature tags */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-slate-200">
          <span className="vc-glass rounded-full px-3 py-1">💬 Live Group Chats</span>
          <span className="vc-glass rounded-full px-3 py-1">🎉 Hangout Events</span>
          <span className="vc-glass rounded-full px-3 py-1">🎮 Social Games</span>
        </div>

        {/* Primary CTA */}
        <button
          type="button"
          className="vc-gradient-btn mt-6 inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full px-8 text-sm font-bold tracking-wide text-white"
          onClick={(e) => {
            void requestExpandedMode(e.nativeEvent, 'game');
          }}
        >
          <span>
            {context.username ? `Jump in, u/${context.username}` : 'Enter VIBE CLUB'}
          </span>
          <span aria-hidden="true">→</span>
        </button>

        <p className="mt-3 text-[11px] text-slate-400">
          Text-first · Real-time · Zero sign-up needed
        </p>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
