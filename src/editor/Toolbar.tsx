import { useState } from 'react';
import { useStore } from '../state/store';
import { downloadProjectFile, openProjectFile } from '../state/projectFile';
import { SUPPORTED_VERSIONS } from '../export/versionTargets';
import { renderWav } from '../audio/renderWav';
import { buildDatapackZip } from '../export/datapack';

type Props = {
  onTogglePlay: () => void;
  onStop: () => void;
};

export function Toolbar({ onTogglePlay, onStop }: Props) {
  const song = useStore((s) => s.song);
  const setSong = useStore((s) => s.setSong);
  const setTempo = useStore((s) => s.setTempo);
  const setLengthBars = useStore((s) => s.setLengthBars);
  const setSongName = useStore((s) => s.setSongName);
  const snap = useStore((s) => s.settings.snapDivisor);
  const setSnap = useStore((s) => s.setSnap);
  const mcVersion = useStore((s) => s.settings.mcVersion);
  const setMcVersion = useStore((s) => s.setMcVersion);
  const playing = useStore((s) => s.transport.playing);

  const [exportingWav, setExportingWav] = useState(false);
  const [exportingPack, setExportingPack] = useState(false);

  const onExportWav = async () => {
    setExportingWav(true);
    try {
      const blob = await renderWav(song);
      triggerDownload(blob, `${slug(song.name)}.wav`);
    } finally {
      setExportingWav(false);
    }
  };

  const onExportPack = async () => {
    setExportingPack(true);
    try {
      const zip = buildDatapackZip(song, mcVersion);
      triggerDownload(zip, `${slug(song.name)}-mc${mcVersion}.zip`);
    } finally {
      setExportingPack(false);
    }
  };

  const onOpen = async () => {
    const loaded = await openProjectFile();
    if (loaded) setSong(loaded);
  };

  return (
    <div className="flex items-center gap-2 border-b border-black/40 bg-panel px-3 py-2">
      <button
        onClick={onTogglePlay}
        className="flex h-9 w-9 items-center justify-center rounded bg-accent text-black hover:bg-orange-400"
        title={playing ? 'Pause (Space)' : 'Play (Space)'}
      >
        {playing ? '⏸' : '▶'}
      </button>
      <button
        onClick={onStop}
        className="flex h-9 w-9 items-center justify-center rounded bg-panel2 hover:bg-panel3"
        title="Stop"
      >
        ⏹
      </button>

      <Sep />

      <Field label="Song">
        <input
          className="w-44 rounded bg-panel2 px-2 py-1 text-sm"
          value={song.name}
          onChange={(e) => setSongName(e.target.value)}
        />
      </Field>

      <Field label="BPM">
        <input
          type="number"
          min={20}
          max={400}
          className="w-16 rounded bg-panel2 px-2 py-1 text-sm"
          value={song.tempoBpm}
          onChange={(e) => setTempo(Number(e.target.value) || 120)}
        />
      </Field>

      <Field label="Bars">
        <input
          type="number"
          min={1}
          max={256}
          className="w-16 rounded bg-panel2 px-2 py-1 text-sm"
          value={song.lengthBars}
          onChange={(e) => setLengthBars(Number(e.target.value) || 8)}
        />
      </Field>

      <Field label="Snap">
        <select
          className="rounded bg-panel2 px-2 py-1 text-sm"
          value={snap}
          onChange={(e) => setSnap(Number(e.target.value))}
        >
          <option value={1}>1/4</option>
          <option value={2}>1/8</option>
          <option value={4}>1/16</option>
          <option value={8}>1/32</option>
        </select>
      </Field>

      <div className="ml-auto flex items-center gap-2">
        <button onClick={onOpen} className="rounded bg-panel2 px-3 py-1.5 text-sm hover:bg-panel3">Open</button>
        <button onClick={() => downloadProjectFile(song)} className="rounded bg-panel2 px-3 py-1.5 text-sm hover:bg-panel3">Save</button>
        <Sep />
        <button
          onClick={onExportWav}
          disabled={exportingWav}
          className="rounded bg-panel2 px-3 py-1.5 text-sm hover:bg-panel3 disabled:opacity-50"
        >
          {exportingWav ? 'Rendering…' : 'Export WAV'}
        </button>
        <Field label="MC">
          <select
            className="rounded bg-panel2 px-2 py-1 text-sm"
            value={mcVersion}
            onChange={(e) => setMcVersion(e.target.value)}
          >
            {SUPPORTED_VERSIONS.map((v) => (
              <option key={v.version} value={v.version}>{v.version}</option>
            ))}
          </select>
        </Field>
        <button
          onClick={onExportPack}
          disabled={exportingPack}
          className="rounded bg-accent px-3 py-1.5 text-sm font-semibold text-black hover:bg-orange-400 disabled:opacity-50"
        >
          {exportingPack ? 'Building…' : 'Export Datapack'}
        </button>
      </div>
    </div>
  );
}

function Sep() {
  return <div className="mx-1 h-6 w-px bg-black/60" />;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center gap-2 text-xs text-white/60">
      <span>{label}</span>
      {children}
    </label>
  );
}

function triggerDownload(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function slug(s: string) {
  return s.replace(/[^a-z0-9_\-]+/gi, '_').slice(0, 60) || 'mcmusic';
}
