import { useEffect, useState, useSyncExternalStore } from "react";

function subscribe(listener) {
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
}
const pageVisible = () => !document.hidden;
export const usePageVisible = () => useSyncExternalStore(subscribe, pageVisible, () => false);

// Pass once for content that should stay mounted after the first visit.
export function useInView(ref, { margin = "0px", once = false, enabled = true } = {}) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    if (!("IntersectionObserver" in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
      if (entry.isIntersecting && once) observer.disconnect();
    }, { rootMargin: margin });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref, margin, once, enabled]);
  return visible;
}
