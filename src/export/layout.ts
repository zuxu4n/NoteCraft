import type { InstrumentId } from '../model/instruments';
import { INSTRUMENT_BY_ID } from '../model/instruments';
import type { Song } from '../model/song';
import {
  CART_BLOCKS_PER_TICK,
  DETECTOR_REARM_TICKS,
  editorTickToSeconds,
  GAME_TPS,
} from '../model/timing';

/**
 * Contraption layout.
 *
 * Physical principle:
 *  - Each "sub-row" is a straight powered-rail track with **one** detector
 *    rail at a fixed X (the noteblock position).
 *  - One minecart per note, spawned upstream at spawnX = noteblockX − 0.4·t
 *    (where t is the note's absolute game tick from launch).
 *  - All carts launched simultaneously by one command block via /function.
 *  - All carts move at the same velocity (+0.4 b/t) in the same direction, so
 *    they keep their initial separation forever — no collisions as long as
 *    the spawn-X gap between any two carts on a sub-row is ≥ 1 block.
 *
 * Multi-detector per row is *not* used: a cart triggers every detector it
 * passes, so multiple detectors on one track would double-fire notes.
 *
 * For notes whose spacing is less than the detector rearm time
 * (DETECTOR_REARM_TICKS = 20 game ticks, = 1 second), we split into parallel
 * sub-rows so each detector has time to rearm.
 *
 * Coordinate system (pre-shift):
 *   x grows downstream; the noteblock sits at noteblockX, carts spawn at smaller X.
 *   y =  1 → rail layer (powered_rail or detector_rail)
 *   y =  0 → support blocks; the noteblock sits at the detector's column
 *   y = -1 → instrument-selecting block (only under the noteblock)
 *
 * After computing per-row spawn coords we shift all X values to start at 0 so
 * the contraption lives in the +X half-space relative to the player.
 */

export type BlockPlacement = {
  x: number; y: number; z: number;
  block: string;
};

export type CartSpawn = {
  x: number; y: number; z: number;
  motion: [number, number, number];
  fireGameTick: number;     // debug — when this cart hits its detector
};

export type Blueprint = {
  size: { x: number; y: number; z: number };
  blocks: BlockPlacement[];
  carts: CartSpawn[];
  launch: { x: number; y: number; z: number };
  stats: {
    rows: number;
    subRows: number;
    totalCarts: number;
    durationSec: number;
    longestRowBlocks: number;
  };
  warnings: string[];
};

const Y_RAIL = 1;
const Y_SUPPORT = 0;
const Y_INSTRUMENT_BLOCK = -1;
const ROW_Z_SPACING = 2;             // blocks between adjacent sub-rows
const DOWNSTREAM_TAIL = 6;           // blocks of powered rail after the detector
const POWERED_RAIL_INTERVAL = 4;     // place a redstone-block under every Nth rail to keep rails powered (overkill; cheap)
const MIN_CART_SPAWN_GAP_BLOCKS = 1; // safety: keep ≥1 block between any two cart spawn-X on a sub-row

export function buildBlueprint(song: Song): Blueprint {
  const warnings: string[] = [];

  // 1) Convert notes to absolute game ticks, group by (instrument, pitch).
  type Group = { instrument: InstrumentId; pitch: number; gameTicks: number[] };
  const groups = new Map<string, Group>();
  for (const note of song.notes) {
    const k = `${note.instrument}|${note.pitch}`;
    let g = groups.get(k);
    if (!g) {
      g = { instrument: note.instrument, pitch: note.pitch, gameTicks: [] };
      groups.set(k, g);
    }
    const sec = editorTickToSeconds(note.startTick, song.tempoBpm, song.ticksPerBeat);
    g.gameTicks.push(Math.round(sec * GAME_TPS));
  }

  // 2) For each group, distribute notes across sub-rows.
  type SubRow = {
    instrument: InstrumentId;
    pitch: number;
    fireTicks: number[];     // game ticks of notes assigned to this sub-row, ascending
  };
  const subRows: SubRow[] = [];

  for (const g of groups.values()) {
    g.gameTicks.sort((a, b) => a - b);
    const rowsForGroup: SubRow[] = [];
    for (const t of g.gameTicks) {
      const fit = rowsForGroup.find((r) => {
        const last = r.fireTicks[r.fireTicks.length - 1];
        return t - last >= DETECTOR_REARM_TICKS;
      });
      if (fit) {
        fit.fireTicks.push(t);
      } else {
        rowsForGroup.push({ instrument: g.instrument, pitch: g.pitch, fireTicks: [t] });
      }
    }
    if (rowsForGroup.length > 1) {
      warnings.push(
        `${INSTRUMENT_BY_ID[g.instrument].displayName} pitch ${g.pitch}: used ${rowsForGroup.length} parallel rails (notes faster than 1s repeat).`,
      );
    }
    subRows.push(...rowsForGroup);
  }

  // 3) Lay out the contraption.
  // For each sub-row, choose a noteblockX equal to the maximum cart spawn-X for that row.
  // That makes the earliest note fire at t=0 (cart spawns ON the detector).
  // Actually we want the earliest note to fire at its absolute tick, so:
  //   noteblockX − 0.4·t_first  =  noteblockX                                (we want spawnX of earliest cart to be at the detector? No.)
  //
  // Simpler: pick noteblockX = ceil(0.4 · t_last) + 1, so all spawns are at non-positive
  // pre-shift X values; then shift +(−minSpawnX) to push everything into positive space.

  const blocks: BlockPlacement[] = [];
  const carts: CartSpawn[] = [];
  let longestRow = 0;
  let z = 0;

  for (const row of subRows) {
    // Place the noteblock far enough downstream that even the latest cart has room to ramp up.
    const tLast = row.fireTicks[row.fireTicks.length - 1];
    const noteblockX = Math.ceil(CART_BLOCKS_PER_TICK * tLast) + 2;

    // Compute per-note spawn coords.
    const cartSpawnsForRow: { x: number; t: number }[] = row.fireTicks.map((t) => ({
      x: noteblockX - CART_BLOCKS_PER_TICK * t,
      t,
    }));

    // Validate spawn gaps (should be ≥ 0.4 · 20 = 8 blocks — always safe given cooldown).
    for (let i = 1; i < cartSpawnsForRow.length; i++) {
      const gap = cartSpawnsForRow[i - 1].x - cartSpawnsForRow[i].x;
      if (Math.abs(gap) < MIN_CART_SPAWN_GAP_BLOCKS) {
        warnings.push(
          `${row.instrument} pitch ${row.pitch}: cart spawn gap ${gap.toFixed(2)} below safety threshold; may merge.`,
        );
      }
    }

    // Track extends from minSpawnX − 1 (so cart has a rail under it on spawn) through
    // noteblockX + DOWNSTREAM_TAIL.
    const minSpawnX = Math.min(...cartSpawnsForRow.map((c) => c.x));
    const trackStartX = Math.floor(minSpawnX) - 1;
    const trackEndX = noteblockX + DOWNSTREAM_TAIL;

    // Lay support + rails along the entire track. For each column:
    //   detector column: instrument_block (y=-1), noteblock (y=0), detector_rail (y=1)
    //   power-post column: redstone_block (y=0) → directly powers the rail above
    //   regular column: smooth_stone (y=0), powered_rail (y=1)
    for (let x = trackStartX; x <= trackEndX; x++) {
      const isDetector = x === noteblockX;
      if (isDetector) {
        blocks.push({ x, y: Y_INSTRUMENT_BLOCK, z, block: `minecraft:${INSTRUMENT_BY_ID[row.instrument].blockBelow}` });
        blocks.push({ x, y: Y_SUPPORT, z, block: `minecraft:note_block[note=${row.pitch}]` });
        blocks.push({ x, y: Y_RAIL, z, block: 'minecraft:detector_rail' });
        continue;
      }
      const isPowerPost = (x - trackStartX) % POWERED_RAIL_INTERVAL === 0;
      blocks.push({
        x, y: Y_SUPPORT, z,
        block: isPowerPost ? 'minecraft:redstone_block' : 'minecraft:smooth_stone',
      });
      blocks.push({ x, y: Y_RAIL, z, block: 'minecraft:powered_rail[powered=true]' });
    }
    longestRow = Math.max(longestRow, trackEndX - trackStartX + 1);

    // Cart spawns.
    for (const cs of cartSpawnsForRow) {
      carts.push({
        x: cs.x,                       // fractional X — emit as cs.x + 0.5 in mcfunction
        y: Y_RAIL,
        z,
        motion: [CART_BLOCKS_PER_TICK, 0, 0],
        fireGameTick: cs.t,
      });
    }

    z += ROW_Z_SPACING;
  }

  // 4) Shift everything to start at X = 0 (so the contraption is in the +X half-space).
  const allXs = [
    ...blocks.map((b) => b.x),
    ...carts.map((c) => Math.floor(c.x)),
  ];
  const minX = allXs.length ? Math.min(...allXs) : 0;
  const shift = minX < 0 ? -minX : 0;
  for (const b of blocks) b.x += shift;
  for (const c of carts) c.x += shift;

  // 5) Single launch command block. Place it at (−2, 0, −2) relative to origin (behind/beside contraption).
  const launch = { x: 0, y: 0, z: -3 };

  // Compute song duration for stats.
  const songEndTick = song.lengthBars * song.beatsPerBar * song.ticksPerBeat;
  const songEndSec = editorTickToSeconds(songEndTick, song.tempoBpm, song.ticksPerBeat);

  return {
    size: {
      x: longestRow,
      y: 3,
      z: Math.max(1, z),
    },
    blocks,
    carts,
    launch,
    stats: {
      rows: groups.size,
      subRows: subRows.length,
      totalCarts: carts.length,
      durationSec: songEndSec,
      longestRowBlocks: longestRow,
    },
    warnings,
  };
}
