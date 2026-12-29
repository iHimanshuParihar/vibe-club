import { useEffect, useState } from 'react';
import { ROOM_TRACKS } from '../../../shared/constants/index';
import {
  getAudioState,
  nextTrack,
  prevTrack,
  setMusicVolume,
  setTrack,
  subscribeAudioState,
  toggleMusic,
} from '../../services/audio';
import { Modal } from '../common/UI';

export const JukeboxModal = ({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) => {
  const [audio, setAudio] = useState(getAudioState);
  useEffect(() => subscribeAudioState(setAudio), []);

  const current =
    ROOM_TRACKS.find((t) => t.id === audio.trackId) ?? ROOM_TRACKS[0];

  return (
    <Modal
      open={open}
      title="🎵 Room Music Jukebox"
      subtitle="Plays inside rooms only · 100% browser-synthesized"
      onClose={onClose}
    >
      <div className="flex flex-col gap-4">
        {/* Now Playing Card */}
        <div
          className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${current.accent} p-[1.5px]`}
        >
          <div className="flex flex-col gap-3 rounded-[22px] bg-[#120f24]/95 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${current.accent} text-2xl shadow-lg`}
                >
                  {current.emoji}
                </div>
                <div>
                  <p className="text-sm font-black text-white">{current.title}</p>
                  <p className="text-[11px] text-slate-300">
                    {current.artist} · {current.bpm} BPM · {current.mood}
                  </p>
                </div>
              </div>
              {audio.musicEnabled ? (
                <div className="flex h-5 items-end gap-[3px]" aria-hidden="true">
                  <span className="animate-vc-eq h-5 w-1 rounded-full bg-fuchsia-400" />
                  <span
                    className="animate-vc-eq h-5 w-1 rounded-full bg-violet-400"
                    style={{ animationDelay: '0.15s' }}
                  />
                  <span
                    className="animate-vc-eq h-5 w-1 rounded-full bg-cyan-400"
                    style={{ animationDelay: '0.3s' }}
                  />
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={prevTrack}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/10 text-sm text-white transition hover:bg-white/20"
                aria-label="Previous track"
              >
                ⏮
              </button>
              <button
                type="button"
                onClick={() => toggleMusic()}
                className="vc-gradient-btn flex h-12 w-12 cursor-pointer items-center justify-center rounded-full text-lg text-white"
                aria-label={audio.musicEnabled ? 'Pause' : 'Play'}
              >
                {audio.musicEnabled ? '⏸' : '▶'}
              </button>
              <button
                type="button"
                onClick={nextTrack}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/10 text-sm text-white transition hover:bg-white/20"
                aria-label="Next track"
              >
                ⏭
              </button>
            </div>

            <div className="flex items-center gap-3 pt-1 text-xs text-slate-400">
              <span>🔈</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(audio.volume * 100)}
                onChange={(e) => setMusicVolume(Number(e.target.value) / 100)}
                className="flex-1 accent-fuchsia-500"
              />
              <span className="w-8 text-right font-semibold text-slate-200">
                {Math.round(audio.volume * 100)}%
              </span>
            </div>
          </div>
        </div>

        {/* Full Tracklist */}
        <div className="flex flex-col gap-2">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Room Playlist ({ROOM_TRACKS.length} tracks)
          </p>
          {ROOM_TRACKS.map((track) => {
            const active = track.id === audio.trackId;
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => setTrack(track.id, true)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3 text-left transition ${
                  active
                    ? 'border-fuchsia-400/50 bg-violet-500/20'
                    : 'border-white/6 bg-white/[0.04] hover:border-violet-400/30 hover:bg-white/[0.07]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${track.accent} text-lg`}
                  >
                    {track.emoji}
                  </span>
                  <div>
                    <p className="text-xs font-bold text-white">{track.title}</p>
                    <p className="text-[10px] text-slate-400">
                      {track.artist} · {track.mood} · {track.bpm} BPM
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold text-white">
                  {active && audio.musicEnabled ? 'Playing' : 'Play'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
};
