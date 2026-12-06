/**
 * Safe post-login redirect storage with a 15-minute TTL.
 * Uses localStorage (with sessionStorage mirror) so deep links survive
 * GitHub OAuth redirects even across mobile in-app browsers / tabs,
 * while strictly rejecting external URLs (open-redirect safe).
 */

const STORAGE_KEY = "firstissue_post_login_redirect_v1";
const TTL_MS = 15 * 60 * 1000; // 15 minutes

export function isSafeInternalPath(path) {
  if (typeof path !== "string") return false;
  const trimmed = path.trim();
  return trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("\\");
}

export function savePostLoginRedirect(path) {
  if (!isSafeInternalPath(path)) return;
  const payload = JSON.stringify({
    path: path.trim(),
    expiresAt: Date.now() + TTL_MS,
  });
  try {
    localStorage.setItem(STORAGE_KEY, payload);
  } catch {
    // ignore quota/private mode errors
  }
  try {
    sessionStorage.setItem(STORAGE_KEY, payload);
  } catch {
    // ignore
  }
}

export function peekPostLoginRedirect() {
  const readFrom = (store) => {
    try {
      const raw = store.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.path !== "string" || !isSafeInternalPath(parsed.path)) {
        return null;
      }
      if (typeof parsed.expiresAt === "number" && Date.now() > parsed.expiresAt) {
        return null;
      }
      return parsed.path;
    } catch {
      return null;
    }
  };

  if (typeof window === "undefined") return null;
  return readFrom(sessionStorage) || readFrom(localStorage) || null;
}

export function consumePostLoginRedirect() {
  const target = peekPostLoginRedirect();
  clearPostLoginRedirect();
  return target;
}

export function clearPostLoginRedirect() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function extractRepoSlugFromPath(path) {
  if (!path || typeof path !== "string") return null;
  try {
    const qIdx = path.indexOf("?");
    if (qIdx === -1) return null;
    const params = new URLSearchParams(path.slice(qIdx + 1));
    const repo = (params.get("repo") || "").trim();
    return /^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : null;
  } catch {
    return null;
  }
}
