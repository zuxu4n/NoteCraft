import type { Song } from '../model/song';
import { editorTickToSeconds } from '../model/timing';
import { SampleBank } from './SampleBank';

const TAIL_SEC = 2.0;

export async function renderWav(song: Song): Promise<Blob> {
  const sampleRate = 44100;
  const songEndTick = song.lengthBars * song.beatsPerBar * song.ticksPerBeat;
  const durationSec = editorTickToSeconds(songEndTick, song.tempoBpm, song.ticksPerBeat) + TAIL_SEC;
  const length = Math.ceil(durationSec * sampleRate);

  const offline = new OfflineAudioContext(2, length, sampleRate);
  const offlineBank = new SampleBank(offline);
  // We need samples decoded in the offline context too. Trigger load so any real
  // .ogg files are fetched; missing ones synthesize at access time.
  await offlineBank.load();

  const anySoloed = song.tracks.some((t) => t.soloed);
  const audible = new Set<string>();
  for (const t of song.tracks) {
    if (anySoloed ? t.soloed : !t.muted) audible.add(t.instrument);
  }

  for (const note of song.notes) {
    if (!audible.has(note.instrument)) continue;
    const when = editorTickToSeconds(note.startTick, song.tempoBpm, song.ticksPerBeat);
    const { buffer, rate } = offlineBank.get(note.instrument, note.pitch);
    const src = offline.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.connect(offline.destination);
    src.start(when);
  }

  const rendered = await offline.startRendering();
  return encodeWav(rendered);
}

/** 16-bit PCM little-endian WAV. */
function encodeWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numSamples = buffer.length;
  const blockAlign = numChannels * 2;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const headerSize = 44;
  const totalSize = headerSize + dataSize;

  const out = new ArrayBuffer(totalSize);
  const view = new DataView(out);
  let p = 0;

  const writeStr = (s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(p++, s.charCodeAt(i)); };
  const writeU32 = (n: number) => { view.setUint32(p, n, true); p += 4; };
  const writeU16 = (n: number) => { view.setUint16(p, n, true); p += 2; };

  writeStr('RIFF');
  writeU32(totalSize - 8);
  writeStr('WAVE');
  writeStr('fmt ');
  writeU32(16);
  writeU16(1);                 // PCM
  writeU16(numChannels);
  writeU32(sampleRate);
  writeU32(byteRate);
  writeU16(blockAlign);
  writeU16(16);                // bits per sample
  writeStr('data');
  writeU32(dataSize);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) channels.push(buffer.getChannelData(c));

  for (let i = 0; i < numSamples; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(p, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      p += 2;
    }
  }

  return new Blob([out], { type: 'audio/wav' });
}
