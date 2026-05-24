import type { Blueprint } from './layout';

/**
 * Emit /setblock + /forceload lines that physically construct the contraption.
 * All coordinates are relative (~ ~ ~) to the player who runs `/function`.
 *
 * Order matters slightly: place all support blocks before rails so rails have
 * something to attach to. We emit a stable ordering: ascending y, then z, then x.
 */
export function emitBuild(bp: Blueprint, namespace: string): string {
  const lines: string[] = [];
  lines.push(`# ${namespace}:build — constructs the noteblock contraption`);
  lines.push('# Stand where you want the contraption to be built.');
  lines.push('');

  // Forceload the chunks so carts don't despawn when the player walks away.
  const minChunkX = -1;
  const maxChunkX = Math.ceil(bp.size.x / 16) + 1;
  const minChunkZ = -1;
  const maxChunkZ = Math.ceil(bp.size.z / 16) + 1;
  lines.push(`forceload add ~${minChunkX * 16} ~${minChunkZ * 16} ~${maxChunkX * 16} ~${maxChunkZ * 16}`);
  lines.push('');

  // Clear the volume first.
  lines.push(
    `fill ~-1 ~-1 ~-4 ~${bp.size.x + 1} ~${bp.size.y + 1} ~${bp.size.z + 1} minecraft:air`,
  );
  lines.push('');

  const sorted = [...bp.blocks].sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x);
  for (const b of sorted) {
    lines.push(`setblock ~${b.x} ~${b.y} ~${b.z} ${b.block}`);
  }

  // Launch button — a stone button on a stone block. The button runs the
  // play function via a connected command_block when pressed. We use a
  // command_block + button pair for the iconic one-button launch.
  lines.push('');
  lines.push(`# Launch pad: press the stone button to play`);
  lines.push(`setblock ~${bp.launch.x} ~${bp.launch.y - 1} ~${bp.launch.z} minecraft:stone`);
  lines.push(`setblock ~${bp.launch.x} ~${bp.launch.y} ~${bp.launch.z} minecraft:command_block{Command:"function ${namespace}:play"}`);
  lines.push(`setblock ~${bp.launch.x} ~${bp.launch.y + 1} ~${bp.launch.z} minecraft:stone_button[face=floor]`);
  lines.push('');
  lines.push(`tellraw @s {"text":"MCMusic contraption built. Press the stone button on top of the command block to play.","color":"gold"}`);
  return lines.join('\n') + '\n';
}

/**
 * Emit /summon lines for every cart. All summons execute in the same game tick
 * → simultaneous start. Motion is preset to skip the powered-rail ramp-up.
 */
export function emitPlay(bp: Blueprint, namespace: string): string {
  const lines: string[] = [];
  lines.push(`# ${namespace}:play — summons all minecarts simultaneously`);
  lines.push(`# Run this from the same spot where you ran ${namespace}:build.`);
  lines.push('');
  // Kill any leftover carts from a previous play.
  lines.push(`kill @e[type=minecraft:minecart,tag=mcmusic]`);
  lines.push('');
  for (const c of bp.carts) {
    // Offset by +0.5 so the cart sits on a rail tile center; y +0.0625 to avoid clipping.
    const cx = (c.x + 0.5).toFixed(4);
    const cy = (c.y + 0.0625).toFixed(4);
    const cz = (c.z + 0.5).toFixed(4);
    const mx = c.motion[0].toFixed(4);
    const my = c.motion[1].toFixed(4);
    const mz = c.motion[2].toFixed(4);
    lines.push(
      `summon minecraft:minecart ~${cx} ~${cy} ~${cz} {Motion:[${mx}d,${my}d,${mz}d],Tags:["mcmusic"]}`,
    );
  }
  return lines.join('\n') + '\n';
}

export function emitCleanup(bp: Blueprint, namespace: string): string {
  const lines: string[] = [];
  lines.push(`# ${namespace}:cleanup — removes the contraption`);
  lines.push(`kill @e[type=minecraft:minecart,tag=mcmusic]`);
  lines.push(
    `fill ~-1 ~-2 ~-4 ~${bp.size.x + 1} ~${bp.size.y + 1} ~${bp.size.z + 1} minecraft:air`,
  );
  return lines.join('\n') + '\n';
}
