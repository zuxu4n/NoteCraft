import { INSTRUMENT_BY_ID, INSTRUMENTS, type InstrumentId, PITCH_COUNT } from '../model/instruments';

export type SampleHit = { buffer: AudioBuffer; rate: number };

/**
 * Lookup priority for each (instrument, pitch):
 *   1. /samples/{instrument}/{pitch}.ogg|wav  — authentic per-pitch sample (rate=1)
 *   2. /samples/{instrument}.ogg|wav          — single sample for the whole instrument,
 *                                                pitch-shifted via playbackRate. Assumed
 *                                                to be recorded at the *middle* pitch of
 *                                                the instrument's 25-note range (pitch 12).
 *   3. synthetic fallback                     — oscillator-rendered tone, so the app is
 *                                                always audible while sample files are missing.
 *
 * The "tuned at pitch 12" convention matches how Minecraft's per-instrument samples are
 * recorded at a center reference pitch; assets like iron_xylophone.ogg from the game can be
 * used directly under (2) and will sound correct across all 25 pitches.
 */
export class SampleBank {
  private perPitch = new Map<InstrumentId, (AudioBuffer | undefined)[]>();
  private wholeInstrument = new Map<InstrumentId, AudioBuffer | undefined>();
  private synthetic = new Map<InstrumentId, (AudioBuffer | undefined)[]>();
  private loaded = false;
  private loading: Promise<void> | null = null;

  /** Reference pitch (0..24) the single-sample file is assumed to be tuned to. */
  private static readonly SINGLE_SAMPLE_REF_PITCH = 12;

  constructor(private ctx: BaseAudioContext) {}

  isReady(): boolean {
    return this.loaded;
  }

  async load(): Promise<void> {
    if (this.loaded) return;
    if (this.loading) return this.loading;
    this.loading = (async () => {
      await Promise.all(
        INSTRUMENTS.map(async (inst) => {
          // Pass 1: try the per-pitch directory.
          const perPitchArr: (AudioBuffer | undefined)[] = new Array(PITCH_COUNT);
          await Promise.all(
            Array.from({ length: PITCH_COUNT }, async (_, pitch) => {
              perPitchArr[pitch] =
                (await this.tryFetch(`/samples/${inst.id}/${pitch}.ogg`)) ??
                (await this.tryFetch(`/samples/${inst.id}/${pitch}.wav`));
            }),
          );
          this.perPitch.set(inst.id, perPitchArr);

          // Pass 2: if any pitches missing, try the single-file fallback.
          if (perPitchArr.some((b) => !b)) {
            const single =
              (await this.tryFetch(`/samples/${inst.id}.ogg`)) ??
              (await this.tryFetch(`/samples/${inst.id}.wav`));
            this.wholeInstrument.set(inst.id, single);
          }
        }),
      );
      this.loaded = true;
    })();
    return this.loading;
  }

  private async tryFetch(url: string): Promise<AudioBuffer | undefined> {
    try {
      const res = await fetch(url);
      if (!res.ok) return undefined;
      const data = await res.arrayBuffer();
      return await this.ctx.decodeAudioData(data);
    } catch {
      return undefined;
    }
  }

  get(instrument: InstrumentId, pitch: number): SampleHit {
    const real = this.perPitch.get(instrument)?.[pitch];
    if (real) return { buffer: real, rate: 1 };

    const single = this.wholeInstrument.get(instrument);
    if (single) {
      const semitones = pitch - SampleBank.SINGLE_SAMPLE_REF_PITCH;
      return { buffer: single, rate: Math.pow(2, semitones / 12) };
    }

    let synthArr = this.synthetic.get(instrument);
    if (!synthArr) {
      synthArr = new Array(PITCH_COUNT);
      this.synthetic.set(instrument, synthArr);
    }
    if (!synthArr[pitch]) {
      synthArr[pitch] = synthesizeNote(this.ctx, instrument, pitch);
    }
    return { buffer: synthArr[pitch]!, rate: 1 };
  }
}

function synthesizeNote(ctx: BaseAudioContext, instrument: InstrumentId, pitch: number): AudioBuffer {
  const midi = INSTRUMENT_BY_ID[instrument].baseMidi + pitch;
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const sampleRate = ctx.sampleRate;
  const duration = isPercussion(instrument) ? 0.15 : 1.0;
  const len = Math.floor(sampleRate * duration);
  const buf = ctx.createBuffer(1, len, sampleRate);
  const data = buf.getChannelData(0);

  const decay = isPercussion(instrument) ? 30 : 3.0;
  const harmonicMix = harmonicProfile(instrument);
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const env = Math.exp(-t * decay);
    let s = 0;
    for (let h = 0; h < harmonicMix.length; h++) {
      s += harmonicMix[h] * Math.sin(2 * Math.PI * freq * (h + 1) * t);
    }
    if (isPercussion(instrument)) {
      s += (Math.random() * 2 - 1) * 0.4 * env;
    }
    data[i] = s * env * 0.25;
  }
  return buf;
}

function isPercussion(id: InstrumentId): boolean {
  return id === 'snare' || id === 'basedrum' || id === 'hat';
}

function harmonicProfile(id: InstrumentId): number[] {
  switch (id) {
    case 'bass':           return [1.0, 0.3, 0.1];
    case 'bell':           return [1.0, 0.6, 0.5, 0.4, 0.3];
    case 'chime':          return [1.0, 0.4, 0.3, 0.2];
    case 'xylophone':
    case 'iron_xylophone': return [1.0, 0.5, 0.2];
    case 'flute':          return [1.0, 0.15, 0.05];
    case 'guitar':         return [1.0, 0.5, 0.3, 0.2];
    case 'banjo':          return [1.0, 0.7, 0.5, 0.3];
    case 'didgeridoo':     return [1.0, 0.4, 0.3, 0.2, 0.1];
    case 'snare':
    case 'basedrum':
    case 'hat':            return [0.3];
    default:               return [1.0, 0.3, 0.1];
  }
}
