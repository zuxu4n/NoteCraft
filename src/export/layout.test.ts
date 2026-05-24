import { describe, it, expect } from 'vitest';
import { buildBlueprint } from './layout';
import { makeEmptySong, newNoteId, type Song } from '../model/song';
import { CART_BLOCKS_PER_TICK, GAME_TPS, editorTickToSeconds } from '../model/timing';

function songWithNotes(notes: { instrument?: string; pitch: number; startTick: number }[]): Song {
  const s = makeEmptySong();
  s.tempoBpm = 120;
  s.ticksPerBeat = 4;       // 16th-note grid, 8 editor ticks/sec
  s.lengthBars = 4;
  s.notes = notes.map((n) => ({
    id: newNoteId(),
    instrument: (n.instrument as Song['notes'][number]['instrument']) ?? 'harp',
    pitch: n.pitch,
    startTick: n.startTick,
    lengthTicks: 1,
  }));
  return s;
}

describe('buildBlueprint', () => {
  it('returns empty blueprint for empty song', () => {
    const bp = buildBlueprint(makeEmptySong());
    expect(bp.carts).toHaveLength(0);
    expect(bp.blocks).toHaveLength(0);
    expect(bp.stats.rows).toBe(0);
  });

  it('one note → one cart + one noteblock + one detector rail', () => {
    const song = songWithNotes([{ pitch: 7, startTick: 0 }]);
    const bp = buildBlueprint(song);
    expect(bp.carts).toHaveLength(1);
    expect(bp.stats.rows).toBe(1);
    expect(bp.stats.subRows).toBe(1);
    expect(bp.blocks.filter((b) => b.block.startsWith('minecraft:note_block'))).toHaveLength(1);
    expect(bp.blocks.filter((b) => b.block === 'minecraft:detector_rail')).toHaveLength(1);
  });

  it('cart spawn-X yields correct fire time at the detector', () => {
    const song = songWithNotes([{ pitch: 7, startTick: 8 }]); // 8 editor ticks = 1s = 20 game ticks
    const bp = buildBlueprint(song);
    expect(bp.carts).toHaveLength(1);
    const cart = bp.carts[0];
    const detector = bp.blocks.find((b) => b.block === 'minecraft:detector_rail')!;
    // arrival = (detectorX - cartX) / 0.4 game ticks
    const arrivalGameTicks = (detector.x - cart.x) / CART_BLOCKS_PER_TICK;
    const expectedGameTicks =
      editorTickToSeconds(8, song.tempoBpm, song.ticksPerBeat) * GAME_TPS;
    expect(arrivalGameTicks).toBeCloseTo(expectedGameTicks, 2);
  });

  it('multiple notes on different pitches → one sub-row each', () => {
    const song = songWithNotes([
      { pitch: 0, startTick: 0 },
      { pitch: 7, startTick: 0 },
      { pitch: 12, startTick: 0 },
    ]);
    const bp = buildBlueprint(song);
    expect(bp.stats.rows).toBe(3);
    expect(bp.stats.subRows).toBe(3);
    expect(bp.carts).toHaveLength(3);
  });

  it('multiple notes on same (instrument, pitch) ≥1s apart → one sub-row', () => {
    // 8 editor ticks per second at 120 BPM × 4 ticks/beat. Notes at 0, 8, 16 ticks = 0s, 1s, 2s.
    const song = songWithNotes([
      { pitch: 7, startTick: 0 },
      { pitch: 7, startTick: 8 },
      { pitch: 7, startTick: 16 },
    ]);
    const bp = buildBlueprint(song);
    expect(bp.stats.rows).toBe(1);
    expect(bp.stats.subRows).toBe(1);
    expect(bp.carts).toHaveLength(3);
  });

  it('notes <1s apart on same (instrument, pitch) → split into parallel sub-rows', () => {
    // Two notes 4 editor ticks apart = 0.5s = 10 game ticks (< 20).
    const song = songWithNotes([
      { pitch: 7, startTick: 0 },
      { pitch: 7, startTick: 4 },
    ]);
    const bp = buildBlueprint(song);
    expect(bp.stats.rows).toBe(1);
    expect(bp.stats.subRows).toBe(2);
    expect(bp.warnings.length).toBeGreaterThan(0);
  });

  it('all positions are non-negative after shifting', () => {
    const song = songWithNotes([
      { pitch: 0, startTick: 32 },          // long-delay note → very negative pre-shift spawn
      { pitch: 7, startTick: 0 },
    ]);
    const bp = buildBlueprint(song);
    for (const b of bp.blocks) expect(b.x).toBeGreaterThanOrEqual(0);
    for (const c of bp.carts) expect(c.x).toBeGreaterThanOrEqual(0);
  });

  it('uses the correct instrument-selecting block under each noteblock', () => {
    const song = songWithNotes([{ instrument: 'bell', pitch: 0, startTick: 0 }]);
    const bp = buildBlueprint(song);
    const instBlock = bp.blocks.find((b) => b.block === 'minecraft:gold_block');
    expect(instBlock).toBeDefined();
  });
});
