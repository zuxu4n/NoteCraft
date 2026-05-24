import type { Note, Song } from '../model/song';
import { editorTickToSeconds } from '../model/timing';
import { SampleBank } from './SampleBank';

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_S = 0.1;

export class Player {
  private timer: number | undefined;
  private startCtxTime = 0;     // AudioContext time when transport started
  private startSongTick = 0;    // editor tick at that moment
  private scheduledIds = new Set<string>();
  private onPositionChange?: (positionTick: number) => void;
  private onEnded?: () => void;

  constructor(private ctx: AudioContext, private bank: SampleBank) {}

  setCallbacks(cb: { onPositionChange?: (t: number) => void; onEnded?: () => void }) {
    this.onPositionChange = cb.onPositionChange;
    this.onEnded = cb.onEnded;
  }

  /** Begin playback from the given editor tick. */
  start(song: Song, fromTick: number) {
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.stop();
    this.startCtxTime = this.ctx.currentTime;
    this.startSongTick = fromTick;
    this.scheduledIds.clear();
    this.tick(song);
    this.timer = window.setInterval(() => this.tick(song), LOOKAHEAD_MS);
  }

  stop() {
    if (this.timer !== undefined) {
      window.clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  private tick(song: Song) {
    const horizonSec = this.ctx.currentTime - this.startCtxTime + SCHEDULE_AHEAD_S;
    const horizonTick = this.startSongTick + secondsToTicks(horizonSec, song);
    const songEndTick = song.lengthBars * song.beatsPerBar * song.ticksPerBeat;

    const mutedInstruments = computeAudibleSet(song);

    for (const note of song.notes) {
      if (this.scheduledIds.has(note.id)) continue;
      if (note.startTick < this.startSongTick) continue;
      if (note.startTick > horizonTick) continue;
      if (!mutedInstruments.has(note.instrument)) continue;
      this.scheduleNote(song, note);
      this.scheduledIds.add(note.id);
    }

    const currentTick = this.startSongTick + secondsToTicks(this.ctx.currentTime - this.startCtxTime, song);
    this.onPositionChange?.(currentTick);

    if (currentTick >= songEndTick) {
      this.stop();
      this.onEnded?.();
    }
  }

  private scheduleNote(song: Song, note: Note) {
    const offsetSec = editorTickToSeconds(note.startTick - this.startSongTick, song.tempoBpm, song.ticksPerBeat);
    const when = this.startCtxTime + offsetSec;
    const { buffer, rate } = this.bank.get(note.instrument, note.pitch);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.connect(this.ctx.destination);
    src.start(when);
  }

  /** Play a single note immediately (for clicking on the piano roll). */
  preview(note: Pick<Note, 'instrument' | 'pitch'>) {
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const { buffer, rate } = this.bank.get(note.instrument, note.pitch);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.connect(this.ctx.destination);
    src.start();
  }
}

function secondsToTicks(seconds: number, song: Song): number {
  return seconds * (song.tempoBpm / 60) * song.ticksPerBeat;
}

function computeAudibleSet(song: Song) {
  const anySoloed = song.tracks.some((t) => t.soloed);
  const audible = new Set<string>();
  for (const t of song.tracks) {
    if (anySoloed ? t.soloed : !t.muted) audible.add(t.instrument);
  }
  return audible;
}
