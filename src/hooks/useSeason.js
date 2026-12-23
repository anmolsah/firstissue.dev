import { useEffect, useState } from "react";

// Use local calendar boundaries, including when a tab stays open overnight.
export function useSeason() {
  const [date, setDate] = useState(() => new Date());

  useEffect(() => {
    let timer;
    function sync() {
      clearTimeout(timer);
      const now = new Date();
      setDate(previous => previous.getMonth() === now.getMonth() &&
        previous.getFullYear() === now.getFullYear() ? previous : now);
      // A full month can exceed the browser's maximum timeout.
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(sync, midnight - now);
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  const month = date.getMonth() + 1;
  const season = month === 12 || month <= 2 ? "winter"
    : month <= 5 ? "spring" : month <= 8 ? "summer" : "autumn";
  return { season, santaHat: month === 12 || month === 1, year: date.getFullYear() };
}
