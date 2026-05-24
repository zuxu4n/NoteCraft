import type { Song } from '../model/song';

export function downloadProjectFile(song: Song) {
  const blob = new Blob([JSON.stringify(song, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeFilename(song.name || 'mcmusic-project')}.mcmusic.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function openProjectFile(): Promise<Song | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,.mcmusic.json,application/json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (parsed?.version === 1) resolve(parsed as Song);
        else resolve(null);
      } catch {
        resolve(null);
      }
    };
    input.click();
  });
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-z0-9_\-]+/gi, '_').slice(0, 64) || 'mcmusic-project';
}
