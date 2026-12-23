import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, ExternalLink, Grid, Heart, Sprout, Trees, X } from "lucide-react";
import data from "../../data/contributors.json";
import { cohorts, prepareContributors, sizes } from "./contributors";
import TreeSearch from "./TreeSearch";
import OakViewport from "./OakViewport";
import "./pixelOak.css";

const people = prepareContributors(data);
const compactQuery = "(max-width: 639px)";

function Portrait({ person, preview }) {
  const src = person.avatar || "https://github.com/" + person.github + ".png";
  const sized = /^https:\/\/(github\.com|avatars\.githubusercontent\.com)\//.test(src)
    ? src.split("?")[0] + "?size=120" : src;
  return (
    <span className="oak-portrait">
      {person.initials}
      {!preview && <img key={sized} src={sized} alt="" width="60" height="60"
        loading="lazy" decoding="async" onError={e => { e.currentTarget.hidden = true; }} />}
    </span>
  );
}

function Contributor({ person, preview, onClose, applause, onApplaud }) {
  const pr = person.message?.match(/^PRs? #(\d+)/i);
  return (
    <>
      <div className="flex gap-3 items-center">
        <Portrait person={person} preview={preview} />
        <div className="min-w-0">
          <h3 className="text-2xl font-bold leading-tight">{person.name}</h3>
          <p className="text-sm text-subtle">@{person.github}</p>
        </div>
        <button className="ml-auto p-2" aria-label="Close contributor inspector" onClick={onClose}><X size={16} /></button>
      </div>
      <div className="text-xs text-action font-mono">{person.leaf} · {cohorts[person.cohort]} · {person.role || "Contributor"}</div>
      <div className="py-5 border-y border-line">
        {person.joinedAt && <p className="oak-label">Joined <time dateTime={person.joinedAt}>{person.joinedAt}</time></p>}
        {person.message && <p className="mt-2">{person.message}</p>}
        {person.diff && <p className="mt-3 text-xs text-subtle font-mono">{person.diff}</p>}
        {pr && <a className="text-sm mt-3 inline-flex text-action font-semibold items-center gap-1"
          href={"https://github.com/anmolsah/firstissue.dev/pull/" + pr[1]} target="_blank" rel="noopener noreferrer">
          View pull request <ExternalLink size={14} />
        </a>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <a className="font-semibold inline-flex items-center gap-1.5 text-action" target="_blank"
          rel="noopener noreferrer" href={"https://github.com/" + person.github}>
          GitHub profile <ExternalLink size={15} />
        </a>
        <button className="rounded-xl px-4 py-2 text-sm bg-action text-on-action inline-flex items-center gap-2"
          title="Send appreciation" aria-label={"Send appreciation to " + person.name + ", " + applause}
          onClick={onApplaud}><Heart size={16} /> +{applause}</button>
      </div>
    </>
  );
}

export default function PixelOak({ focusSearch }) {
  const [compact, setCompact] = useState(() => matchMedia(compactQuery).matches);
  const [cohort, setCohort] = useState("all");
  const [grid, setGrid] = useState(false);
  const [current, setCurrent] = useState(people[0]);
  const [preview, setPreview] = useState(null);
  const [closed, setClosed] = useState(false);
  const [applause, setApplause] = useState({});
  const [locationKey, setLocationKey] = useState(0);

  useEffect(() => {
    const media = matchMedia(compactQuery);
    const update = () => { setCompact(media.matches); setPreview(null); };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const group = useMemo(() => cohort === "all" ? people : people.filter(p => p.cohort === cohort), [cohort]);
  const size = compact ? sizes.compact : sizes.wide;
  const index = Math.max(0, group.indexOf(current));
  const page = Math.floor(index / size);
  const total = Math.ceil(group.length / size);
  const leaves = group.slice(page * size, (page + 1) * size);
  const person = preview || current;

  function select(p) {
    setCurrent(p);
    setPreview(null);
    setClosed(false);
  }
  function locate(p) {
    if (cohort !== "all" && p.cohort !== cohort) setCohort("all");
    select(p);
    setLocationKey(k => k + 1);
  }
  function changeCohort(next) {
    setCohort(next);
    select(people.find(p => next === "all" || p.cohort === next));
  }
  function move(by) {
    select(group[(index + by + group.length) % group.length]);
  }
  function close() {
    setPreview(null);
    setClosed(true);
  }

  return (
    <div className="pixel-oak" onKeyDown={event => {
      if (event.key === "Escape" && !event.defaultPrevented) close();
    }}>
      <div className="flex flex-wrap gap-4 items-center justify-between mt-4">
        <p className="text-subtle">{people.length.toLocaleString()} contributors, one growing tree. Pick a leaf to meet someone.</p>
        <TreeSearch people={people} focusSearch={focusSearch} onChoose={locate} />
      </div>
      <div className="flex flex-wrap gap-2 items-center justify-between my-4">
        <div role="group" aria-label="Filter by cohort" className="oak-tools flex-wrap">
          {Object.entries(cohorts).map(([id, label]) => (
            <button key={id} aria-pressed={id === cohort} onClick={() => changeCohort(id)}>{label}</button>
          ))}
        </div>
        <div className="oak-tools" role="group" aria-label="Leaf arrangement">
          <button aria-pressed={!grid} onClick={() => setGrid(false)}><Trees size={16} /> Organic</button>
          <button aria-pressed={grid} onClick={() => setGrid(true)}><Grid size={16} /> Grid</button>
        </div>
      </div>

      {!person ? <p role="status" className="p-8 bg-tint rounded-xl">No contributors in this cohort yet.</p> : (
        <div className="oak-layout">
          <OakViewport key={[locationKey, cohort, page, compact, grid].join("-")}
            leaves={leaves} compact={compact} grid={grid} selected={closed ? null : current}
            onSelect={select} onPreview={setPreview} />
          <aside className="oak-inspector" aria-label="Contributor details">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="oak-label" aria-live="polite">Contributor {preview ? group.indexOf(preview) + 1 : index + 1} / {group.length}</span>
              <div className="oak-tools">
                <button onClick={() => move(-1)} aria-label="Previous contributor"><ArrowLeft size={18} /></button>
                <button onClick={() => move(1)} aria-label="Next contributor"><ArrowRight size={18} /></button>
              </div>
            </div>
            {closed && !preview ? (
              <button className="text-action font-semibold" onClick={() => setClosed(false)}>Show selected contributor</button>
            ) : (
              <Contributor person={person} preview={preview && preview !== current} onClose={close}
                applause={applause[person.id] || 1}
                onApplaud={() => setApplause(old => ({ ...old, [person.id]: (old[person.id] || 1) + 1 }))} />
            )}
          </aside>
        </div>
      )}
      <div className="flex flex-wrap justify-between items-center mt-5 gap-4">
        {total > 1 && (
          <nav aria-label="Contributor groups" className="oak-tools">
            <button disabled={!page} aria-label="Previous group" onClick={() => select(group[(page - 1) * size])}><ArrowLeft size={16} /></button>
            <select aria-label="Jump to contributor group" className="rounded-xl border border-line bg-surface p-2 text-sm"
              value={page} onChange={e => select(group[Number(e.target.value) * size])}>
              {Array.from({ length: total }, (_, i) => (
                <option key={i} value={i}>Group {i + 1} of {total} · {i * size + 1}–{Math.min(group.length, (i + 1) * size)}</option>
              ))}
            </select>
            <button disabled={page === total - 1} aria-label="Next group" onClick={() => select(group[(page + 1) * size])}><ArrowRight size={16} /></button>
          </nav>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className="text-subtle flex items-center gap-2"><Sprout size={19} /> Add your leaf via pull request</span>
          <Link to="/contribution-book" className="font-semibold text-action">Open Contribution Book →</Link>
        </div>
      </div>
    </div>
  );
}
