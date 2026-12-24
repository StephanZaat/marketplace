const KEY = "chunk_reload_at";

/**
 * After a deploy, an open tab asks for files that no longer exist. A reload gets the
 * new version; at most one per minute, so a file that is really broken can't loop.
 */
export function reloadOnce(reload: () => void = () => window.location.reload(), now = Date.now()): boolean {
  if (now - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) return false;
  sessionStorage.setItem(KEY, String(now));
  reload();
  return true;
}
