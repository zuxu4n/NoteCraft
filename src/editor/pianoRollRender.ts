import type { Song } from '../model/song';
import { INSTRUMENT_BY_ID, PITCH_COUNT, pitchToName } from '../model/instruments';

export type RenderParams = {
  canvas: HTMLCanvasElement;
  song: Song;
  activeInstrumentIndex: number;
  scrollX: number;
  scrollY: number;
  zoomX: number;          // px per editor tick
  zoomY: number;          // px per pitch row
  snapDivisor: number;
  positionTick: number;
  selectedIds: Set<string>;
  keyboardWidth: number;  // px of the keyboard column on the left
};

export const KEYBOARD_WIDTH = 80;
export const HEADER_HEIGHT = 28;

export function drawPianoRoll(p: RenderParams) {
  const { canvas } = p;
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth;
  const cssH = canvas.clientHeight;
  if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  drawGrid(ctx, p, cssW, cssH);
  drawNotes(ctx, p, cssW, cssH);
  drawKeyboard(ctx, p, cssH);
  drawHeader(ctx, p, cssW);
  drawPlayhead(ctx, p, cssW, cssH);
}

function drawGrid(ctx: CanvasRenderingContext2D, p: RenderParams, w: number, h: number) {
  const song = p.song;
  const totalTicks = song.lengthBars * song.beatsPerBar * song.ticksPerBeat;

  // Background
  ctx.fillStyle = '#191a1f';
  ctx.fillRect(p.keyboardWidth, HEADER_HEIGHT, w - p.keyboardWidth, h - HEADER_HEIGHT);

  // Horizontal rows (pitch lanes), with darker bands for accidentals.
  for (let pitch = 0; pitch < PITCH_COUNT; pitch++) {
    const y = HEADER_HEIGHT + (PITCH_COUNT - 1 - pitch) * p.zoomY - p.scrollY;
    if (y + p.zoomY < HEADER_HEIGHT || y > h) continue;
    const isAccidental = isBlackKey(p.song, p.activeInstrumentIndex, pitch);
    ctx.fillStyle = isAccidental ? '#1f2026' : '#23252b';
    ctx.fillRect(p.keyboardWidth, y, w - p.keyboardWidth, p.zoomY);
    ctx.fillStyle = '#15161a';
    ctx.fillRect(p.keyboardWidth, y + p.zoomY - 1, w - p.keyboardWidth, 1);
  }

  // Vertical gridlines: beats and bars.
  const ticksPerBeat = song.ticksPerBeat;
  const ticksPerSnap = ticksPerBeat / p.snapDivisor;
  const startTick = Math.max(0, Math.floor(p.scrollX / p.zoomX));
  const endTick = Math.min(totalTicks, Math.ceil((p.scrollX + (w - p.keyboardWidth)) / p.zoomX));

  // sub-grid
  if (p.zoomX * ticksPerSnap >= 6) {
    ctx.strokeStyle = '#2a2c33';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let t = Math.ceil(startTick / ticksPerSnap) * ticksPerSnap; t <= endTick; t += ticksPerSnap) {
      const x = p.keyboardWidth + t * p.zoomX - p.scrollX + 0.5;
      ctx.moveTo(x, HEADER_HEIGHT);
      ctx.lineTo(x, h);
    }
    ctx.stroke();
  }

  // beats
  ctx.strokeStyle = '#34373f';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let t = Math.ceil(startTick / ticksPerBeat) * ticksPerBeat; t <= endTick; t += ticksPerBeat) {
    const x = p.keyboardWidth + t * p.zoomX - p.scrollX + 0.5;
    ctx.moveTo(x, HEADER_HEIGHT);
    ctx.lineTo(x, h);
  }
  ctx.stroke();

  // bars
  const ticksPerBar = ticksPerBeat * song.beatsPerBar;
  ctx.strokeStyle = '#52555f';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let t = Math.ceil(startTick / ticksPerBar) * ticksPerBar; t <= endTick; t += ticksPerBar) {
    const x = p.keyboardWidth + t * p.zoomX - p.scrollX + 0.5;
    ctx.moveTo(x, HEADER_HEIGHT);
    ctx.lineTo(x, h);
  }
  ctx.stroke();
}

function drawNotes(ctx: CanvasRenderingContext2D, p: RenderParams, w: number, h: number) {
  const song = p.song;
  const activeInstrument = song.tracks[p.activeInstrumentIndex]?.instrument;
  ctx.save();
  // Clip to grid area so notes don't bleed into header/keyboard.
  ctx.beginPath();
  ctx.rect(p.keyboardWidth, HEADER_HEIGHT, w - p.keyboardWidth, h - HEADER_HEIGHT);
  ctx.clip();

  for (const note of song.notes) {
    const isActive = note.instrument === activeInstrument;
    const x = p.keyboardWidth + note.startTick * p.zoomX - p.scrollX;
    const y = HEADER_HEIGHT + (PITCH_COUNT - 1 - note.pitch) * p.zoomY - p.scrollY;
    const width = Math.max(3, note.lengthTicks * p.zoomX - 1);
    const height = p.zoomY - 1;
    if (x + width < p.keyboardWidth || x > w) continue;
    if (y + height < HEADER_HEIGHT || y > h) continue;

    const instColor = INSTRUMENT_BY_ID[note.instrument].color;
    const sel = p.selectedIds.has(note.id);
    if (isActive) {
      ctx.fillStyle = instColor;
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = instColor;
      ctx.globalAlpha = 0.35;
    }
    ctx.fillRect(x, y, width, height);
    if (sel) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawKeyboard(ctx: CanvasRenderingContext2D, p: RenderParams, h: number) {
  ctx.fillStyle = '#1c1d22';
  ctx.fillRect(0, HEADER_HEIGHT, p.keyboardWidth, h - HEADER_HEIGHT);

  const activeInstrument = p.song.tracks[p.activeInstrumentIndex]?.instrument;
  if (!activeInstrument) return;

  for (let pitch = 0; pitch < PITCH_COUNT; pitch++) {
    const y = HEADER_HEIGHT + (PITCH_COUNT - 1 - pitch) * p.zoomY - p.scrollY;
    if (y + p.zoomY < HEADER_HEIGHT || y > h) continue;
    const isBlack = isBlackKey(p.song, p.activeInstrumentIndex, pitch);
    ctx.fillStyle = isBlack ? '#2a2c33' : '#e8e8ec';
    ctx.fillRect(0, y, p.keyboardWidth - 1, p.zoomY - 1);
    if (p.zoomY >= 14) {
      ctx.fillStyle = isBlack ? '#e8e8ec' : '#1c1d22';
      ctx.font = '10px Inter, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(pitchToName(activeInstrument, pitch), 6, y + p.zoomY / 2);
    }
  }
  // separator
  ctx.fillStyle = '#000';
  ctx.fillRect(p.keyboardWidth - 1, HEADER_HEIGHT, 1, h - HEADER_HEIGHT);
}

function drawHeader(ctx: CanvasRenderingContext2D, p: RenderParams, w: number) {
  ctx.fillStyle = '#1c1d22';
  ctx.fillRect(0, 0, w, HEADER_HEIGHT);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, HEADER_HEIGHT - 1, w, 1);

  const song = p.song;
  const ticksPerBar = song.ticksPerBeat * song.beatsPerBar;
  const totalTicks = song.lengthBars * ticksPerBar;
  const startTick = Math.max(0, Math.floor(p.scrollX / p.zoomX));
  const endTick = Math.min(totalTicks, Math.ceil((p.scrollX + (w - p.keyboardWidth)) / p.zoomX));

  ctx.fillStyle = '#9aa0aa';
  ctx.font = '11px Inter, sans-serif';
  ctx.textBaseline = 'middle';
  for (let t = Math.ceil(startTick / ticksPerBar) * ticksPerBar; t <= endTick; t += ticksPerBar) {
    const x = p.keyboardWidth + t * p.zoomX - p.scrollX;
    const bar = t / ticksPerBar + 1;
    ctx.fillText(String(bar), x + 4, HEADER_HEIGHT / 2);
  }
}

function drawPlayhead(ctx: CanvasRenderingContext2D, p: RenderParams, w: number, h: number) {
  const x = p.keyboardWidth + p.positionTick * p.zoomX - p.scrollX;
  if (x < p.keyboardWidth || x > w) return;
  ctx.strokeStyle = '#ff7a18';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 0.5, 0);
  ctx.lineTo(x + 0.5, h);
  ctx.stroke();
}

/** Returns true if this pitch's actual MIDI note is a sharp/flat. */
function isBlackKey(song: Song, activeTrackIndex: number, pitch: number): boolean {
  const inst = song.tracks[activeTrackIndex]?.instrument;
  if (!inst) return false;
  const midi = INSTRUMENT_BY_ID[inst].baseMidi + pitch;
  const pc = ((midi % 12) + 12) % 12;
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}
