import { useEffect, useRef, useState } from 'react';
import { useStore } from './state/store';
import { PianoRoll } from './editor/PianoRoll';
import { ChannelRack } from './editor/ChannelRack';
import { Toolbar } from './editor/Toolbar';
import { Player } from './audio/Player';
import { SampleBank } from './audio/SampleBank';

export function App() {
  const [player, setPlayer] = useState<Player | null>(null);
  const [bankReady, setBankReady] = useState(false);
  const playerRef = useRef<Player | null>(null);

  const song = useStore((s) => s.song);
  const transport = useStore((s) => s.transport);
  const play = useStore((s) => s.play);
  const pause = useStore((s) => s.pause);
  const stop = useStore((s) => s.stop);
  const seek = useStore((s) => s.seek);

  // Init audio on first user gesture.
  useEffect(() => {
    const init = async () => {
      const ctx = new AudioContext();
      const bank = new SampleBank(ctx);
      await bank.load();
      setBankReady(true);
      const p = new Player(ctx, bank);
      p.setCallbacks({
        onPositionChange: (t) => useStore.getState().seek(t),
        onEnded: () => useStore.getState().stop(),
      });
      setPlayer(p);
      playerRef.current = p;
    };
    const handler = () => {
      window.removeEventListener('pointerdown', handler);
      window.removeEventListener('keydown', handler);
      void init();
    };
    window.addEventListener('pointerdown', handler, { once: true });
    window.addEventListener('keydown', handler, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handler);
      window.removeEventListener('keydown', handler);
    };
  }, []);

  // Drive transport.
  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    if (transport.playing) {
      p.start(song, transport.positionTick);
    } else {
      p.stop();
    }
    // we only want to react to play/pause toggles, not every position update
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transport.playing]);

  // Restart playback when song body changes during play (so new notes are heard).
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !transport.playing) return;
    p.start(song, useStore.getState().transport.positionTick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song.notes, song.tempoBpm, song.tracks]);

  // Spacebar = play/pause.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        const st = useStore.getState();
        if (st.transport.playing) pause();
        else play();
      } else if (e.key === 'Home') {
        seek(0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pause, play, seek]);

  return (
    <div className="flex h-full w-full flex-col">
      <Toolbar
        onTogglePlay={() => (transport.playing ? pause() : play())}
        onStop={stop}
      />
      <div className="flex flex-1 overflow-hidden">
        <ChannelRack />
        <div className="flex-1">
          <PianoRoll player={player} />
        </div>
      </div>
      {!bankReady && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <div className="rounded bg-black/70 px-3 py-1 text-xs text-white/80">
            Click or press a key to enable audio
          </div>
        </div>
      )}
    </div>
  );
}
