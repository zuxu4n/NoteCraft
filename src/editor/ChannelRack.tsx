import { useStore } from '../state/store';
import { INSTRUMENT_BY_ID, INSTRUMENTS, type InstrumentId } from '../model/instruments';
import { useState } from 'react';

export function ChannelRack() {
  const tracks = useStore((s) => s.song.tracks);
  const active = useStore((s) => s.settings.activeTrackIndex);
  const setActiveTrack = useStore((s) => s.setActiveTrack);
  const addTrack = useStore((s) => s.addTrack);
  const removeTrack = useStore((s) => s.removeTrack);
  const updateTrack = useStore((s) => s.updateTrack);
  const [adding, setAdding] = useState(false);

  const usedInstruments = new Set(tracks.map((t) => t.instrument));
  const available = INSTRUMENTS.filter((i) => !usedInstruments.has(i.id));

  return (
    <aside className="flex h-full w-64 flex-col border-r border-black/40 bg-panel">
      <div className="border-b border-black/40 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-white/60">
        Channels
      </div>
      <div className="flex-1 overflow-y-auto scroll-thin">
        {tracks.map((track, i) => {
          const inst = INSTRUMENT_BY_ID[track.instrument];
          const isActive = i === active;
          return (
            <div
              key={track.instrument}
              onClick={() => setActiveTrack(i)}
              className={`flex cursor-pointer items-center gap-2 border-b border-black/30 px-2 py-1.5 ${
                isActive ? 'bg-panel3' : 'hover:bg-panel2'
              }`}
            >
              <div className="h-5 w-5 rounded-sm" style={{ background: inst.color }} />
              <div className="flex-1 truncate text-sm">{inst.displayName}</div>
              <button
                title={track.muted ? 'Unmute' : 'Mute'}
                onClick={(e) => {
                  e.stopPropagation();
                  updateTrack(i, { muted: !track.muted });
                }}
                className={`h-5 w-5 rounded text-[10px] font-bold ${
                  track.muted ? 'bg-panel3 text-white/50' : 'bg-accent text-black'
                }`}
              >
                M
              </button>
              <button
                title={track.soloed ? 'Unsolo' : 'Solo'}
                onClick={(e) => {
                  e.stopPropagation();
                  updateTrack(i, { soloed: !track.soloed });
                }}
                className={`h-5 w-5 rounded text-[10px] font-bold ${
                  track.soloed ? 'bg-yellow-400 text-black' : 'bg-panel3 text-white/50'
                }`}
              >
                S
              </button>
              <button
                title="Remove instrument"
                onClick={(e) => {
                  e.stopPropagation();
                  removeTrack(i);
                }}
                disabled={tracks.length <= 1}
                className="h-5 w-5 rounded bg-panel3 text-[10px] text-white/50 hover:bg-red-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
      <div className="border-t border-black/40 p-2">
        {adding ? (
          <select
            autoFocus
            className="w-full rounded bg-panel2 px-2 py-1 text-sm"
            onChange={(e) => {
              const id = e.target.value as InstrumentId;
              if (id) addTrack(id);
              setAdding(false);
            }}
            onBlur={() => setAdding(false)}
            defaultValue=""
          >
            <option value="" disabled>Choose instrument…</option>
            {available.map((i) => (
              <option key={i.id} value={i.id}>{i.displayName}</option>
            ))}
          </select>
        ) : (
          <button
            disabled={available.length === 0}
            onClick={() => setAdding(true)}
            className="w-full rounded bg-panel2 px-2 py-1.5 text-sm hover:bg-panel3 disabled:opacity-40"
          >
            + Add instrument
          </button>
        )}
      </div>
    </aside>
  );
}
