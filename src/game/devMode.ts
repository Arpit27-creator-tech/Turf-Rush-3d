/**
 * Compile-time gate for Developer Tools.
 * Evaluated statically by Vite at build time so all dev-tools UI and cheat handlers
 * are completely tree-shaken out of public production builds by default.
 * Enable locally via `.env.local` (`VITE_ENABLE_DEV_TOOLS=true`).
 */
export const DEV_TOOLS_ENABLED = import.meta.env.VITE_ENABLE_DEV_TOOLS === 'true';
