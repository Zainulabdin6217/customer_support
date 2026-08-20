# Routes

The Vite SPA currently renders `frontend/src/App.tsx` at `/` without a router library.

| URL | Component | Layout |
|---|---|---|
| `/` | `frontend/src/App.tsx` | Self-contained app shell |
| `/setup` | New approved target | Same brand header and design tokens |

Navigation will use browser paths with a lightweight path switch; no extra router dependency is
required for these two pages.

