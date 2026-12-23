import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useInView } from "../hooks/useInView";

const PixelOak = lazy(() => import("./tree/PixelOak"));

export default function ContributionTree() {
  const section = useRef(null);
  const nearby = useInView(section, { margin: "600px", once: true });
  const [shortcut, setShortcut] = useState(false);

  // Keep the search shortcut available even before the tree has loaded.
  useEffect(() => {
    function search(event) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      if (event.defaultPrevented || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      const input = section.current.querySelector("input");
      if (input) input.focus();
      else setShortcut(true);
    }
    window.addEventListener("keydown", search);
    return () => window.removeEventListener("keydown", search);
  }, []);

  return (
    <section id="contribution-tree" ref={section} aria-labelledby="tree-heading"
      className="border-t border-hairline py-14 sm:py-20">
      <div className="valley-wrap min-h-[680px]">
        <h2 id="tree-heading" className="text-4xl sm:text-5xl font-bold">The contribution tree</h2>
        {(nearby || shortcut) && (
          <Suspense fallback={<p className="mt-4 text-subtle" role="status">Loading contributors…</p>}>
            <PixelOak focusSearch={shortcut} />
          </Suspense>
        )}
      </div>
    </section>
  );
}
