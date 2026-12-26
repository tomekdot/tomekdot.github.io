<p align="center">
  <img src="public/logo.png" alt="tomekdot orb logo" width="112" height="112" />
</p>

# tomekdot — Interactive Developer Portfolio

[![Build & Deploy](https://github.com/tomekdot/tomekdot.github.io/actions/workflows/deploy.yml/badge.svg)](https://github.com/tomekdot/tomekdot.github.io/actions/workflows/deploy.yml)
![React 19](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![TypeScript 7](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06b6d4?logo=tailwindcss&logoColor=white)

Interactive bilingual (`EN` / `PL`) developer portfolio showcasing open-source Trackmania plugins (**Openplanet** / **PyPlanet**), autonomous AI agent skills, full-stack TypeScript web tools, and engineering dev journal articles.

**Live site:** [https://tomekdot.github.io/](https://tomekdot.github.io/) · [Polski](README.pl.md)

---

## Visual Preview

| Desktop (Morning Theme) | Mobile Responsive View | Constellation Network |
|---|---|---|
| <img src="docs/screenshots/desktop-preview.png" alt="Desktop portfolio preview in the Morning theme" width="400" /> | <img src="docs/screenshots/mobile-preview.png" alt="Mobile responsive portfolio preview" width="160" /> | <img src="docs/screenshots/constellation.gif" alt="Animated Constellation Network timeline" width="400" /> |

---

## Key Features

- **Adaptive Time-of-Day Themes (`Morning`, `Day`, `Evening`, `Night` + `Auto`):** Synchronizes backdrop celestial animations, contrast-verified surface tokens, and canvas colors automatically by local clock or via `?theme=morning|day|evening|night`.
- **Constellation Network:** Interactive orbital graph linking Dev Journal posts and engineering tags along a chronological timeline with animated time scrubbing, `ALL / POSTS / TAGS` filters, keyboard-accessible tooltips, and theme-reactive surface styling.
- **Featured Work & Repository Explorer:** Highlights flagship Openplanet/PyPlanet plugins, CLI/AI tools, live README previews, syntax-highlighted code snippets, and developer statistics.
- **Command Palette (`Ctrl+K` / `⌘K`):** Quick keyboard launcher for repositories, journal articles, developer stats, themes, and AI chat presets.
- **Streaming AI Assistant (`AI Chat`):** Dockable conversational panel anchored in portfolio repositories and technical articles with streaming responses, token budget tracking, and automatic offline fallback.
- **Interactive Terminal (`>_`) & Dev Journal:** Deep-dive engineering articles, architectural diagrams, and retro command-line navigation.

---

## Supported AI Providers & Models

Configure cloud keys or local endpoints inside **AI Settings**. Active Gemini and Claude model IDs live in `src/lib/models.snapshot.json`; a weekly GitHub Actions workflow (`.github/workflows/sync-ai-models.yml`) refreshes them and opens a PR when they change.

<!-- AI-MODELS-TABLE:START -->
| Provider | Authentication | Default Model | Supported Models / Endpoints |
|---|---|---|---|
| **Google Gemini** | Header (`x-goog-api-key`) via `AIza...` (Google AI Studio) or `AQ....` (Vertex AI Express) | `gemini-3.1-flash-lite` | `gemini-3.1-flash-lite`, `gemini-3.5-flash`, `gemini-3.5-flash-lite`, `gemini-3.6-flash`, `gemini-3.7-flash`, `gemini-3.8-flash`, `gemini-4-argon`, `gemini-4-carbon`, `gemini-4-helium`, `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-helium` |
| **Anthropic Claude** | Header (`x-api-key`) via `sk-ant-...` | `claude-haiku-5-5` | `claude-haiku-5-5`, `claude-sonnet-5-5`, `claude-sonnet-5-6`, `claude-opus-5-5`, `claude-opus-5-6`, `claude-fable-5-2` |
| **Ollama (Local)** | None (local loopback) | `llama3.2` | `http://localhost:11434/v1` (auto-discovers installed models via `/v1/models`) |
| **LM Studio (Local)** | None (local loopback) | `local-model` | `http://localhost:1234/v1` |
| **Custom OpenAI-Compatible** | Optional bearer key | Any model ID | **DeepSeek**, **OpenRouter**, **Groq**, **OpenAI**, **xAI (Grok)**, **Mistral**, vLLM, or any `/v1/chat/completions` endpoint (live `/v1/models` scan) |
| **Offline Knowledge Engine** | Built-in | Deterministic | Automatically answers portfolio/repo questions offline or if cloud quota is exhausted |
<!-- AI-MODELS-TABLE:END -->

---

## API Key Handling & Security

- **Memory-only by default:** Entered API keys live strictly in in-memory JavaScript variables (`inMemoryAiKey`) for the active tab session and are wiped on reload/tab close.
- **Opt-in persistence:** Keys are written to `localStorage` **only** if you explicitly check **"Remember on this device"**. Legacy `sessionStorage` copies are automatically cleared.
- **Never in URLs:** Requests always pass API keys in HTTP headers (`x-goog-api-key` for Gemini, `x-api-key` for Claude) — never in URL query strings, keeping keys out of browser history and referer logs.
- **Error redaction:** Client formatters scrub key prefixes (`AIza...`, `AQ....`, `sk-ant-...`, `sk-...`, `gsk_...`, `ghp_...`) before displaying diagnostics.

---

## Tech Stack

- **Framework:** React 19 + TypeScript 7 (`^7.0.2`)
- **Bundler:** Vite 8 (`^8.4.4`, `@vitejs/plugin-react@^6.3.1`)
- **Runtime:** Node.js `>=20.19.0 <23`
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`)
- **Motion & Markdown:** `motion`, `lucide-react`, `react-markdown`, `remark-gfm`, `rehype-raw`, `rehype-sanitize`
- **Testing:** Node.js built-in test runner via `tsx --test` (`src/lib/__tests__/`)
- **Runtime Target:** Static `dist/` build deployed to GitHub Pages by GitHub Actions

---

## Local Development & Scripts

```bash
# 1. Install dependencies
npm install

# 2. Type-check and run the dev server (port 3000)
npm run lint
npm run dev

# 3. Production build for GitHub Pages (dist/)
npm run build

# 4. Preview the production build locally
npm run preview

# 5. Sync active Gemini & Claude model IDs into src/lib/models.snapshot.json and both README tables
GEMINI_API_KEY=... ANTHROPIC_API_KEY=... npm run models:sync
```

---

## Dependency Updates

Dependencies are kept current by [Dependabot](https://github.com/tomekdot/tomekdot.github.io/network/updates) (configured in `.github/dependabot.yml`): it opens grouped PRs for npm minor/patch updates and for outdated GitHub Actions, and the CI runs type-check, unit tests and the production build on every PR.

---

## License

MIT (c) Tomasz Kaczak — see [LICENSE](LICENSE).
