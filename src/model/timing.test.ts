import { describe, it, expect } from 'vitest';
import {
  CART_BLOCKS_PER_TICK,
  blocksToGameTicks,
  editorTickToSeconds,
  gameTicksToBlocks,
  secondsToEditorTick,
} from './timing';

describe('timing', () => {
  it('cart speed constant matches 8 b/s at 20 TPS', () => {
    expect(CART_BLOCKS_PER_TICK * 20).toBeCloseTo(8);
  });

  it('block ↔ game-tick round-trips', () => {
    for (const blocks of [1, 5, 13.5, 100]) {
      expect(gameTicksToBlocks(blocksToGameTicks(blocks))).toBeCloseTo(blocks);
    }
  });

  it('editor-tick ↔ seconds at 120 BPM, 4 ticks/beat', () => {
    // 120 bpm, 4 ticks/beat → 8 ticks/sec → 1 tick = 0.125s
    expect(editorTickToSeconds(8, 120, 4)).toBeCloseTo(1);
    expect(secondsToEditorTick(1, 120, 4)).toBeCloseTo(8);
  });

  it('editor-tick ↔ seconds at 60 BPM, 1 tick/beat', () => {
    // 60 bpm, 1 tick/beat → 1 tick/sec
    expect(editorTickToSeconds(5, 60, 1)).toBeCloseTo(5);
  });
});
