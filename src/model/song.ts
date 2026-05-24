import type { InstrumentId } from './instruments';

export type Note = {
  id: string;
  instrument: InstrumentId;
  pitch: number;       // 0..24
  startTick: number;   // editor ticks from song start
  lengthTicks: number; // visual only — noteblocks don't sustain
};

export type Track = {
  instrument: InstrumentId;
  muted: boolean;
  soloed: boolean;
};

export type Song = {
  version: 1;
  name: string;
  tempoBpm: number;
  ticksPerBeat: number;   // editor resolution (e.g. 4 = 16th-note grid)
  beatsPerBar: number;
  lengthBars: number;
  tracks: Track[];
  notes: Note[];
};

export function makeEmptySong(): Song {
  return {
    version: 1,
    name: 'Untitled',
    tempoBpm: 120,
    ticksPerBeat: 4,
    beatsPerBar: 4,
    lengthBars: 8,
    tracks: [
      { instrument: 'harp', muted: false, soloed: false },
    ],
    notes: [],
  };
}

export function songLengthTicks(song: Song): number {
  return song.lengthBars * song.beatsPerBar * song.ticksPerBeat;
}

export function newNoteId(): string {
  return Math.random().toString(36).slice(2, 10);
}
