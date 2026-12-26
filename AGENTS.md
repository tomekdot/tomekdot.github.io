# AGENTS.md — tomekdot.github.io

## Project

Interactive portfolio showcasing GitHub repositories, built with React + Vite + TypeScript + Tailwind CSS 4.
Live: https://tomekdot.github.io/

## User Preferences

- CPU-only setup (integrated graphics) — avoid heavy LLM processes that spike CPU.
- Prefers `qwen3:1.7b` over `qwen3:4b` for memory/performance balance.
- Lowercase commit prefixes (`fix:`, `feat:`, etc.), no `Chore` in docs.
- Translation safeguards: keep proper nouns, repo names, code blocks untranslated.
- Bilingual UI (PL/EN); user speaks Polish and English.
- Prefers direct action without unnecessary questions.

## Key Facts

- Repo: tomekdot/tomekdot.github.io, branch `main`, deploy via GitHub Actions → GitHub Pages.
- Portfolio: 60+ repos across 9 categories (AI, Discord, KUL Academic, Openplanet, Other, PyPlanet, Dev Tools, Trackmania, Web/API).
- AI Studio export syncs: copy only changed `src/` files from `Downloads\tomekdot-—-github-portfolio` (or the extracted zip), keeping GH Pages customizations: `index.html`, `README*.md`, root `package.json` scripts (`dev`/`build`/`preview` stay Vite + GitHub Pages, keep `build: vite build`), `vite.config.ts`, `tsconfig.json` (no `server.ts`), `.gitignore`, `deploy.yml`, `dependabot.yml`, orb favicons/manifest/ARD manifests, README/`public/` metadata. Never copy the export's `server.ts`, `package.json` build scripts, `public/assets/aistudio/`, `favicon.ico`, `favicon*.png`, `icon-*.png`, `manifest.webmanifest`, `og-card.jpg`, `index.html` or root `favicon.ico` (it reverts to the remote avatar and terminal-style icons). Export `src/App.tsx` lacks the local orb logo (`BRAND_LOGO_SRC`), so keep our `App.tsx` brand markup or re-apply it after copying. Export `src/lib/__tests__/ardManifest.test.ts` hardcodes `upload-pages-artifact@v3`; keep our `@v\d+` regex for the GH Pages workflow. New export features to port by hand: `src/lib/models.snapshot.json`, `scripts/sync-ai-models.mjs`, `.github/workflows/sync-ai-models.yml`, `npm run models:sync`, `.env.example` Anthropic key note, and `AI-MODELS-TABLE` markers in both READMEs.
- AI model catalog: `src/lib/models.snapshot.json` is the source of truth for Gemini / Claude model IDs consumed by `src/lib/ai-models.ts` (`MODEL_CATALOG`, default models). `npm run models:sync` (run weekly by `.github/workflows/sync-ai-models.yml`) refreshes the snapshot and both README tables between `<!-- AI-MODELS-TABLE:START/END -->` markers; the sync script updates both `README.md` and `README.pl.md`. After editing either table run `npm run models:sync -- --dry-run` and expect "No model changes detected".
- Brand logo: the ONLY logo is the colorful orb (`assets/logo.png` / `assets/logo.webp`, canonical web copy `public/logo.png`). It must be used everywhere: `public/favicon.svg`, `public/favicon.ico`, `public/apple-touch-icon.png`, `public/icons/*`, `public/manifest.webmanifest` and the `logoUrl` in all ARD / AI-catalog manifests, plus the navbar, hero, footer, `og-card.jpg` and both README headers. Never replace it with the terminal `>_` glyph — that is only the Developer Terminal button icon. When syncing an AI Studio export, keep the repo's orb icon set and never copy the export's terminal-style `favicon.svg` or its JPEG-in-ICO file.
- Brand icon regeneration: all PNG icons and `favicon.ico` are derived from `public/logo.png` (not hand-drawn). If the orb source changes, regenerate the full icon set and update the cache-busting `?v=` query in `index.html`.
- Visual previews: real captured screenshots/GIF live under `docs/screenshots/` and are embedded in the Visual Preview tables of both `README.md` and `README.pl.md`.
- Memory: file-based (this AGENTS.md) preferred over Hindsight (CPU LLM unreliable). mem0 skill in `.agents/skills/mem0`.

## Development

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build → dist/
npm run lint     # tsc --noEmit
npm test         # tsx --test src/lib/__tests__/*.test.ts
npm run models:sync -- --dry-run   # check README AI model tables against src/lib/models.snapshot.json
```

## Commit Convention

Conventional Commits: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `perf:`, `ci:`, etc.
Always include a detailed commit body with bullet points.
Push only when user says "push" or "daj push".

## Memory

This file is the agent's persistent memory (like Claude Code's MEMORY.md).
Update with important decisions, preferences, and project context.
Do not store secrets or personal data here — use `.opencode/memory/PRIVATE.md` for that.
Private data (internship, CV, personal) is stored locally (gitignored).