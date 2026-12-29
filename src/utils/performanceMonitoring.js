// Optional diagnostics only. Never pass Umami's default page URL, title,
// referrer or arbitrary error properties through to the event payload.
const pages = new Set(["", "explore", "profile", "badges", "firstmate", "docs", "good-first-issues", "login"]);

export function installPerformanceMonitor(win, doc, random = Math.random) {
  const route = () => win.location.pathname.split('/')[1];
  const initialPage = route();
  function allowed() {
    try {
      return win.navigator.doNotTrack !== "1" && !win.navigator.globalPrivacyControl &&
        win.localStorage.getItem("cookie-consent") === "accepted" &&
        win.localStorage.getItem("performance-consent") === "v1";
    } catch { return false; }
  }
  function send(name, data, route) {
    if (!allowed()) return;
    try {
      const page = pages.has(route) ? "/" + route : "/other";
      const result = win.umami?.track(({ website }) => ({
        website, hostname: win.location.hostname, title: "FirstIssue.dev",
        url: page, referrer: "", name, data,
      }));
      result?.catch?.(() => {});
    } catch { /* Telemetry must never disrupt the app. */ }
  }

  function start() {
    if (!allowed()) return;
    win.removeEventListener("firstissue:metrics-opt-in", start);
    for (const type of ["error", "unhandledrejection"]) {
      win.addEventListener(type, () => send("client_error_v1", { type }, route()), { once: true });
    }
    if (random() >= 0.1) return;
    const data = {};
    let observer;
    try {
      observer = new win.PerformanceObserver(list => {
        const last = list.getEntries().at(-1);
        if (last) data.lcpMs = Math.round(last.startTime);
      });
      observer.observe({ type: "largest-contentful-paint", buffered: true });
    } catch { /* LCP is unavailable on some browsers. */ }
    const onHide = () => { if (doc.hidden) finish(); };
    function finish() {
      doc.removeEventListener("visibilitychange", onHide);
      win.clearTimeout(timer);
      observer?.disconnect();
      const nav = win.performance?.getEntriesByType?.("navigation")[0];
      if (nav?.responseStart) data.responseMs = Math.round(nav.responseStart);
      if (nav?.domContentLoadedEventEnd) data.domReadyMs = Math.round(nav.domContentLoadedEventEnd);
      if (Object.keys(data).length) send("page_timing_v1", data, initialPage);
    }
    const timer = win.setTimeout(finish, 15000);
    doc.addEventListener("visibilitychange", onHide);
  }
  win.addEventListener("firstissue:metrics-opt-in", start);
  start();
}
