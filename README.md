# Turf Rush 3D

A 3D territory-capture browser game built with React, TypeScript, Vite, Tailwind CSS, and Three.js.

## Developer Tools (`DEV TOOLS` Overlay)

Developer testing helpers (**Level Jumper**, **Instant Win**, **Reveal 0%/90%/100%**, **Reset Save Data**, **Spawn Power-Up**, and **Invulnerable**) are gated at compile time via [`DEV_TOOLS_ENABLED`](src/game/devMode.ts) (`import.meta.env.VITE_ENABLE_DEV_TOOLS === 'true'`) and are completely stripped from public production builds when unset.

### Enable Locally
1. Ensure `.env.local` (ignored by git) contains:
   ```env
   VITE_ENABLE_DEV_TOOLS=true
   ```
2. Run `npm run dev` to launch with the collapsible `DEV` pill enabled in the bottom-right corner.

### Enable on Vercel Preview Deployments
- Leave `VITE_ENABLE_DEV_TOOLS` unset (or `false`) for **Production**.
- Add `VITE_ENABLE_DEV_TOOLS=true` strictly under **Preview** environment variables in Vercel Project Settings if you want QA/dev tools active on preview URLs.

### Verify Clean Production Strip
Run a production build without `.env.local` overrides (`VITE_ENABLE_DEV_TOOLS=false npm run build`) to confirm `DevToolsPanel` / `DevToolsGate` and all testing strings are excluded from `dist/`.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
