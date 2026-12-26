import { useEffect, useRef, useState } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import { drawOak } from "./drawOak";
import { leafPositions } from "./contributors";
import ContributorAvatar from "./ContributorAvatar";

function Landscape() {
  const canvas = useRef(null);
  useEffect(() => {
    const paint = () => drawOak(canvas.current, document.documentElement.dataset.theme === "night");
    paint();
    window.addEventListener("valley-theme", paint);
    return () => window.removeEventListener("valley-theme", paint);
  }, []);
  return <canvas ref={canvas} width="420" height="255" aria-hidden="true" />;
}

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.5;
const ZOOM_EPSILON = 1e-6;

export default function OakViewport({ leaves, compact, grid, selected, onSelect, onPreview }) {
  const box = useRef(null);
  const plane = useRef(null);
  const pointers = useRef(new Map());
  const moved = useRef(false);
  const pan = useRef({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const positions = leafPositions(leaves.length, compact, grid);

  function translate(x, y) {
    pan.current = { x, y };
    plane.current.style.translate = x + "px " + y + "px";
  }
  function fit() {
    setZoom(1);
    translate(0, 0);
  }
  function scale(delta) {
    setZoom(z => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z * delta)));
  }
  const atMinZoom = zoom <= MIN_ZOOM + ZOOM_EPSILON;
  const atMaxZoom = zoom >= MAX_ZOOM - ZOOM_EPSILON;
  useEffect(() => {
    const element = box.current;
    function wheel(event) {
      // Avoid trapping normal page scrolling while passing the tree.
      if (!element.contains(document.activeElement) && !event.ctrlKey) return;
      event.preventDefault();
      scale(event.deltaY < 0 ? 1.1 : 1 / 1.1);
    }
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, []);

  function start(e) {
    if (e.button !== 0) return;
    if (!pointers.current.size) moved.current = false;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.target.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const points = pointers.current;
    const last = points.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    if (!moved.current && Math.hypot(dx, dy) < 4) return;
    moved.current = true;
    if (points.size === 2) {
      const other = [...points.values()].find(p => p !== last);
      const distance = Math.hypot(last.x - other.x, last.y - other.y);
      if (distance > 0) scale(Math.hypot(e.clientX - other.x, e.clientY - other.y) / distance);
    } else {
      const maxX = box.current.clientWidth * zoom * 0.45;
      const maxY = box.current.clientHeight * zoom * 0.45;
      translate(Math.max(-maxX, Math.min(maxX, pan.current.x + dx)),
        Math.max(-maxY, Math.min(maxY, pan.current.y + dy)));
    }
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  return (
    <div className="min-w-0">
      <div ref={box} className="oak-window" tabIndex={0} role="group"
        aria-label="Contribution tree. Drag to pan, pinch or focus and scroll to zoom."
        onPointerDown={start} onPointerMove={move}
        onLostPointerCapture={e => pointers.current.delete(e.pointerId)}
        onPointerCancel={e => pointers.current.delete(e.pointerId)}
        onPointerLeave={() => onPreview(null)}>
        <div ref={plane} className="oak-plane" style={{ scale: zoom }}>
          <Landscape />
          {leaves.map((p, i) => (
            <button key={p.id} className="oak-leaf" style={positions[i]}
              aria-label={p.name + " " + p.leaf + " @" + p.github} aria-pressed={selected === p}
              title={p.name + " · @" + p.github}
              onPointerEnter={e => { if (e.pointerType === "mouse" && !e.buttons) onPreview(p); }}
              onPointerLeave={() => onPreview(null)}
              onFocus={e => { if (e.currentTarget.matches(":focus-visible")) fit(); }}
              onClick={e => { if (!e.detail || !moved.current) onSelect(p); }}>
              <ContributorAvatar person={p} />
            </button>
          ))}
        </div>
      </div>
      <div className="oak-tools flex-wrap border-t border-hairline p-2 justify-between">
        <span className="text-xs text-subtle px-2 hidden sm:inline">Drag to pan · Pinch to zoom</span>
        <div className="oak-tools ml-auto">
          <button
            type="button"
            onClick={() => scale(1 / 1.2)}
            disabled={atMinZoom}
            aria-label="Zoom out canopy"
            className="disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Minus size={16} />
          </button>
          <span className="font-mono text-xs w-12 text-center">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => scale(1.2)}
            disabled={atMaxZoom}
            aria-label="Zoom in canopy"
            className="disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Plus size={16} />
          </button>
          <button type="button" onClick={fit} aria-label="Fit tree to viewport" title="Re-center View"><Maximize2 size={15} /> Fit</button>
        </div>
      </div>
    </div>
  );
}
