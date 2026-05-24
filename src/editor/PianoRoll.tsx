import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../state/store';
import { drawPianoRoll, KEYBOARD_WIDTH } from './pianoRollRender';
import { hitTest, snapTick } from './pianoRollInput';
import { PITCH_COUNT } from '../model/instruments';
import { songLengthTicks } from '../model/song';
import { Player } from '../audio/Player';

type DragState =
  | null
  | { kind: 'paint'; noteId: string; originTick: number }
  | { kind: 'move'; ids: string[]; startMouseTick: number; startMousePitch: number; lastDeltaTick: number; lastDeltaPitch: number }
  | { kind: 'resize'; id: string; startTick: number; startLength: number }
  | { kind: 'marquee'; startX: number; startY: number; endX: number; endY: number }
  | { kind: 'pan'; startX: number; startY: number; startScrollX: number; startScrollY: number }
  | { kind: 'seek' };

export function PianoRoll({ player }: { player: Player | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const song = useStore((s) => s.song);
  const settings = useStore((s) => s.settings);
  const view = useStore((s) => s.view);
  const positionTick = useStore((s) => s.transport.positionTick);
  const selection = useStore((s) => s.selection);

  const addNote = useStore((s) => s.addNote);
  const removeNotes = useStore((s) => s.removeNotes);
  const moveNotes = useStore((s) => s.moveNotes);
  const resizeNote = useStore((s) => s.resizeNote);
  const select = useStore((s) => s.select);
  const clearSelection = useStore((s) => s.clearSelection);
  const seek = useStore((s) => s.seek);
  const setScroll = useStore((s) => s.setScroll);
  const setZoom = useStore((s) => s.setZoom);

  const [drag, setDrag] = useState<DragState>(null);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  // Draw on any state change.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawPianoRoll({
      canvas,
      song,
      activeInstrumentIndex: settings.activeTrackIndex,
      scrollX: view.scrollX,
      scrollY: view.scrollY,
      zoomX: settings.zoomX,
      zoomY: settings.zoomY,
      snapDivisor: settings.snapDivisor,
      positionTick,
      selectedIds: selection,
      keyboardWidth: KEYBOARD_WIDTH,
    });
  }, [song, settings, view, positionTick, selection]);

  // Redraw on resize.
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const ro = new ResizeObserver(() => {
      const canvas = canvasRef.current;
      if (canvas) {
        drawPianoRoll({
          canvas,
          song,
          activeInstrumentIndex: settings.activeTrackIndex,
          scrollX: view.scrollX,
          scrollY: view.scrollY,
          zoomX: settings.zoomX,
          zoomY: settings.zoomY,
          snapDivisor: settings.snapDivisor,
          positionTick,
          selectedIds: selection,
          keyboardWidth: KEYBOARD_WIDTH,
        });
      }
    });
    ro.observe(wrapper);
    return () => ro.disconnect();
  }, [song, settings, view, positionTick, selection]);

  const viewMetrics = useMemo(
    () => ({ scrollX: view.scrollX, scrollY: view.scrollY, zoomX: settings.zoomX, zoomY: settings.zoomY }),
    [view.scrollX, view.scrollY, settings.zoomX, settings.zoomY],
  );

  const onMouseDown = (e: React.MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const hit = hitTest(song, settings.activeTrackIndex, viewMetrics, px, py);
    const activeInstrument = song.tracks[settings.activeTrackIndex]?.instrument;
    if (!activeInstrument) return;

    if (e.button === 1) {
      // Middle click = pan.
      setDrag({ kind: 'pan', startX: e.clientX, startY: e.clientY, startScrollX: view.scrollX, startScrollY: view.scrollY });
      return;
    }

    if (hit.kind === 'header') {
      seek(Math.max(0, hit.tick));
      setDrag({ kind: 'seek' });
      return;
    }
    if (hit.kind === 'keyboard') {
      player?.preview({ instrument: activeInstrument, pitch: hit.pitch });
      return;
    }

    if (e.button === 2) {
      // Right-click delete on note, or open empty area menu (just delete here).
      if (hit.kind === 'note') {
        removeNotes([hit.note.id]);
      }
      return;
    }

    if (hit.kind === 'note') {
      const ids = selection.has(hit.note.id) ? Array.from(selection) : [hit.note.id];
      if (!selection.has(hit.note.id)) select([hit.note.id], e.shiftKey);
      if (hit.zone === 'resize') {
        setDrag({ kind: 'resize', id: hit.note.id, startTick: hit.note.startTick, startLength: hit.note.lengthTicks });
      } else {
        const mouseTick = (px - KEYBOARD_WIDTH + view.scrollX) / settings.zoomX;
        const mousePitch = PITCH_COUNT - 1 - Math.floor((py - 28 + view.scrollY) / settings.zoomY);
        setDrag({ kind: 'move', ids, startMouseTick: mouseTick, startMousePitch: mousePitch, lastDeltaTick: 0, lastDeltaPitch: 0 });
      }
      return;
    }

    if (hit.kind === 'empty') {
      if (e.shiftKey) {
        setDrag({ kind: 'marquee', startX: px, startY: py, endX: px, endY: py });
        return;
      }
      const tick = snapTick(Math.max(0, hit.tick), song.ticksPerBeat, settings.snapDivisor);
      const length = song.ticksPerBeat / settings.snapDivisor;
      const id = addNote({
        instrument: activeInstrument,
        pitch: hit.pitch,
        startTick: tick,
        lengthTicks: length,
      });
      player?.preview({ instrument: activeInstrument, pitch: hit.pitch });
      select([id]);
      setDrag({ kind: 'paint', noteId: id, originTick: tick });
    }
  };

  const onMouseMove = (e: React.MouseEvent) => {
    if (!drag) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (drag.kind === 'pan') {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      setScroll(Math.max(0, drag.startScrollX - dx), Math.max(0, drag.startScrollY - dy));
      return;
    }
    if (drag.kind === 'seek') {
      const tick = (px - KEYBOARD_WIDTH + view.scrollX) / settings.zoomX;
      seek(Math.max(0, tick));
      return;
    }
    if (drag.kind === 'paint') {
      const tick = (px - KEYBOARD_WIDTH + view.scrollX) / settings.zoomX;
      const length = Math.max(1, snapTick(tick - drag.originTick, song.ticksPerBeat, settings.snapDivisor));
      resizeNote(drag.noteId, length);
      return;
    }
    if (drag.kind === 'resize') {
      const tick = (px - KEYBOARD_WIDTH + view.scrollX) / settings.zoomX;
      const length = Math.max(1, snapTick(tick - drag.startTick, song.ticksPerBeat, settings.snapDivisor));
      resizeNote(drag.id, length);
      return;
    }
    if (drag.kind === 'move') {
      const mouseTick = (px - KEYBOARD_WIDTH + view.scrollX) / settings.zoomX;
      const mousePitch = PITCH_COUNT - 1 - Math.floor((py - 28 + view.scrollY) / settings.zoomY);
      const snappedDelta = snapTick(mouseTick - drag.startMouseTick, song.ticksPerBeat, settings.snapDivisor);
      const pitchDelta = mousePitch - drag.startMousePitch;
      const ddt = snappedDelta - drag.lastDeltaTick;
      const ddp = pitchDelta - drag.lastDeltaPitch;
      if (ddt !== 0 || ddp !== 0) {
        moveNotes(drag.ids, ddt, ddp);
        setDrag({ ...drag, lastDeltaTick: snappedDelta, lastDeltaPitch: pitchDelta });
      }
      return;
    }
    if (drag.kind === 'marquee') {
      setDrag({ ...drag, endX: px, endY: py });
      const x = Math.min(drag.startX, px);
      const y = Math.min(drag.startY, py);
      const w = Math.abs(px - drag.startX);
      const h = Math.abs(py - drag.startY);
      setMarquee({ x, y, w, h });
    }
  };

  const onMouseUp = () => {
    if (drag?.kind === 'marquee') {
      const activeInstrument = song.tracks[settings.activeTrackIndex]?.instrument;
      const xMin = Math.min(drag.startX, drag.endX);
      const xMax = Math.max(drag.startX, drag.endX);
      const yMin = Math.min(drag.startY, drag.endY);
      const yMax = Math.max(drag.startY, drag.endY);
      const matched: string[] = [];
      for (const n of song.notes) {
        if (n.instrument !== activeInstrument) continue;
        const x = KEYBOARD_WIDTH + n.startTick * settings.zoomX - view.scrollX;
        const y = 28 + (PITCH_COUNT - 1 - n.pitch) * settings.zoomY - view.scrollY;
        const w = Math.max(3, n.lengthTicks * settings.zoomX - 1);
        const h = settings.zoomY - 1;
        if (x < xMax && x + w > xMin && y < yMax && y + h > yMin) matched.push(n.id);
      }
      select(matched);
    }
    setDrag(null);
    setMarquee(null);
  };

  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  const onWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      setZoom(
        Math.max(2, Math.min(120, settings.zoomX * factor)),
        Math.max(8, Math.min(48, settings.zoomY * factor)),
      );
    } else if (e.shiftKey) {
      setScroll(Math.max(0, view.scrollX + e.deltaY), view.scrollY);
    } else {
      setScroll(view.scrollX + e.deltaX, Math.max(0, view.scrollY + e.deltaY));
    }
  };

  // Keyboard: delete, escape clears selection.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selection.size > 0) {
          removeNotes(Array.from(selection));
          e.preventDefault();
        }
      } else if (e.key === 'Escape') {
        clearSelection();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selection, removeNotes, clearSelection]);

  // Compute scrollable extents for visual scrollbars (informational only).
  const totalTicks = songLengthTicks(song);
  const totalWidth = totalTicks * settings.zoomX + KEYBOARD_WIDTH;
  const totalHeight = PITCH_COUNT * settings.zoomY + 28;

  return (
    <div
      ref={wrapperRef}
      className="relative h-full w-full overflow-hidden bg-panel"
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseUp}
      onContextMenu={onContextMenu}
      onWheel={onWheel}
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full no-select" />
      {marquee && (
        <div
          className="pointer-events-none absolute border border-accent/80 bg-accent/10"
          style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }}
        />
      )}
      {/* Hidden divs to inform browser of virtual size — not needed since we draw to canvas */}
      <div style={{ width: totalWidth, height: totalHeight, position: 'absolute', visibility: 'hidden' }} />
    </div>
  );
}
