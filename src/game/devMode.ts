/**
 * Enables the debug overlay only in Vite dev builds (`import.meta.env.DEV`)
 * or when `?dev=1` is explicitly present in the URL query string.
 */
export function isDevModeEnabled(): boolean {
  if (import.meta.env.DEV) return true;
  if (typeof window !== 'undefined') {
    return new URLSearchParams(window.location.search).get('dev') === '1';
  }
  return false;
}
