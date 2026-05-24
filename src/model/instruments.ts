export type InstrumentId =
  | 'harp'
  | 'bass'
  | 'basedrum'
  | 'snare'
  | 'hat'
  | 'guitar'
  | 'flute'
  | 'bell'
  | 'chime'
  | 'xylophone'
  | 'iron_xylophone'
  | 'cow_bell'
  | 'didgeridoo'
  | 'bit'
  | 'banjo'
  | 'pling';

export type Instrument = {
  id: InstrumentId;
  displayName: string;
  /** MIDI note number of pitch 0 for this instrument's 25-note range. */
  baseMidi: number;
  /** Block placed *under* the noteblock to select this instrument (Minecraft block id without namespace). */
  blockBelow: string;
  /** UI color (hex). */
  color: string;
};

// MIDI numbers: F#3 = 54, F#5 = 78. So harp/default = baseMidi 54.
// Bass: 2 octaves below default. Bell/Chime/Xylophone: 2 octaves above. Flute/CowBell: 1 above. Guitar: 1 below.
// (Per Minecraft Wiki — Note Block.)
export const INSTRUMENTS: readonly Instrument[] = [
  { id: 'harp',           displayName: 'Harp',           baseMidi: 54, blockBelow: 'dirt',          color: '#7dd3fc' },
  { id: 'bass',           displayName: 'Bass',           baseMidi: 30, blockBelow: 'oak_planks',    color: '#a78bfa' },
  { id: 'basedrum',       displayName: 'Bass Drum',      baseMidi: 54, blockBelow: 'stone',         color: '#94a3b8' },
  { id: 'snare',          displayName: 'Snare',          baseMidi: 54, blockBelow: 'sand',          color: '#fde68a' },
  { id: 'hat',            displayName: 'Click / Hat',    baseMidi: 54, blockBelow: 'glass',         color: '#67e8f9' },
  { id: 'guitar',         displayName: 'Guitar',         baseMidi: 42, blockBelow: 'white_wool',    color: '#fb923c' },
  { id: 'flute',          displayName: 'Flute',          baseMidi: 66, blockBelow: 'clay',          color: '#f0abfc' },
  { id: 'bell',           displayName: 'Bell',           baseMidi: 78, blockBelow: 'gold_block',    color: '#facc15' },
  { id: 'chime',          displayName: 'Chime',          baseMidi: 78, blockBelow: 'packed_ice',    color: '#bae6fd' },
  { id: 'xylophone',      displayName: 'Xylophone',      baseMidi: 78, blockBelow: 'bone_block',    color: '#fef3c7' },
  { id: 'iron_xylophone', displayName: 'Iron Xylophone', baseMidi: 54, blockBelow: 'iron_block',    color: '#e2e8f0' },
  { id: 'cow_bell',       displayName: 'Cow Bell',       baseMidi: 66, blockBelow: 'soul_sand',     color: '#d4a373' },
  { id: 'didgeridoo',     displayName: 'Didgeridoo',     baseMidi: 30, blockBelow: 'pumpkin',       color: '#ea580c' },
  { id: 'bit',            displayName: 'Bit',            baseMidi: 54, blockBelow: 'emerald_block', color: '#34d399' },
  { id: 'banjo',          displayName: 'Banjo',          baseMidi: 54, blockBelow: 'hay_block',     color: '#fbbf24' },
  { id: 'pling',          displayName: 'Pling',          baseMidi: 54, blockBelow: 'glowstone',     color: '#fef08a' },
];

export const INSTRUMENT_BY_ID: Record<InstrumentId, Instrument> = Object.fromEntries(
  INSTRUMENTS.map((i) => [i.id, i]),
) as Record<InstrumentId, Instrument>;

export const PITCH_COUNT = 25; // each instrument: 25 noteblock pitches (0..24)

/** Standard pitch-class names. */
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToName(midi: number): string {
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

export function pitchToName(instrument: InstrumentId, pitch: number): string {
  return midiToName(INSTRUMENT_BY_ID[instrument].baseMidi + pitch);
}
