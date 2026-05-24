import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import type { Note, Song, Track } from '../model/song';
import { makeEmptySong, newNoteId, songLengthTicks } from '../model/song';
import type { InstrumentId } from '../model/instruments';

type Transport = {
  playing: boolean;
  /** Current playback position in editor ticks. */
  positionTick: number;
};

type Settings = {
  snapDivisor: number;       // 1, 2, 4, 8, 16 — grid subdivision per beat
  zoomX: number;             // pixels per editor tick
  zoomY: number;             // pixels per pitch row
  activeTrackIndex: number;
  mcVersion: string;         // e.g. '1.21.4'
};

type ViewState = {
  scrollX: number;
  scrollY: number;
};

type AppState = {
  song: Song;
  transport: Transport;
  settings: Settings;
  view: ViewState;
  selection: Set<string>;

  // song mutations
  setSong: (s: Song) => void;
  addNote: (note: Omit<Note, 'id'>) => string;
  removeNotes: (ids: string[]) => void;
  moveNotes: (ids: string[], deltaTick: number, deltaPitch: number) => void;
  resizeNote: (id: string, lengthTicks: number) => void;
  setTempo: (bpm: number) => void;
  setLengthBars: (bars: number) => void;
  addTrack: (instrument: InstrumentId) => void;
  removeTrack: (index: number) => void;
  updateTrack: (index: number, patch: Partial<Track>) => void;
  setSongName: (name: string) => void;

  // transport
  play: () => void;
  pause: () => void;
  stop: () => void;
  seek: (tick: number) => void;
  tickTransport: (deltaSec: number) => void;

  // settings & view
  setSnap: (snap: number) => void;
  setZoom: (zx: number, zy: number) => void;
  setActiveTrack: (i: number) => void;
  setMcVersion: (v: string) => void;
  setScroll: (x: number, y: number) => void;

  // selection
  select: (ids: string[], additive?: boolean) => void;
  clearSelection: () => void;
};

const STORAGE_KEY = 'mcmusic:project:v1';

function loadInitial(): { song: Song; settings?: Partial<Settings> } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { song: makeEmptySong() };
    const parsed = JSON.parse(raw);
    if (parsed?.song?.version === 1) {
      return { song: parsed.song, settings: parsed.settings };
    }
  } catch {
    // ignore
  }
  return { song: makeEmptySong() };
}

const initial = loadInitial();

export const useStore = create<AppState>()(
  subscribeWithSelector((set, get) => ({
    song: initial.song,
    transport: { playing: false, positionTick: 0 },
    settings: {
      snapDivisor: 4,
      zoomX: 24,
      zoomY: 18,
      activeTrackIndex: 0,
      mcVersion: '1.21.4',
      ...(initial.settings ?? {}),
    },
    view: { scrollX: 0, scrollY: 0 },
    selection: new Set<string>(),

    setSong: (s) => set({ song: s, selection: new Set(), transport: { playing: false, positionTick: 0 } }),

    addNote: (note) => {
      const id = newNoteId();
      set((st) => ({ song: { ...st.song, notes: [...st.song.notes, { ...note, id }] } }));
      return id;
    },

    removeNotes: (ids) => {
      const idSet = new Set(ids);
      set((st) => ({
        song: { ...st.song, notes: st.song.notes.filter((n) => !idSet.has(n.id)) },
        selection: new Set([...st.selection].filter((id) => !idSet.has(id))),
      }));
    },

    moveNotes: (ids, deltaTick, deltaPitch) => {
      const idSet = new Set(ids);
      set((st) => ({
        song: {
          ...st.song,
          notes: st.song.notes.map((n) =>
            idSet.has(n.id)
              ? {
                  ...n,
                  startTick: Math.max(0, n.startTick + deltaTick),
                  pitch: Math.max(0, Math.min(24, n.pitch + deltaPitch)),
                }
              : n,
          ),
        },
      }));
    },

    resizeNote: (id, lengthTicks) => {
      set((st) => ({
        song: {
          ...st.song,
          notes: st.song.notes.map((n) =>
            n.id === id ? { ...n, lengthTicks: Math.max(1, lengthTicks) } : n,
          ),
        },
      }));
    },

    setTempo: (bpm) => set((st) => ({ song: { ...st.song, tempoBpm: Math.max(20, Math.min(400, bpm)) } })),
    setLengthBars: (bars) => set((st) => ({ song: { ...st.song, lengthBars: Math.max(1, Math.min(256, bars)) } })),
    setSongName: (name) => set((st) => ({ song: { ...st.song, name } })),

    addTrack: (instrument) => {
      set((st) => {
        if (st.song.tracks.some((t) => t.instrument === instrument)) return st;
        return {
          song: { ...st.song, tracks: [...st.song.tracks, { instrument, muted: false, soloed: false }] },
        };
      });
    },
    removeTrack: (index) => {
      set((st) => {
        const instrument = st.song.tracks[index]?.instrument;
        if (!instrument || st.song.tracks.length <= 1) return st;
        return {
          song: {
            ...st.song,
            tracks: st.song.tracks.filter((_, i) => i !== index),
            notes: st.song.notes.filter((n) => n.instrument !== instrument),
          },
          settings: {
            ...st.settings,
            activeTrackIndex: Math.max(0, Math.min(st.settings.activeTrackIndex, st.song.tracks.length - 2)),
          },
        };
      });
    },
    updateTrack: (index, patch) => {
      set((st) => ({
        song: { ...st.song, tracks: st.song.tracks.map((t, i) => (i === index ? { ...t, ...patch } : t)) },
      }));
    },

    play: () => set((st) => ({ transport: { ...st.transport, playing: true } })),
    pause: () => set((st) => ({ transport: { ...st.transport, playing: false } })),
    stop: () => set({ transport: { playing: false, positionTick: 0 } }),
    seek: (tick) => set((st) => ({ transport: { ...st.transport, positionTick: Math.max(0, tick) } })),
    tickTransport: (deltaSec) => {
      const st = get();
      if (!st.transport.playing) return;
      const editorTicksPerSec = (st.song.tempoBpm / 60) * st.song.ticksPerBeat;
      const nextPos = st.transport.positionTick + deltaSec * editorTicksPerSec;
      const max = songLengthTicks(st.song);
      if (nextPos >= max) {
        set({ transport: { playing: false, positionTick: 0 } });
      } else {
        set({ transport: { ...st.transport, positionTick: nextPos } });
      }
    },

    setSnap: (snap) => set((st) => ({ settings: { ...st.settings, snapDivisor: snap } })),
    setZoom: (zx, zy) => set((st) => ({ settings: { ...st.settings, zoomX: zx, zoomY: zy } })),
    setActiveTrack: (i) => set((st) => ({ settings: { ...st.settings, activeTrackIndex: i } })),
    setMcVersion: (v) => set((st) => ({ settings: { ...st.settings, mcVersion: v } })),
    setScroll: (x, y) => set({ view: { scrollX: x, scrollY: y } }),

    select: (ids, additive) =>
      set((st) => {
        const next = new Set(additive ? st.selection : []);
        for (const id of ids) next.add(id);
        return { selection: next };
      }),
    clearSelection: () => set({ selection: new Set() }),
  })),
);

// Autosave to localStorage (debounced).
let saveTimer: number | undefined;
useStore.subscribe(
  (s) => ({ song: s.song, settings: s.settings }),
  ({ song, settings }) => {
    if (saveTimer !== undefined) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ song, settings }));
      } catch {
        // quota or privacy mode — ignore
      }
    }, 400);
  },
  { equalityFn: (a, b) => a.song === b.song && a.settings === b.settings },
);
