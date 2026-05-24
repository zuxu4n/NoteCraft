// Minecraft physics constants (Java Edition).
export const GAME_TPS = 20;                          // game ticks per second
export const CART_BLOCKS_PER_TICK = 0.4;             // top speed on powered rails
export const CART_BLOCKS_PER_SECOND = CART_BLOCKS_PER_TICK * GAME_TPS; // = 8
export const DETECTOR_REARM_TICKS = 20;              // ≥1s cooldown per detector
export const MIN_CART_SPACING_BLOCKS = 3;            // avoid merge-into-train

/**
 * Convert an editor tick (at the song's resolution) to absolute game ticks.
 * editorTicksPerBeat × beatsPerSecond → game ticks per editor tick.
 */
export function editorToGameTicks(editorTick: number, bpm: number, ticksPerBeat: number): number {
  const beatsPerSecond = bpm / 60;
  const editorTicksPerSecond = beatsPerSecond * ticksPerBeat;
  const gameTicksPerEditorTick = GAME_TPS / editorTicksPerSecond;
  return editorTick * gameTicksPerEditorTick;
}

export function editorTickToSeconds(editorTick: number, bpm: number, ticksPerBeat: number): number {
  const beatsPerSecond = bpm / 60;
  return editorTick / (beatsPerSecond * ticksPerBeat);
}

export function secondsToEditorTick(seconds: number, bpm: number, ticksPerBeat: number): number {
  const beatsPerSecond = bpm / 60;
  return seconds * beatsPerSecond * ticksPerBeat;
}

/** Block distance a cart travels in N game ticks at top speed. */
export function gameTicksToBlocks(gameTicks: number): number {
  return gameTicks * CART_BLOCKS_PER_TICK;
}

export function blocksToGameTicks(blocks: number): number {
  return blocks / CART_BLOCKS_PER_TICK;
}
