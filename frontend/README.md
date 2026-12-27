# React + TypeScript + Vite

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

## Installable app and themes (AQR-65)

- **Install:** open the site in Chrome or Edge and use the install icon in the address bar. Phones: "Add to Home screen". Browsers require `localhost` or HTTPS.
- **Offline:** reloading or opening a page without a connection shows `public/offline.html`.
- **Privacy:** `public/service-worker.js` stores only the offline page, the manifest and one icon. It never stores API answers, uploads or signed-in pages. Change `CACHE` when one of those files changes.
- **Theme:** the sun/moon button in the header. The choice is saved in the browser (`localStorage` key `theme`); without a choice the device setting is used. Colours are tokens in `src/index.css`; use `bg-surface` for cards, not `bg-white`.
