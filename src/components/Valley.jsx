import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { Moon, Sun, ArrowRight, Route } from "lucide-react";
import { valley } from "../utils/valley";

const subscribe = (listener) => {
  window.addEventListener("valley-theme", listener);
  return () => window.removeEventListener("valley-theme", listener);
};
const isNight = () => document.documentElement.dataset.theme === "night";
const serverTheme = () => false;
const useNight = () => useSyncExternalStore(subscribe, isNight, serverTheme);

export function ThemeToggle() {
  const night = useNight();
  const label = night ? "Switch to day mode" : "Switch to night mode";
  function toggle() {
    const theme = night ? "day" : "night";
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("firstissue-theme", theme);
    } catch {
      /* Private browsing */
    }
    window.dispatchEvent(new Event("valley-theme"));
  }
  return (
    <button
      className="theme-button"
      type="button"
      title={label}
      aria-label={label}
      onClick={toggle}
    >
      {night ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}

export function Scene({ pause = false, scene = "home" }) {
  const night = useNight();
  const ref = useRef();
  useEffect(() => {
    let clean,
      query = matchMedia("(prefers-reduced-motion: reduce)");
    function draw() {
      clean?.();
      clean = valley(ref.current, night, pause || query.matches, scene);
    }
    draw();
    query.addEventListener("change", draw);
    return () => {
      clean();
      query.removeEventListener("change", draw);
    };
  }, [night, pause, scene]);
  return (
    <div className="scenery" aria-hidden="true">
      <canvas ref={ref} />
    </div>
  );
}

export function ValleyHero() {
  return (
    <section className="valley-hero">
      <Scene />
      <div className="valley-wrap hero-copy">
        <h1>
          Find your first
          <br />
          <span>open source issue.</span>
        </h1>
        <p>
          Discover beginner-friendly GitHub issues and get step-by-step guidance
          for your first pull request.
        </p>
        <div className="hero-buttons">
          <Link to="/good-first-issues" className="valley-button">
            Explore issues <ArrowRight size={19} />
          </Link>
          <a
            href="#how-it-works"
            className="valley-button secondary"
          >
            <Route size={19} /> How it works
          </a>
        </div>
      </div>
    </section>
  );
}

const palette = {
  x: "#112b36",
  s: "#28495b",
  b: "#3a7590",
  w: "#fffdf3",
  i: "#d8e8e2",
  c: "#99e6dd",
  g: "#299984",
  G: "#107566",
  n: "#063f48",
  Y: "#ffc742",
  y: "#ffe894",
  o: "#fc752b",
  r: "#d63e23",
  p: "#ffaaa1",
  P: "#ff5760",
  R: "#bb334a",
  d: "#834336",
  a: "#a96540",
  l: "#e0a260",
  h: "#ffefe2",
  v: "#5671af",
  V: "#9aaef7",
};
const pictures = {
  cabin: [
    "............................ww....",
    "..........................www.....",
    "........................ww........",
    "......................xxxxx.......",
    ".........xxxxxxxxxxxxxxrrrx.......",
    "........xYYYYYYYYYYYYYxooxx.......",
    ".......xyoooooooooooooxrrrxx......",
    "......xyoxrrrrrrrrrrrrrrrrrox.....",
    ".....xyoxlxoooooooooooooooooox....",
    "....xyoxalaxrrrrrrrrrrrrrrrrrox...",
    "...xyoxlllllxoooooooooooooooooox..",
    "..xyoxaaaxaaaxrrrrrrrrrrrrrrrrrox.",
    ".xyoxllllyllllxoooooooooooooooooox",
    "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
    "..xlddddddddddlxdddddddddddddddx..",
    "..xlaaaxxxxaaalxaaaaaaaaaaaaaaax..",
    "..xlllxGggGxlllxaxxxxxxaaxxxxxax..",
    "..xlaaxGGGGxaalxaxyYxYxaaxYxyYax..",
    "..xlllxGGYGxlllxaxxxxxxaaxxxxxax..",
    "..xlaaxGGGGxaalxaxYYxyxaaxyxYYax..",
    "..xlllxGGGGxlllxdddddddddddddddx..",
    "..xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx..",
    ".....xllllllx.....................",
    "....xxxxxxxxxx....................",
  ],
  balloon: [
    "..........xxxxxxxxx..........",
    ".......xxxoyyyyyyyoxxx.......",
    ".....xxooyyywwwwwyyy ooxx.....".replace(" ", ""),
    "....xrooyyywwwwwwwyyyoorx....",
    "...xrooyyywwwwwwwwwyyyoorx...",
    "..xrooyyiioooooooooiiyyoorx..",
    "..xooyiiioorrrrrrrooiiiyyox..",
    ".xrooyiioorooooooorooiiyyorx.",
    ".xooyiiioooooooYoooooiiiyyox.",
    "xrooyiirooooooYYYooooriiyyorx",
    "xrooyiiroooooYYYYYoooriiyyorx",
    "xrooyiirooooYYywYYyooriiyyorx",
    "xrooyiiroooooYYYYYoooriiyyorx",
    "xrooyiirooooooYYYooooriiyyorx",
    ".xroyiiroooooooYoooooriiyorx.",
    ".xroyiiiroooooooooooriiiyorx.",
    "..xroyiiroooooooooooriiyorx..",
    "..xxroyiirrooooooorr iiyorxx..".replace(" ", ""),
    "...xxroyiirrrooorrr iiyorxx...".replace(" ", ""),
    ".....xrroyiirrrrr iiyorxx.....".replace(" ", ""),
    "......xxrroyiiiiyorrxx.......",
    "........xrrroooorrrx.........",
    ".........xxxxxxxxxx..........",
    ".........x...oo...x..........",
    "..........x..Yy..x...........",
    "..........x......x...........",
    "..........xxxxxxxx...........",
    "..........xYYYYaax...........",
    "..........xalalad x...........".replace(" ", ""),
    "...........xaaaax............",
    "...........xxxxxx............",
  ],
  heart: [
    "....xxxxx.....xxxxx....",
    "..xxppppPxx.xxppppPxx..",
    ".xppPPPPPPP xPPPPPPPRRx.",
    "xppPhhhPPPPPPPPPPPPRRRx",
    "xpPhhPPPPPPPPPPPPPPRRRx",
    "xpPhPPPPPPPPPPPPPPRRRRx",
    "xpPPPPPPPPPPPPPPPPRRRRx",
    "xPPPPPPPPPPPPPPPPRRRRRx",
    ".xPPPPPPPPPPPPPPRRRRRx.",
    ".xPPPPPPPPPPPPPRRRRRRx.",
    "..xPPPPPPPPPPPRRRRRRx..",
    "...xPPPPPPPPPRRRRRRx...",
    "....xPPPPPPPRRRRRRx....",
    ".....xPPPPPRRRRRRx.....",
    "......xPPPRRRRRRx......",
    ".......xPRRRRRRx.......",
    "........xRRRRRx........",
    ".........xRRRx.........",
    "..........xRx..........",
    "...........x...........",
  ],
  chest: [
    ".....xxxxxxxxxxxxxxxxx.....",
    "...xxYYYYYYYYYYYYYYYYYxx...",
    "..xyyyYlllllllllllllyyYYx..",
    ".xyYYYaaoooooorrrraadYYYYx.",
    ".xYylaaoooooorrrrraaddYYox.",
    "xYyylaaooaaaaaaddddaddYYoox",
    "xYYlaaaaaaadddddddddddYYoox",
    "xYYlddddddddddddddddddYYoox",
    "xYYYYYYYYxxxxxxxxxYYYYYYoox",
    "xYyyyyyyxYyyyyyyyYxyyyYYoox",
    "xoooooooxYYYxxxYYYxooooooox",
    "xdddddddxYYYxxxYYYxdddddddx",
    "xYyYaaaaxYYYYxYYYYxaaaYYoox",
    "xYYYaaddxYyyxxxYYoxaddYYoox",
    "xYYYaddddxxxxxxxxxdddaYYoox",
    "xYYlaaaaaaaaaaaaddddddYYoox",
    "xYYyaaaaaaaaaaaaddddddYYoox",
    "xYYYYYYYYYYYYYYYYYYYYYYYoox",
    ".xxxxxxxxxxxxxxxxxxxxxxxxx.",
  ],
  buddy: [
    "..........xxxxxxxxxxxx..........",
    "........xxccccccccccccxx........",
    "......xxggggggggggggggggxx......",
    ".....xggxxxxxxxxxxxxxxxxggx.....",
    "....xggxx..............xxggx....",
    "...xggxx................xxggx...",
    "...xggxxxx............xxxxggx...",
    "...xggxwxx............xxwxggx...",
    "...xggxwpwxx........xxwpwxggx...",
    "...xggxwppwwxxxxxxxxwwppwxggx...",
    "...xggxwwwwwwwwwwwwwwwwwwxggx...",
    "...xggxwwwwwwwwwwwwwwwwwwxggx...",
    "..xxxxwwwwwwwwwwwwwwwwwwwwxxxx..",
    ".xcccxwwwwwwwwwwwwwwwwwwwwxcccx.",
    "xggggxwwwwxxwwwwwwwwxxwwwwxggggx",
    "xgGGgxwwwwxxwwwwwwwwxxwwwwxgGGgx",
    "xgGGgxwwwwxxwwwxxwwwxxwwwwxgGGgx",
    "xgGGgxwwppwwwwwxxwwwwwwppwxgGGgx",
    "xgGGgxwwppwwwwxwwxwwwwwppwxgGGgx",
    "xgGGgxiwwwwwwwwwwwwwwwwwwixgGGgx",
    ".xGGGxxiwwwwwwwwwwwwwwwiixxGGGx.",
    "..xxx..xxiiiiiiiiiiixxxxx..xxx..",
    "........xxxxxxxxxxxgggggggggx...",
    "........xooYYYYoooxxxxxxxx.....".padEnd(32, "."),
    ".......xirrooooooooorrrrix......",
    "......xwwixxxxxxxxxxxxiiiwx.....",
    ".....xwwwwiiwwwwwwwwiiwwwwwx....",
    ".....xwwwwwwwwwwwwwwwwwwwwwx....",
    "......xxxxxxxxxxxxxxxxxxxx......",
  ],
  star: [
    "...y...",
    "...Y...",
    "..yYy..",
    "yYYwYYy",
    "..yYy..",
    "...Y...",
    "...y...",
  ],
};
export function Pixel({ name, cls = "" }) {
  let rows = pictures[name],
    w = Math.max(...rows.map((l) => l.length));
  return (
    <svg
      className={"pixel " + name + " " + cls}
      viewBox={"0 0 " + w + " " + rows.length}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {rows.map((row, y) => {
        let start = 0;
        return row.match(/(.)\1*/g).map((run) => {
          let x = start;
          start += run.length;
          return palette[run[0]] ? (
            <rect
              key={x}
              x={x}
              y={y}
              width={run.length}
              height="1"
              fill={palette[run[0]]}
            />
          ) : null;
        });
      })}
    </svg>
  );
}
export function Panorama({ kind = "balloon", children, cls = "" }) {
  return (
    <div className={"panorama " + kind + "Scene " + cls}>
      <Scene pause scene="land" />
      <div className="ornaments">
        <Pixel name={kind} />
        <Pixel name="star" cls="sh1" />
        <Pixel name="star" cls="sh2" />
        {kind === "balloon" ? (
          <Pixel name="balloon" cls="tiny" />
        ) : (
          <Pixel name="star" cls="sh3" />
        )}
      </div>
      <div className="panContent">{children}</div>
    </div>
  );
}
export function Companion() {
  return (
    <div className="companion">
      <Pixel name="buddy" />
      <Pixel name="star" cls="sh1" />
      <Pixel name="star" cls="sh2" />
    </div>
  );
}
