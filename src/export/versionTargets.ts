/**
 * Java Edition datapack format / folder-name table.
 * Sources: https://minecraft.wiki/w/Pack_format
 *
 * Important: at 1.21 the function directory was renamed from "functions" (plural)
 * to "function" (singular). Same for loot_table/recipe/etc.
 */
export type VersionTarget = {
  version: string;
  packFormat: number;
  /** name of the per-namespace directory containing .mcfunction files */
  functionsDir: 'functions' | 'function';
};

export const SUPPORTED_VERSIONS: readonly VersionTarget[] = [
  { version: '1.20',     packFormat: 15, functionsDir: 'functions' },
  { version: '1.20.2',   packFormat: 18, functionsDir: 'functions' },
  { version: '1.20.4',   packFormat: 26, functionsDir: 'functions' },
  { version: '1.20.5',   packFormat: 41, functionsDir: 'functions' },
  { version: '1.20.6',   packFormat: 41, functionsDir: 'functions' },
  { version: '1.21',     packFormat: 48, functionsDir: 'function' },
  { version: '1.21.2',   packFormat: 57, functionsDir: 'function' },
  { version: '1.21.4',   packFormat: 61, functionsDir: 'function' },
];

export function findVersionTarget(version: string): VersionTarget {
  return SUPPORTED_VERSIONS.find((v) => v.version === version) ?? SUPPORTED_VERSIONS[SUPPORTED_VERSIONS.length - 1];
}
