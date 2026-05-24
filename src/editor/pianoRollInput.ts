import { PITCH_COUNT } from '../model/instruments';
import type { Note, Song } from '../model/song';
import { HEADER_HEIGHT, KEYBOARD_WIDTH } from './pianoRollRender';

export type HitTest =
  | { kind: 'note'; note: Note; zone: 'body' | 'resize' }
  | { kind: 'empty'; tick: number; pitch: number }
  | { kind: 'keyboard'; pitch: number }
  | { kind: 'header'; tick: number };

export type ViewMetrics = {
  scrollX: number;
  scrollY: number;
  zoomX: number;
  zoomY: number;
};

export function hitTest(
  song: Song,
  activeInstrumentIndex: number,
  view: ViewMetrics,
  px: number,
  py: number,
): HitTest {
  if (py < HEADER_HEIGHT) {
    const tick = (px - KEYBOARD_WIDTH + view.scrollX) / view.zoomX;
    return { kind: 'header', tick };
  }
  if (px < KEYBOARD_WIDTH) {
    const pitch = PITCH_COUNT - 1 - Math.floor((py - HEADER_HEIGHT + view.scrollY) / view.zoomY);
    return { kind: 'keyboard', pitch: clamp(pitch, 0, PITCH_COUNT - 1) };
  }

  const activeInstrument = song.tracks[activeInstrumentIndex]?.instrument;
  // Hit-test notes back-to-front (last drawn = topmost).
  for (let i = song.notes.length - 1; i >= 0; i--) {
    const note = song.notes[i];
    if (note.instrument !== activeInstrument) continue;
    const x = KEYBOARD_WIDTH + note.startTick * view.zoomX - view.scrollX;
    const y = HEADER_HEIGHT + (PITCH_COUNT - 1 - note.pitch) * view.zoomY - view.scrollY;
    const width = Math.max(3, note.lengthTicks * view.zoomX - 1);
    const height = view.zoomY - 1;
    if (px >= x && px <= x + width && py >= y && py <= y + height) {
      const zone = px >= x + width - 6 && width > 12 ? 'resize' : 'body';
      return { kind: 'note', note, zone };
    }
  }

  const tick = (px - KEYBOARD_WIDTH + view.scrollX) / view.zoomX;
  const pitch = PITCH_COUNT - 1 - Math.floor((py - HEADER_HEIGHT + view.scrollY) / view.zoomY);
  return { kind: 'empty', tick, pitch: clamp(pitch, 0, PITCH_COUNT - 1) };
}

export function snapTick(tick: number, ticksPerBeat: number, snapDivisor: number): number {
  const step = ticksPerBeat / snapDivisor;
  return Math.max(0, Math.round(tick / step) * step);
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}
