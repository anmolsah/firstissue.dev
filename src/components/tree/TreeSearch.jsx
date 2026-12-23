import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";

const rowHeight = 54;
const visibleRows = 4;

export default function TreeSearch({ people, onChoose, focusSearch }) {
  const input = useRef(null);
  const list = useRef(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [first, setFirst] = useState(0);
  const term = query.trim().toLowerCase();
  const results = useMemo(() => term ? people.filter(p => p.keywords.includes(term)) : [], [term, people]);
  const expanded = open && !!term;

  useEffect(() => {
    if (focusSearch) input.current.focus();
  }, [focusSearch]);

  function close() {
    setOpen(false);
    setActive(-1);
    setFirst(0);
  }

  function choose(person) {
    close();
    onChoose(person);
  }

  function keyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && expanded) {
      event.preventDefault();
      close();
    }
    const n = results.length;
    if (!n) return;
    if (event.key === "Enter" && expanded && !event.repeat) {
      event.preventDefault();
      choose(results[Math.max(active, 0)]);
    }
    if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "ArrowDown" ? (active + 1) % n : (active <= 0 ? n - 1 : active - 1);
    setOpen(true);
    setActive(next);
    const start = Math.max(0, Math.min(next, Math.max(first, next - visibleRows + 1)));
    setFirst(start);
    if (list.current) list.current.scrollTop = start * rowHeight;
  }

  // The list may only just have opened via ArrowUp.
  useEffect(() => {
    if (expanded && list.current && active >= 0) {
      list.current.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
    }
  }, [expanded, active]);

  return (
    <div className="relative w-full sm:max-w-[340px]">
      <Search className="absolute top-3.5 left-3 text-muted" size={17} aria-hidden="true" />
      <input id="canvas-search-input" ref={input} role="combobox" aria-autocomplete="list"
        aria-label="Search contributor tree" aria-expanded={expanded}
        aria-controls={expanded ? "canvas-search-listbox" : undefined}
        aria-activedescendant={expanded && results[active] ? "canvas-search-option-" + results[active].id : undefined}
        placeholder="Find a name, @handle, leaf or PR"
        className="w-full bg-surface py-3 px-10 rounded-xl text-sm border border-line"
        autoComplete="off" value={query} onBlur={close} onKeyDown={keyDown} onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={e => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(-1);
          setFirst(0);
          if (list.current) list.current.scrollTop = 0;
        }} />
      {query && <button className="absolute top-1 right-1 p-2.5" aria-label="Clear contributor search"
        onClick={() => { setQuery(""); close(); input.current.focus(); }}><X size={17} /></button>}
      <span role="status" className="sr-only">{expanded && results.length + " matching contributors"}</span>
      {expanded && (
        <div id="canvas-search-listbox" ref={list} role="listbox" aria-label="Contributor search suggestions"
          className="absolute z-30 mt-2 w-full rounded-xl shadow-xl border border-line bg-surface overflow-y-auto overscroll-contain"
          style={{ maxHeight: rowHeight * visibleRows + 2 }}
          onMouseDown={e => e.preventDefault()}
          onScroll={e => {
            const start = Math.floor(e.currentTarget.scrollTop / rowHeight);
            setFirst(start);
            if (active < start || active > start + visibleRows) setActive(-1);
          }}>
          {!results.length && <p className="p-4 text-sm text-muted">No matching contributor.</p>}
          {/* Keep the browser scrollbar and keyboard order for every match,
              but mount only the visible suggestions and one extra row. */}
          <div style={{ height: results.length * rowHeight, paddingTop: first * rowHeight }}>
            {results.slice(first, first + visibleRows + 1).map((p, i) => (
              <button key={p.id} id={"canvas-search-option-" + p.id} role="option" tabIndex={-1}
                aria-selected={first + i === active} aria-posinset={first + i + 1} aria-setsize={results.length}
                style={{ height: rowHeight }} onClick={() => choose(p)}
                className="w-full text-left px-3 text-sm hover:bg-wash aria-selected:bg-wash">
                <span className="block font-semibold truncate">{p.name}</span>
                <span className="block text-xs text-subtle truncate">{p.leaf} · @{p.github}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
