import { useEffect, useState } from "react";

export function useSearchCooldown(error) {
  const retryAt = error?.retryAt;
  const [expired, setExpired] = useState(null);
  useEffect(() => {
    if (!retryAt) return;
    const timer = setTimeout(() => setExpired(retryAt), Math.max(0, retryAt - Date.now()));
    return () => clearTimeout(timer);
  }, [retryAt]);
  return Boolean(retryAt && expired !== retryAt && retryAt > Date.now());
}
