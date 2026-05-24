import { zipSync, strToU8 } from 'fflate';
import type { Song } from '../model/song';
import { buildBlueprint } from './layout';
import { emitBuild, emitCleanup, emitPlay } from './mcfunction';
import { findVersionTarget } from './versionTargets';

const NAMESPACE = 'mcmusic';

export function buildDatapackZip(song: Song, version: string): Blob {
  const target = findVersionTarget(version);
  const bp = buildBlueprint(song);

  const buildFn = emitBuild(bp, NAMESPACE);
  const playFn = emitPlay(bp, NAMESPACE);
  const cleanupFn = emitCleanup(bp, NAMESPACE);

  const description = `MCMusic — "${song.name}" — generated for Minecraft Java ${version}`;
  const packMeta = JSON.stringify({
    pack: {
      pack_format: target.packFormat,
      description,
    },
  }, null, 2);

  const readme =
`MCMusic — "${song.name}"
Generated for Minecraft Java ${version} (pack_format ${target.packFormat}).

How to use:
  1. Drop this entire folder (or this .zip) into <your_world>/datapacks/
  2. In-game: /reload
  3. Stand where you want the contraption built (need a large flat area, ~${bp.stats.longestRowBlocks} × ${bp.stats.subRows * 2} blocks)
  4. /function ${NAMESPACE}:build
  5. Press the stone button on top of the spawned command block to play.
  6. When you're done: /function ${NAMESPACE}:cleanup

Stats:
  Unique sounds (rows): ${bp.stats.rows}
  Parallel rails (sub-rows): ${bp.stats.subRows}
  Minecarts: ${bp.stats.totalCarts}
  Duration: ${bp.stats.durationSec.toFixed(2)}s
  Track length: ${bp.stats.longestRowBlocks} blocks

${bp.warnings.length > 0 ? 'Warnings:\n  - ' + bp.warnings.join('\n  - ') + '\n' : ''}`;

  const fnDir = target.functionsDir; // 'function' on 1.21+, 'functions' before

  const files: Record<string, Uint8Array> = {
    'pack.mcmeta': strToU8(packMeta),
    'README.txt': strToU8(readme),
    [`data/${NAMESPACE}/${fnDir}/build.mcfunction`]: strToU8(buildFn),
    [`data/${NAMESPACE}/${fnDir}/play.mcfunction`]: strToU8(playFn),
    [`data/${NAMESPACE}/${fnDir}/cleanup.mcfunction`]: strToU8(cleanupFn),
  };

  const zipped = zipSync(files, { level: 6 });
  return new Blob([zipped], { type: 'application/zip' });
}
