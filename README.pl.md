<p align="center">
  <img src="public/logo.png" alt="Logo tomekdot — kolorowa kula orb" width="112" height="112" />
</p>

# tomekdot — Interaktywne Portfolio Deweloperskie

[![Build & Deploy](https://github.com/tomekdot/tomekdot.github.io/actions/workflows/deploy.yml/badge.svg)](https://github.com/tomekdot/tomekdot.github.io/actions/workflows/deploy.yml)
![React 19](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![TypeScript 7](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06b6d4?logo=tailwindcss&logoColor=white)

Interaktywne, dwujęzyczne (`EN` / `PL`) portfolio deweloperskie prezentujące otwarte wtyczki do Trackmanii (**Openplanet** / **PyPlanet**), umiejętności autonomicznych agentów AI, pełnostakowe narzędzia webowe w TypeScript oraz inżynierskie artykuły z dziennika deweloperskiego.

**Strona na żywo:** [https://tomekdot.github.io/](https://tomekdot.github.io/) · [English](README.md)

---

## Podgląd wizualny

| Wersja desktopowa (motyw poranny) | Widok mobilny | Sieć Constellation |
|---|---|---|
| <img src="docs/screenshots/desktop-preview.png" alt="Podgląd portfolio na desktopie w porannym motywie" width="400" /> | <img src="docs/screenshots/mobile-preview.png" alt="Mobilny widok portfolio" width="160" /> | <img src="docs/screenshots/constellation.gif" alt="Animowana oś czasu sieci Constellation" width="400" /> |

---

## Główne funkcje

- **Adaptacyjne motywy pory dnia (`Morning`, `Day`, `Evening`, `Night` + `Auto`):** Synchronizuje animacje tła nieba, zweryfikowane kontrastowo tokeny powierzchni i kolory canvasu automatycznie z zegarem lokalnym lub przez `?theme=morning|day|evening|night`.
- **Sieć Constellation:** Interaktywny graf orbitalny łączący wpisy dziennika i tagi inżynierskie na osi czasu z animowanym przewijaniem, filtrami `ALL / POSTS / TAGS`, tooltipami dostępnymi z klawiatury i stylami reagującymi na motyw.
- **Wyróżnione projekty i eksplorator repozytoriów:** Podświetla flagowe wtyczki Openplanet/PyPlanet, narzędzia CLI/AI, podglądy README na żywo, fragmenty kodu z podświetlaniem składni i statystyki dewelopera.
- **Paleta poleceń (`Ctrl+K` / `⌘K`):** Szybki launcher klawiaturowy dla repozytoriów, artykułów, statystyk, motywów i presetów czatu AI.
- **Strumieniowy asystent AI (`AI Chat`):** Dokowalny panel konwersacyjny oparty na repozytoriach i artykułach z odpowiedziami strumieniowymi, śledzeniem budżetu tokenów i automatycznym fallbackiem offline.
- **Interaktywny terminal (`>_`) i dziennik deweloperski:** Szczegółowe artykuły inżynierskie, diagramy architektury i retro nawigacja w stylu konsoli.

---

## Obsługiwani dostawcy AI i modele

Klucze chmurowe lub lokalne endpointy konfiguruje się w **Ustawieniach AI**. Aktywne identyfikatory modeli Gemini i Claude znajdują się w `src/lib/models.snapshot.json`; cotygodniowy workflow GitHub Actions (`.github/workflows/sync-ai-models.yml`) odświeża je i otwiera PR, gdy się zmienią.

<!-- AI-MODELS-TABLE:START -->
| Dostawca | Uwierzytelnianie | Domyślny model | Obsługiwane modele / endpointy |
|---|---|---|---|
| **Google Gemini** | Nagłówek (`x-goog-api-key`) przez `AIza...` (Google AI Studio) lub `AQ....` (Vertex AI Express) | `gemini-3.1-flash-lite` | `gemini-3.1-flash-lite`, `gemini-3.5-flash`, `gemini-3.5-flash-lite`, `gemini-3.6-flash`, `gemini-3.7-flash`, `gemini-3.8-flash`, `gemini-4-argon`, `gemini-4-carbon`, `gemini-4-helium`, `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-helium` |
| **Anthropic Claude** | Nagłówek (`x-api-key`) przez `sk-ant-...` | `claude-haiku-5-5` | `claude-haiku-5-5`, `claude-sonnet-5-5`, `claude-sonnet-5-6`, `claude-opus-5-5`, `claude-opus-5-6`, `claude-fable-5-2` |
| **Ollama (lokalnie)** | Brak (lokalna pętla zwrotna) | `llama3.2` | `http://localhost:11434/v1` (automatyczne wykrywanie modeli przez `/v1/models`) |
| **LM Studio (lokalnie)** | Brak (lokalna pętla zwrotna) | `local-model` | `http://localhost:1234/v1` |
| **Własny endpoint zgodny z OpenAI** | Opcjonalny klucz bearer | Dowolny identyfikator modelu | **DeepSeek**, **OpenRouter**, **Groq**, **OpenAI**, **xAI (Grok)**, **Mistral**, vLLM lub dowolny endpoint `/v1/chat/completions` (skan `/v1/models` na żywo) |
| **Silnik wiedzy offline** | Wbudowany | Deterministyczny | Automatycznie odpowiada na pytania o portfolio/repozytoria offline lub po wyczerpaniu limitu chmury |
<!-- AI-MODELS-TABLE:END -->

---

## Obsługa kluczy API i bezpieczeństwo

- **Domyślnie tylko w pamięci:** Wpisane klucze API żyją wyłącznie w zmiennych JavaScript w pamięci (`inMemoryAiKey`) dla aktywnej karty i są czyszczone po odświeżeniu/zamknięciu karty.
- **Trwałość opcjonalna:** Klucze trafiają do `localStorage` **tylko** po zaznaczeniu **„Zapamiętaj na tym urządzeniu"**. Stare kopie w `sessionStorage` są automatycznie usuwane.
- **Nigdy w URL-ach:** Zapytania zawsze przekazują klucze w nagłówkach HTTP (`x-goog-api-key` dla Gemini, `x-api-key` dla Claude) — nigdy w parametrach zapytania, więc klucze nie trafiają do historii przeglądarki ani logów referer.
- **Redakcja błędów:** Formatery klienta maskują prefiksy kluczy (`AIza...`, `AQ....`, `sk-ant-...`, `sk-...`, `gsk_...`, `ghp_...`) przed wyświetleniem diagnostyki.

---

## Stack technologiczny

- **Framework:** React 19 + TypeScript 7 (`^7.0.2`)
- **Bundler:** Vite 8 (`^8.4.4`, `@vitejs/plugin-react@^6.3.1`)
- **Środowisko:** Node.js `>=20.19.0 <23`
- **Stylowanie:** Tailwind CSS v4 (`@tailwindcss/vite`)
- **Ruch i Markdown:** `motion`, `lucide-react`, `react-markdown`, `remark-gfm`, `rehype-raw`, `rehype-sanitize`
- **Testy:** Wbudowany runner testów Node.js przez `tsx --test` (`src/lib/__tests__/`)
- **Cel uruchomieniowy:** Statyczny build `dist/` wdrażany na GitHub Pages przez GitHub Actions

---

## Uruchomienie lokalne i skrypty

```bash
# 1. Instalacja zależności
npm install

# 2. Sprawdzenie typów i serwer deweloperski (port 3000)
npm run lint
npm run dev

# 3. Build produkcyjny dla GitHub Pages (dist/)
npm run build

# 4. Podgląd builda produkcyjnego lokalnie
npm run preview

# 5. Synchronizacja aktywnych identyfikatorów modeli Gemini i Claude do src/lib/models.snapshot.json oraz obu tabel README
GEMINI_API_KEY=... ANTHROPIC_API_KEY=... npm run models:sync
```

---

## Aktualizacje zależności

Zależności są utrzymywane przez [Dependabota](https://github.com/tomekdot/tomekdot.github.io/network/updates) (konfiguracja w `.github/dependabot.yml`): otwiera zgrupowane PR-y dla aktualizacji npm minor/patch oraz przestarzałych GitHub Actions, a CI uruchamia sprawdzenie typów, testy jednostkowe i build produkcyjny na każdym PR.

---

## Licencja

MIT (c) Tomasz Kaczak — zobacz [LICENSE](LICENSE).
