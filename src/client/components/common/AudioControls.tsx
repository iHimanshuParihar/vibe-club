import { useEffect, useState } from 'react';
import {
  getAudioState,
  subscribeAudioState,
  toggleSfx,
} from '../../services/audio';

// Global SFX-only toggle — the full Music Playlist lives inside rooms only.
export const AudioControls = ({ compact = false }: { compact?: boolean }) => {
  const [audio, setAudio] = useState(getAudioState);

  useEffect(() => subscribeAudioState(setAudio), []);

  return (
    <button
      type="button"
      onClick={() => toggleSfx()}
      title={audio.sfxEnabled ? 'Mute sound effects' : 'Enable sound effects'}
      aria-label={audio.sfxEnabled ? 'Mute sound effects' : 'Enable sound effects'}
      className={`flex cursor-pointer items-center justify-center rounded-full border transition ${
        compact ? 'h-8 w-8 text-xs' : 'h-9 px-3 gap-1.5 text-xs font-semibold'
      } ${
        audio.sfxEnabled
          ? 'border-violet-400/40 bg-violet-500/20 text-violet-100'
          : 'border-white/10 bg-white/6 text-slate-500 hover:text-slate-300'
      }`}
    >
      <span>{audio.sfxEnabled ? '🔊' : '🔇'}</span>
      {compact ? null : <span>{audio.sfxEnabled ? 'SFX On' : 'SFX Off'}</span>}
    </button>
  );
};
