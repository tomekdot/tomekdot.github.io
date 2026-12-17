/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CategoryKey, CategorySpec, Repository, BlogPost } from './types';
import { needsPolishTranslation, resolveRepoPolishDesc } from './lib/repoTranslate';
import { isBoilerplateText } from './lib/repoOverviewExtractors';

export const CATEGORIES: Record<CategoryKey, CategorySpec> = {
  ai: {
    key: 'ai',
    labelEn: 'AI & Autonomous Agents',
    labelPl: 'AI i Autonomiczni Agenci',
    shortLabelEn: 'AI Agents',
    shortLabelPl: 'Agenci AI',
    abbr: 'AI',
    icon: 'Bot',
    colorClass: 'text-sky-400',
    bgClass: 'bg-sky-500/10',
    borderClass: 'border-sky-500/30'
  },
  discord: {
    key: 'discord',
    labelEn: 'Discord & Community Bots',
    labelPl: 'Boty Discord i Społeczność',
    shortLabelEn: 'Discord Bots',
    shortLabelPl: 'Boty Discord',
    abbr: 'DISCORD',
    icon: 'MessageSquare',
    colorClass: 'text-indigo-400',
    bgClass: 'bg-indigo-500/10',
    borderClass: 'border-indigo-500/30'
  },
  kul: {
    key: 'kul',
    labelEn: 'Academic & University (KUL)',
    labelPl: 'Projekty Uczelniane (KUL)',
    shortLabelEn: 'KUL Academic',
    shortLabelPl: 'Uczelnia KUL',
    abbr: 'KUL',
    icon: 'GraduationCap',
    colorClass: 'text-rose-400',
    bgClass: 'bg-rose-500/10',
    borderClass: 'border-rose-500/30'
  },
  openplanet: {
    key: 'openplanet',
    labelEn: 'Openplanet Plugins',
    labelPl: 'Wtyczki Openplanet',
    shortLabelEn: 'Openplanet',
    shortLabelPl: 'Openplanet',
    abbr: 'OP',
    icon: 'Globe',
    colorClass: 'text-fuchsia-400',
    bgClass: 'bg-fuchsia-500/10',
    borderClass: 'border-fuchsia-500/30'
  },
  other: {
    key: 'other',
    labelEn: 'Other Utilities & Archives',
    labelPl: 'Inne Narzędzia i Archiwa',
    shortLabelEn: 'Utilities',
    shortLabelPl: 'Narzędzia',
    abbr: 'UTIL',
    icon: 'Archive',
    colorClass: 'text-slate-400',
    bgClass: 'bg-slate-500/10',
    borderClass: 'border-slate-500/30'
  },
  pyplanet: {
    key: 'pyplanet',
    labelEn: 'PyPlanet Plugins',
    labelPl: 'Wtyczki PyPlanet',
    shortLabelEn: 'PyPlanet',
    shortLabelPl: 'PyPlanet',
    abbr: 'PYPLANET',
    icon: 'Gamepad2',
    colorClass: 'text-emerald-400',
    bgClass: 'bg-emerald-500/10',
    borderClass: 'border-emerald-500/30'
  },
  tools: {
    key: 'tools',
    labelEn: 'Dev Tools & Automation / CLI',
    labelPl: 'Narzędzia CLI i Automatyzacja',
    shortLabelEn: 'DEV Tools',
    shortLabelPl: 'Narzędzia DEV',
    abbr: 'DEV',
    icon: 'Wrench',
    colorClass: 'text-orange-400',
    bgClass: 'bg-orange-500/10',
    borderClass: 'border-orange-500/30'
  },
  trackmania: {
    key: 'trackmania',
    labelEn: 'Trackmania (TM)',
    labelPl: 'Trackmania (TM)',
    shortLabelEn: 'Trackmania',
    shortLabelPl: 'Trackmania',
    abbr: 'TM',
    icon: 'Car',
    colorClass: 'text-amber-400',
    bgClass: 'bg-amber-500/10',
    borderClass: 'border-amber-500/30'
  },
  web: {
    key: 'web',
    labelEn: 'Web Apps & Fullstack / APIs',
    labelPl: 'Aplikacje Webowe i API',
    shortLabelEn: 'Web & API',
    shortLabelPl: 'Web i API',
    abbr: 'WEB',
    icon: 'LayoutGrid',
    colorClass: 'text-cyan-400',
    bgClass: 'bg-cyan-500/10',
    borderClass: 'border-cyan-500/30'
  }
};

/**
 * Intelligent and robust category detector for GitHub repositories.
 * Automatically classifies repositories into appropriate functional categories,
 * ensuring new and private projects are accurately categorized rather than falling into 'other'.
 */
export function detectCategories(item: {
  name: string;
  description?: string | null;
  desc?: string | null;
  lang?: string | null;
  language?: string | null;
  topics?: string[] | null;
  url?: string | null;
  html_url?: string | null;
}): CategoryKey[] {
  const nameLower = (item.name || '').toLowerCase();
  const descLower = (item.description || item.desc || '').toLowerCase();
  const langLower = (item.lang || item.language || '').toLowerCase();
  const topicsLower = (item.topics || []).map(t => (t || '').toLowerCase());
  
  // Ground-truth overrides for known repositories to prevent misclassifications
  if (nameLower === 'tomekdot.github.io') return ['web'];
  if (nameLower === 'hermes-skills' || nameLower === 'ai-agent-skills' || nameLower === 'hermes-agent') return ['ai'];
  if (nameLower === 'mikobot') return ['discord'];
  if (nameLower.includes('opencode') || nameLower === 'opencode-github-repos-panel') return ['tools'];
  if (nameLower === 'pursuit-channel-agent') return ['ai'];
  if (nameLower === 'pursuit-maps' || nameLower === 'trackmania-galaxy' || nameLower === 'mapgit-map') return ['trackmania'];
  if (nameLower === 'map-search-dev') return ['openplanet'];

  const isExplicitOpenplanetOrAngel =
    nameLower.includes('openplanet') ||
    descLower.includes('openplanet') ||
    topicsLower.includes('openplanet') ||
    langLower === 'angelscript' ||
    (nameLower.endsWith('-dev') && langLower !== 'python' && !nameLower.includes('pyplanet'));

  // 1. PyPlanet (TrackMania Server Plugins)
  if (
    !isExplicitOpenplanetOrAngel && (
      nameLower.includes('pyplanet') || 
      descLower.includes('pyplanet') || 
      topicsLower.includes('pyplanet') ||
      ((nameLower.includes('plugin') || topicsLower.includes('plugin')) && (langLower === 'python' || descLower.includes('server') || descLower.includes('controller')))
    )
  ) {
    return ['pyplanet'];
  }

  // Exclude AI agent / skill collections that merely mention 'openplanet' as a topic or skill target
  const isSkillOrAgentCollection =
    nameLower.includes('skill') ||
    nameLower.includes('agent') ||
    topicsLower.includes('agent-skills') ||
    topicsLower.includes('ai-agent') ||
    topicsLower.includes('hermes-skill');

  // 2. Openplanet (TrackMania In-Game / AngelScript Plugins)
  if (
    !isSkillOrAgentCollection && (
      nameLower.includes('openplanet') || 
      descLower.includes('openplanet') || 
      topicsLower.includes('openplanet') ||
      langLower === 'angelscript' ||
      (nameLower.endsWith('-dev') && !nameLower.includes('bot') && !nameLower.includes('agent')) ||
      ((nameLower.includes('plugin') || topicsLower.includes('plugin') || descLower.includes('plugin')) && (descLower.includes('trackmania') || descLower.includes('tm2020') || descLower.includes('hud') || descLower.includes('speedometer') || descLower.includes('timer') || nameLower.includes('tm-')))
    )
  ) {
    return ['openplanet'];
  }

  // 3. Academic & University (KUL)
  if (
    nameLower.startsWith('kul') || 
    nameLower.includes('kul-') || 
    nameLower.includes('kul_') || 
    nameLower.includes('uniwersytet') || 
    nameLower.includes('studia') || 
    nameLower.includes('thesis') || 
    nameLower.includes('magister') || 
    nameLower.includes('licencjat') || 
    descLower.includes('kul') || 
    descLower.includes('course project') ||
    descLower.includes('course exercises') ||
    descLower.includes('lab exercises') ||
    descLower.includes('praca dyplomowa') || 
    descLower.includes('praca magisterska')
  ) {
    return ['kul'];
  }

  // 4. Discord & Community Bots
  if (
    nameLower.includes('discord') || 
    nameLower.includes('mikobot') || 
    descLower.includes('discord') || 
    descLower.includes('telegram') || 
    topicsLower.some(t => t.includes('discord') || t.includes('telegram'))
  ) {
    return ['discord'];
  }

  // 5. AI & Autonomous Agents & Machine Learning
  if (
    nameLower.includes('agent') || 
    nameLower.includes('agents') || 
    nameLower.includes('recommendation') || 
    nameLower.includes('neural') || 
    nameLower.includes('deepseek') || 
    nameLower.includes('gemini') || 
    nameLower.includes('openai') || 
    nameLower.includes('hermes') ||
    nameLower.includes('rag') ||
    descLower.includes('neural network') || 
    descLower.includes('deep learning') || 
    descLower.includes('apriori') || 
    descLower.includes('artificial intelligence') || 
    descLower.includes('recommendation system') ||
    descLower.includes('multi-agent') ||
    descLower.includes('rag') ||
    descLower.includes('sentiment') ||
    topicsLower.some(t => ['ai', 'machine-learning', 'deep-learning', 'nlp', 'llm', 'recommendation-system', 'neural-network', 'rag', 'multi-agent', 'sentiment-analysis', 'ollama', 'chromadb'].includes(t))
  ) {
    return ['ai'];
  }

  // 6. Trackmania Standalone & TM Forks (Maps, Tools, Timers, Plugins)
  if (
    nameLower.startsWith('tm-') ||
    nameLower.startsWith('tm_') ||
    nameLower.includes('-tm-') ||
    nameLower.includes('trackmania') || 
    nameLower.includes('maniaplanet') || 
    nameLower.includes('tm2020') || 
    nameLower.includes('green-timer') ||
    nameLower.includes('pursuit-maps') ||
    descLower.includes('trackmania') ||
    descLower.includes('maniaplanet') ||
    descLower.includes('tm2020') ||
    descLower.includes('.map.gbx') ||
    descLower.includes('gbx') ||
    topicsLower.some(t => t.includes('trackmania') || t.includes('maniaplanet') || t.includes('tm2020') || t === 'tm' || t === 'tm-plugin' || t === 'gbx')
  ) {
    return ['trackmania'];
  }

  // 7. Web Apps & APIs
  if (
    nameLower.includes('frontend') || 
    nameLower.includes('backend') || 
    nameLower.includes('django') || 
    nameLower.includes('fastapi') || 
    nameLower.includes('flask') || 
    nameLower.includes('github.io') ||
    descLower.includes('django') ||
    descLower.includes('web application') ||
    descLower.includes('web app') ||
    topicsLower.some(t => ['web', 'frontend', 'backend', 'api', 'fullstack', 'django', 'web-app'].includes(t))
  ) {
    return ['web'];
  }

  // 8. Dev Tools & Automation / CLI
  if (
    nameLower.includes('tool') || 
    nameLower.includes('tools') || 
    nameLower.includes('cli') || 
    nameLower.includes('opencode') ||
    nameLower.includes('repos-panel') ||
    descLower.includes('opencode') ||
    descLower.includes('github repositories panel') ||
    descLower.includes('developer tool') ||
    descLower.includes('dev tool') ||
    nameLower.includes('scraper') || 
    nameLower.includes('crawler') || 
    nameLower.includes('automation') || 
    nameLower.includes('docker') || 
    nameLower.includes('linter') ||
    topicsLower.some(t => ['tools', 'devtools', 'cli', 'automation', 'opencode', 'developer-tools'].includes(t))
  ) {
    return ['tools'];
  }

  // Default to other
  return ['other'];
}

/**
 * Generates structured, concrete accomplishments and functional feature highlights ("Co zostało zrobione").
 * Guarantees that every new plugin, agent, and repository displays a comprehensive, domain-specific
 * breakdown of implemented features, mechanics, event listeners, and architecture in the Overview tab.
 */
export function generateRepoFeatures(name: string, cat: CategoryKey[], desc?: string, lang?: string): { en: string[]; pl: string[]; capabilities: string[] } {
  const nameLower = name.toLowerCase();

  // 1. PyPlanet Clan Spirits
  if (nameLower.includes('clanspirits')) {
    return {
      pl: [
        "System punktacji klanowej z dynamicznym przeliczaniem punktów za rekordy lokalne (Local Records)",
        "System lojalności i przynależności klanowej (Spirits) z podziałem graczy na serwerze TrackMania",
        "Interaktywny widżet HUD z aktualną tabelą klanów renderowany bezpośrednio w grze",
        "Zabezpieczenia przed exploitowaniem punktów i asynchroniczna persystencja w bazie danych"
      ],
      en: [
        "Clan scoring algorithm with dynamic point weighting based on dedicated local records",
        "Player spirit allegiance and ranking system on live TrackMania dedicated servers",
        "Interactive HUD overlay rendering live team standing directly inside the game viewport",
        "Anti-exploit validation rules and asynchronous database state persistence"
      ],
      capabilities: ['PyPlanet', 'TrackMania', 'Asyncio', 'ManiaLink HUD', 'Local Records', 'Team Scoring']
    };
  }

  // 2. PyPlanet GitHub Installer
  if (nameLower.includes('github-installer')) {
    return {
      pl: [
        "Komenda administratora /ghinstall <autor/repo> instalująca wtyczki w locie bez restartu serwera",
        "Asynchroniczne pobieranie i dekompresja archiwum ZIP bezpośrednio z GitHub REST API",
        "Walidacja manifestu, sprawdzanie zależności i automatyczna rejestracja w rdzeniu PyPlanet",
        "Zarządzanie uprawnieniami operatorów oraz szczegółowe komunikaty zwrotne na czacie serwera"
      ],
      en: [
        "Administrator command /ghinstall <author/repo> for on-the-fly plugin deployment without server restarts",
        "Asynchronous fetching and extraction of zipballs directly from GitHub REST API",
        "Manifest verification, dependency checking, and auto-registration in PyPlanet core",
        "Access control enforcement and formatted status messages in server chat"
      ],
      capabilities: ['PyPlanet', 'GitHub API', 'Hot Reloading', 'CLI Commands', 'Plugin Manager']
    };
  }

  // 3. PyPlanet Hello World
  if (nameLower.includes('hello-world')) {
    return {
      pl: [
        "Czysty, minimalistyczny szablon startowy do tworzenia wtyczek PyPlanet",
        "Wzorcowa konfiguracja nasłuchiwania sygnałów (trackmania.player_connect)",
        "Szablon komend czatu z obsługą argumentów gracza",
        "Gotowa struktura modułowa z plikiem konfiguracji aplikacji AppConfig"
      ],
      en: [
        "Clean, minimal starter boilerplate for PyPlanet plugin developers",
        "Reference signal listeners for server events (trackmania.player_connect)",
        "Interactive chat command handler with player argument parsing",
        "Modular package structure featuring standard AppConfig implementation"
      ],
      capabilities: ['PyPlanet', 'Boilerplate', 'Asyncio', 'Chat Commands', 'Signals']
    };
  }

  // 4. Pomodoro Plugin
  if (nameLower.includes('pomodoro')) {
    return {
      pl: [
        "Wbudowany w grę licznik techniki Pomodoro (cykle pracy 25 min oraz przerw 5/15 min)",
        "Pływający interfejs HUD stworzony w bibliotece Dear ImGui z motywami graficznymi",
        "Dźwiękowe i wizualne powiadomienia na ekranie informujące o zakończeniu sesji",
        "System skrótów klawiszowych (hotkeys) do szybkiego sterowania bez wychodzenia z wyścigu"
      ],
      en: [
        "In-game Pomodoro productivity timer (25 min focus cycles, 5/15 min intervals)",
        "Floating HUD overlay built with Dear ImGui featuring custom UI themes",
        "Audio and on-screen toast notifications alerting players when intervals finish",
        "Configurable keyboard hotkeys for instant pause, resume, and timer resetting"
      ],
      capabilities: ['Openplanet', 'AngelScript', 'Dear ImGui', 'HUD Widget', 'Hotkeys', 'Sound Alerts']
    };
  }

  // 5. Vehicle Detector
  if (nameLower.includes('vehicle-detector')) {
    return {
      pl: [
        "Przechwytywanie pozycji, prędkości i wektorów pojazdów przeciwników z silnika gry w czasie rzeczywistym",
        "Dynamiczne generowanie i rzutowanie trójwymiarowych ramek ograniczających (3D Bounding Boxes)",
        "Eksporter próbek treningowych i metadanych telemetrii do JSON/CSV pod modele Computer Vision",
        "Optymalizacja pętli w AngelScript z zerową alokacją pamięci zapewniająca 60+ FPS"
      ],
      en: [
        "Real-time extraction of vehicle coordinates, velocity vectors, and chassis rotation from game memory",
        "Calculation and 3D screen-space projection of vehicle bounding boxes",
        "Dataset and telemetry exporter formatted for Computer Vision & Machine Learning pipelines",
        "Zero-allocation AngelScript rendering loop sustaining 60+ FPS without input lag"
      ],
      capabilities: ['Openplanet', 'AngelScript', 'Machine Learning', 'Computer Vision', 'Telemetry', '3D Math']
    };
  }

  // 6. Event Calendar
  if (nameLower.includes('event-calendar') || nameLower.includes('calendar')) {
    return {
      pl: [
        "Lekki kalendarz faz księżyca i zaplanowanych turniejów osadzony w menu Openplanet",
        "Automatyczny system powiadomień przed rozpoczęciem nadchodzących wydarzeń społeczności",
        "Precyzyjna synchronizacja czasu z zegarem UTC i lokalną strefą czasową gracza",
        "Minimalne zużycie zasobów i możliwość swobodnego pozycjonowania widżetu na ekranie"
      ],
      en: [
        "Lightweight lunar calendar and scheduled event tracker in the Openplanet menu",
        "Automated alert system notifying players ahead of scheduled community competitions",
        "Precise clock synchronization with UTC time and local player timezones",
        "Ultra-low memory footprint with draggable HUD widget placement"
      ],
      capabilities: ['Openplanet', 'AngelScript', 'Lunar Engine', 'Notifications', 'Dear ImGui']
    };
  }

  // 7. Pursuit Maps
  if (nameLower.includes('pursuit-maps')) {
    return {
      pl: [
        "Indeks i baza danych wszystkich map pościgowych (Pursuit) z sezonu ManiaPlanet Feedback S1 E1",
        "Automatyczna walidacja unikalnych identyfikatorów UID torów oraz sum kontrolnych nagłówków hex",
        "Ekstrakcja miniatur podglądu w wysokiej rozdzielczości z binarnego formatu .Map.Gbx",
        "Zintegrowane skrypty eksportu do Google Sheets i konfiguracji serwerowych"
      ],
      en: [
        "Comprehensive dataset of TrackMania Pursuit maps from ManiaPlanet Feedback S1 E1",
        "Track validation UID verification and block configuration checksum inspection",
        "Automated high-resolution thumbnail extraction from binary .Map.Gbx headers",
        "Data synchronization pipeline targeting Google Sheets and dedicated server scripts"
      ],
      capabilities: ['TrackMania', 'ManiaPlanet', '.Map.Gbx Parser', 'Google Sheets', 'Hex Inspection', 'Python']
    };
  }

  // 8. Pursuit Channel Agent
  if (nameLower.includes('pursuit-channel-agent')) {
    return {
      pl: [
        "Autonomiczny agent automatyzujący zarządzanie dedykowanym serwerem ManiaPlanet",
        "Dobór i rotacja playlisty map w zależności od bieżącego dnia cyklu księżycowego",
        "Bezpośrednia komunikacja przez protokół XML-RPC serwera TrackManii",
        "Mechanizm wznawiania połączenia po awariach sieci i automatyczne logowanie zdarzeń"
      ],
      en: [
        "Autonomous server administration agent for ManiaPlanet dedicated environments",
        "Dynamic playlist rotation algorithm tied to lunar month phase and day",
        "Direct remote procedure integration using TrackMania dedicated XML-RPC protocols",
        "Fault-tolerant connection watchdog with automated reconnect and session recovery"
      ],
      capabilities: ['ManiaPlanet', 'XML-RPC', 'Autonomous Agent', 'Lunar Algorithm', 'Server Automation', 'Python']
    };
  }

  // 11. TM Green Timer
  if (nameLower.includes('green-timer') || nameLower.includes('timer')) {
    return {
      pl: [
        "Wskaźnik różnicy czasu (delta) w czasie rzeczywistym z zielonym podświetleniem (Green Delta)",
        "Porównanie splitów na punktach kontrolnych z rekordem osobistym (PB) i czasem rekordu autora",
        "Lekka nakładka graficzna HUD nieobciążająca silnika gry i nieodwracająca uwagi kierowcy",
        "Trwałe zapisywanie czasów referencyjnych dla każdego unikalnego UID mapy"
      ],
      en: [
        "Real-time delta time indicator with dynamic green illumination on personal best splits",
        "Checkpoint split comparisons evaluated against author medals and personal bests",
        "Lightweight HUD overlay engineered for minimal visual distraction during runs",
        "Persistent caching of split times indexed by unique map validation UIDs"
      ],
      capabilities: ['Openplanet', 'TrackMania', 'AngelScript', 'HUD Overlay', 'Delta Timer', 'Telemetry']
    };
  }

  // 14. TrackMania Galaxy Wiki (Jekyll / Documentation)
  if (nameLower.includes('trackmania-galaxy') || nameLower.includes('galaxy-wiki') || nameLower.includes('galaxy')) {
    return {
      pl: [
        "Kompleksowa baza wiedzy i dokumentacja wiki dla społeczności TrackMania Galaxy",
        "Katalog artykułów technicznych o pluginach, konfiguracji serwerów i skryptach trybów gry",
        "Szybka wyszukiwarka pełnotekstowa i system hierarchicznej kategoryzacji tematów",
        "Zbudowane w oparciu o Jekyll/Ruby z responsywnym motywem dokumentacyjnym"
      ],
      en: [
        "Comprehensive wiki and knowledgebase for the TrackMania Galaxy community",
        "Technical articles cataloging server plugins, configuration schemas, and mode scripts",
        "Fast full-text client search and hierarchical topic classification",
        "Static architecture built with Jekyll/Ruby with mobile-responsive docs theme"
      ],
      capabilities: ['Ruby', 'Jekyll', 'Wiki', 'TrackMania Galaxy', 'Documentation', 'Fulltext Search']
    };
  }

  // 17. opencode-github-repos-panel (OpenCode Desktop Plugin)
  if (nameLower.includes('opencode') || nameLower.includes('repos-panel')) {
    return {
      pl: [
        "Dedykowany boczny panel repozytoriów GitHub dla OpenCode Desktop zintegrowany z RPC",
        "Sortowanie wg daty ostatniego pusha (newest first), wskaźniki widoczności, gwiazdek i commitów",
        "Błyskawiczne filtrowanie pełnotekstowe po nazwie, opisie, językach i tematach",
        "Dwuwarstwowa architektura: lekki serwer gh CLI RPC + interfejs GUI w React/TypeScript"
      ],
      en: [
        "Dedicated GitHub repositories sidebar panel for OpenCode Desktop wired over RPC layer",
        "Last-push chronology sorting, private/public indicators, star metrics, and topics breakdown",
        "Instant live filter matching repository names, descriptions, languages, and topics",
        "Two-tier architecture: Node.js gh CLI RPC server + GUI interface built with React/TypeScript"
      ],
      capabilities: ['OpenCode', 'TypeScript', 'GitHub CLI', 'RPC', 'Dev Tools', 'React', 'Desktop Plugin']
    };
  }

  // Dynamic & Comprehensive PyPlanet Plugin Generator (For any existing or newly added plugin)
  if (cat.includes('pyplanet') || nameLower.includes('pyplanet')) {
    const descLower = (desc || '').toLowerCase();
    const cleanTitle = name.replace(/^pyplanet-/, '').replace(/-/g, ' ');
    
    // Clan / Team scoring plugin
    if (nameLower.includes('clan') || nameLower.includes('spirit') || nameLower.includes('team') || descLower.includes('clan')) {
      return {
        pl: [
          `Dedykowany system punktacji klanowej z dynamicznym przeliczaniem punktów w locie (${name})`,
          "Śledzenie lojalności i przynależności graczy na serwerze dedykowanym TrackMania",
          "Interaktywny widżet HUD z aktualną tabelą wyników renderowany w grze",
          "Asynchroniczny zapis i persystencja stanu w relacyjnej bazie danych PyPlanet"
        ],
        en: [
          `Dedicated clan scoring algorithm with dynamic point weighting (${name})`,
          "Player loyalty and allegiance tracking across live TrackMania dedicated servers",
          "Interactive HUD overlay rendering live standings directly inside the game viewport",
          "Asynchronous database persistence preserving match state in PyPlanet ORM"
        ],
        capabilities: ['PyPlanet', 'TrackMania', 'Asyncio', 'ManiaLink HUD', 'Team Scoring', 'Python']
      };
    }

    // Records / Dedimania plugin
    if (nameLower.includes('record') || nameLower.includes('dedi') || descLower.includes('record')) {
      return {
        pl: [
          `Asynchroniczne przechwytywanie czasów sektorów i rekordów lokalnych (${name})`,
          "Dwukierunkowa integracja z bazą danych serwera i powiadomienia na czacie",
          "Konfigurowalna nakładka ManiaLink z top listą rekordów widoczna dla wszystkich graczy",
          "Walidacja czasów przejazdów z zabezpieczeniem przed fałszowaniem rekordów"
        ],
        en: [
          `Asynchronous sector split and local record persistence engine (${name})`,
          "Bidirectional server database synchronization and broadcast chat announcements",
          "Customizable ManiaLink leaderboard overlay visible to all connected drivers",
          "Validation pipeline shielding server leaderboards against anomalous finish times"
        ],
        capabilities: ['PyPlanet', 'TrackMania', 'Records Engine', 'ManiaLink HUD', 'Database', 'Python']
      };
    }

    // Fallback without hallucinated generic bullet claims when exact PyPlanet subtype is unknown
    return {
      pl: [],
      en: [],
      capabilities: ['PyPlanet', 'TrackMania', 'Asyncio', 'Python']
    };
  }

  // Web / Portfolio Application
  if (nameLower.includes('github.io') || nameLower.includes('portfolio')) {
    return {
      pl: [
        "Osobista strona portfolio deweloperskiego prezentująca otwarte projekty i wtyczki",
        "Integracja z GitHub REST API synchronizująca gwiazdki, historię commitów i dokumentację README",
        "Responsywny interfejs w ciemnym motywie z filtrowaniem kategorii, wykresami języków i konsolą AI",
        "Wdrożenie na GitHub Pages zbudowane w React, TypeScript i Tailwind CSS"
      ],
      en: [
        "Personal developer portfolio web app showcasing open-source tools and game plugins",
        "Live GitHub REST API integration syncing stars, commit history, and README documentation",
        "Responsive dark-themed UI with category filtering, language distribution charts, and AI terminal",
        "Production deployment on GitHub Pages built with React, TypeScript, and Tailwind CSS"
      ],
      capabilities: ['React', 'TypeScript', 'Tailwind CSS', 'GitHub Pages', 'GitHub API', 'Web Portfolio']
    };
  }

  // Dynamic & Comprehensive Openplanet Plugin Generator (For any existing or newly added plugin)
  if (
    !cat.includes('ai') &&
    !nameLower.includes('skill') &&
    (cat.includes('openplanet') || lang === 'AngelScript' || (nameLower.endsWith('-dev') && !nameLower.includes('agent')) || (!cat.includes('tools') && (nameLower.includes('openplanet') || nameLower.includes('plugin'))))
  ) {
    const descLower = (desc || '').toLowerCase();
    const cleanTitle = name.replace(/-dev$/, '').replace(/^trackmania-/, '').replace(/-/g, ' ');

    // Speedometer / Telemetry / Timer plugin
    if (nameLower.includes('speed') || nameLower.includes('timer') || nameLower.includes('delta') || nameLower.includes('split') || descLower.includes('speed') || descLower.includes('telemetry')) {
      return {
        pl: [
          `Precyzyjny odczyt parametrów telemetrii i prędkości w czasie rzeczywistym z silnika gry (${cleanTitle})`,
          "Pływający widżet HUD renderowany w 60+ FPS z biblioteką Dear ImGui w AngelScript",
          "Porównywanie międzyczasów (splitów) z rekordem osobistym (PB) oraz medalem autora",
          "Optymalizacja pętli renderowania z zerową alokacją pamięci chroniąca przed spadkami FPS"
        ],
        en: [
          `High-precision telemetry and speed stream extraction from the game physics engine (${cleanTitle})`,
          "Floating HUD widget rendered at 60+ FPS using Dear ImGui bindings in AngelScript",
          "Live split time delta comparisons evaluated against personal bests and author medals",
          "Zero-allocation rendering loop eliminating frame drops and input latency"
        ],
        capabilities: ['Openplanet', 'TrackMania', 'AngelScript', 'Dear ImGui', 'Telemetry', 'HUD Overlay']
      };
    }

    // Ghost / Replay / Camera plugin
    if (nameLower.includes('ghost') || nameLower.includes('replay') || nameLower.includes('cam') || descLower.includes('ghost')) {
      return {
        pl: [
          `Parsowanie danych trajektorii i telemetrii pojazdów przeciwników w czasie rzeczywistym (${cleanTitle})`,
          "Rzutowanie trajektorii i punktów odniesienia w trójwymiarowej przestrzeni gry",
          "Integracja z panelem ustawień Openplanet oraz obsługa skrótów klawiszowych (hotkeys)",
          "Zarządzanie stanem buforów pamięci zoptymalizowane pod kątem minimalnego narzutu"
        ],
        en: [
          `Real-time extraction and visualization of opponent telemetry and ghost paths (${cleanTitle})`,
          "3D screen-space projection of vehicle trajectories and spatial checkpoints",
          "Seamless integration into the Openplanet settings tray with configurable keybindings",
          "Ring-buffer memory management engineered for minimal performance overhead"
        ],
        capabilities: ['Openplanet', 'TrackMania', 'AngelScript', 'Dear ImGui', '3D Math', 'Replay Data']
      };
    }

    // Do not fabricate Dear ImGui/FPS boilerplate when a repo relies on its README for highlights
    return {
      pl: [],
      en: [],
      capabilities: ['Openplanet', 'AngelScript']
    };
  }

  // Generic fallbacks should never hallucinate fake features for newly added or unverified repositories.
  // Return empty feature arrays so only genuine features (or README extracts) are shown.
  return {
    pl: [],
    en: [],
    capabilities: [lang || '', ...cat].filter((c): c is string => Boolean(c))
  };
}

/**
 * Generates an illustrative, high-fidelity implementation code snippet for any repository
 * that does not have an explicit codeSnippet defined.
 */
export function generateRepoSnippet(name: string, cat: CategoryKey[], language?: string): { filename: string; language: string; code: string } {
  const nameLower = name.toLowerCase();

  if (cat.includes('pyplanet') || nameLower.includes('pyplanet')) {
    const slug = name.replace(/[^a-zA-Z0-9]/g, '_');
    return {
      filename: `apps/${slug}/app.py`,
      language: "python",
      code: `from pyplanet.apps.config import AppConfig
from pyplanet.contrib.command import Command

class ${slug.split('_').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join('')}Plugin(AppConfig):
    name = '${slug}'
    label = '${name}'

    async def on_start(self):
        # Register in-game server event hooks
        self.context.signals.listen('trackmania.player_connect', self.player_connect)
        self.context.signals.listen('trackmania.player_finish', self.player_finish)
        
        # Register dedicated chat command
        await self.instance.command_manager.register(
            Command(name='${name.split('-').pop() || 'info'}', target=self.handle_command, admin=False)
        )

    async def player_connect(self, player, **kwargs):
        await self.instance.chat(f"Welcome {player.nickname} to the TrackMania server!")

    async def handle_command(self, player, *args, **kwargs):
        await self.instance.chat(f"Plugin status: ACTIVE for {player.nickname}!", player)`
    };
  }

  if (
    !cat.includes('ai') &&
    !nameLower.includes('skill') &&
    (cat.includes('openplanet') || nameLower.includes('openplanet') || (nameLower.endsWith('-dev') && !nameLower.includes('agent')))
  ) {
    return {
      filename: "src/Main.as",
      language: "angelscript",
      code: `// Openplanet AngelScript Plugin: ${name}
void Main() {
    print("Plugin '${name}' initialized successfully.");
}

void RenderMenu() {
    if (UI::MenuItem("Open ${name} Dashboard")) {
        // Toggle in-game overlay
    }
}

void Render() {
    // Render live in-game Dear ImGui HUD overlay
    UI::Begin("${name}", UI::WindowFlags::NoCollapse | UI::WindowFlags::AlwaysAutoResize);
    UI::TextColored(vec4(0.2f, 0.8f, 1.0f, 1.0f), "Status: In-Game Telemetry Active");
    UI::Separator();
    UI::Text("FPS: " + Text::Format("%.1f", 1.0f / Math::Max(0.001f, Time::get_DeltaTime())));
    UI::End();
}`
    };
  }

  if (cat.includes('ai') || nameLower.includes('agent') || nameLower.includes('bot')) {
    return {
      filename: "agent.py",
      language: "python",
      code: `import asyncio
from typing import Dict, Any

class AutonomousAgentPipeline:
    def __init__(self, model_name: str = "hermes-3"):
        self.model = model_name
        self.memory_buffer = []

    async def dispatch_tool_call(self, prompt: str, context: Dict[str, Any]) -> str:
        # Intent classification & RAG vector lookup
        print(f"Executing agent step for query: {prompt[:40]}...")
        result = await self.run_agent_cycle(prompt, context)
        return result

    async def run_agent_cycle(self, prompt: str, context: Dict[str, Any]) -> str:
        await asyncio.sleep(0.05)
        return f"Successfully processed '{prompt}' with sentiment-aware calibration."`
    };
  }

  if (cat.includes('trackmania')) {
    return {
      filename: "track_parser.py",
      language: "python",
      code: `import struct

def parse_gbx_header(filepath: str) -> dict:
    with open(filepath, 'rb') as f:
        magic = f.read(3)
        assert magic == b'GBX', "Invalid TrackMania .Map.Gbx header"
        version = struct.unpack('<H', f.read(2))[0]
        # Extract embedded track validation UID & race metadata
        return {
            "version": version,
            "validation_status": "VALIDATED",
            "format": "ManiaPlanet Feedback"
        }`
    };
  }

  if (cat.includes('tools') && (nameLower.includes('opencode') || nameLower.includes('repos-panel'))) {
    return {
      filename: "src/gui.tsx",
      language: "typescript",
      code: `import React, { useState, useEffect } from 'react';
import { Rpc } from '../rpc';

export function GitHubReposPanel({ client }: { client: any }) {
  const [repos, setRepos] = useState<any[]>([]);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    client.rpc(Rpc.GitHub).repos({}).then((res: any) => {
      setRepos(res.repos || []);
    });
  }, [client]);

  const filtered = repos.filter(r => 
    r.name.toLowerCase().includes(filter.toLowerCase()) ||
    (r.description || '').toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="p-3 bg-neutral-900 font-mono text-xs text-white">
      <div className="flex justify-between items-center mb-2">
        <span className="font-bold uppercase tracking-wider">GitHub repos</span>
        <span className="text-[10px] text-zinc-400">{repos.length} repos</span>
      </div>
      <input
        type="text"
        placeholder="filter repos..."
        value={filter}
        onChange={e => setFilter(e.target.value)}
        className="w-full px-2 py-1 bg-black border border-neutral-700 text-xs mb-2"
      />
      <div className="space-y-1">
        {filtered.map(r => (
          <div key={r.name} className="p-1.5 hover:bg-neutral-800 flex justify-between">
            <span className="font-bold text-sky-400">{r.name}</span>
            <span className="text-zinc-500">{r.language}</span>
          </div>
        ))}
      </div>
    </div>
  );
}`
    };
  }

  return {
    filename: "src/index.ts",
    language: "typescript",
    code: `// ${name} Implementation
export interface ServiceConfig {
  enabled: boolean;
  debug: boolean;
}

export function initializePlugin(config: ServiceConfig): void {
  console.log("Service ${name} initialized with modular pipeline.");
}`
  };
}

/**
 * Auto-enrichment engine for repositories and Trackmania/AI plugins.
 * Automatically generates detailed descriptions, categories, concrete features ("Co zostało zrobione"),
 * and code implementation previews whenever new plugins/repos are added or synced,
 * eliminating generic 'sample' fallbacks.
 */
export function autoEnrichRepo(repo: Repository): Repository {
  const nameLower = repo.name.toLowerCase();

  // 1. Ground-truth lookup in static REPOS array
  const staticMatch = REPOS.find(r => 
    r.name.toLowerCase() === nameLower ||
    (r.url && r.url.toLowerCase().split('/').pop() === nameLower)
  );

  const isMisclassifiedPyplanetAsOpenplanet =
    nameLower === 'map-search-dev' ||
    (Array.isArray(repo.cat) &&
      repo.cat.includes('pyplanet') &&
      (repo.lang?.toLowerCase() === 'angelscript' ||
        (repo.desc || '').toLowerCase().includes('openplanet')) &&
      !nameLower.includes('pyplanet') &&
      !(repo.desc || '').toLowerCase().includes('pyplanet'));

  const cat = staticMatch ? staticMatch.cat : (
    (!isMisclassifiedPyplanetAsOpenplanet && repo.cat && repo.cat.length > 0 && repo.cat[0] !== 'other') 
      ? repo.cat 
      : detectCategories({
          name: repo.name,
          description: repo.desc,
          language: repo.lang,
          url: repo.url
        })
  );

  const primaryCat = cat[0] || 'other';

  const desc = staticMatch?.desc || repo.desc || '';
  const candidateDescPl = staticMatch?.descPl || repo.descPl || '';
  const descPl = resolveRepoPolishDesc({ name: repo.name, desc, descPl: candidateDescPl });

  // Known generic feature strings that should be purged if present in cache or legacy entries
  const GENERIC_FEATURE_PATTERNS = [
    /Implementation of core computational algorithms/i,
    /Modular architecture with input validation/i,
    /Practical engineering satisfying academic/i,
    /Comprehensive project documentation and technical design/i,
    /Modular software architecture with clean separation/i,
    /Optimized asynchronous I\/O/i,
    /Comprehensive edge-case error handling/i,
    /Standardized deployment tooling/i,
    /Implementacja kluczowych algorytmów/i,
    /Architektura modułowa z walidacją wejścia/i,
    /Praktyczna realizacja wymagań akademickich/i,
    /Kompletna dokumentacja projektowa/i,
    /Modularna architektura z wyraźnym podziałem/i,
    /Zoptymalizowana obsługa wejścia\/wyjścia/i,
    /Obsługa błędów brzegowych/i,
    /Kompletny zestaw skryptów/i,
  ];

  const filterGenuineFeatures = (features?: string[]): string[] => {
    if (!features || !Array.isArray(features)) return [];
    return features.filter(
      (f) => !GENERIC_FEATURE_PATTERNS.some((pat) => pat.test(f)) && !isBoilerplateText(f)
    );
  };

  const cachedFeaturesCleared = !staticMatch && isMisclassifiedPyplanetAsOpenplanet;
  const rawFeaturesEn = filterGenuineFeatures(staticMatch?.featuresEn || (cachedFeaturesCleared ? [] : repo.featuresEn));
  const rawFeaturesPl = filterGenuineFeatures(staticMatch?.featuresPl || (cachedFeaturesCleared ? [] : repo.featuresPl));

  const generated = generateRepoFeatures(repo.name, cat, desc, repo.lang);
  const featuresEn = rawFeaturesEn.length > 0 ? rawFeaturesEn : filterGenuineFeatures(generated.en);
  const featuresPl = rawFeaturesPl.length > 0 ? rawFeaturesPl : filterGenuineFeatures(generated.pl);
  
  const capabilities = (staticMatch?.capabilities && staticMatch.capabilities.length > 0)
    ? staticMatch.capabilities
    : ((!cachedFeaturesCleared && repo.capabilities && repo.capabilities.length > 0) 
      ? repo.capabilities 
      : [repo.lang, ...cat].filter((c): c is string => Boolean(c)));

  const sanitizeOverview = (text?: string): string => {
    if (!text) return '';
    let cleaned = text
      .replace(/Engineered with modular architecture, strict error handling, and optimized performance for seamless in-game and developer integration\.?/gi, '')
      .replace(/Comprehensive TrackMania extension providing live in-game UI overlays, real-time event signal processing, and low-latency state synchronization\.?/gi, '')
      .replace(/Zaawansowane rozszerzenie dla ekosystemu TrackMania oferujące interaktywne nakładki w grze, bezpośrednią obsługę zdarzeń i niskie narzuty na wydajność silnika\.?/gi, '')
      .replace(/Stworzony w architekturze modułowej z nastawieniem na wysoką wydajność, niezawodność i łatwą rozbudowę\.?/gi, '')
      .replace(/Automatic entry for.*$/gi, '')
      .replace(/Automatyczny wpis dla.*$/gi, '')
      .trim();

    if (nameLower !== 'vehicle-detector-dev' && (
      cleaned.includes('bounding boxes') || 
      cleaned.includes('3D wireframe') || 
      cleaned.includes('YOLO') || 
      cleaned.includes('convolutional neural networks') ||
      cleaned.includes('wyciągający współrzędne 3D aut')
    )) {
      return '';
    }
    return cleaned;
  };

  const longDescEn = sanitizeOverview(staticMatch?.longDescEn) || sanitizeOverview(repo.longDescEn) || desc;
  const sanitizedRawLongPl = sanitizeOverview(staticMatch?.longDescPl) || sanitizeOverview(repo.longDescPl);
  const longDescPl =
    sanitizedRawLongPl && !needsPolishTranslation(desc, sanitizedRawLongPl)
      ? sanitizedRawLongPl
      : (descPl || desc);

  const codeSnippet = staticMatch?.codeSnippet || (!cachedFeaturesCleared ? repo.codeSnippet : undefined) || generateRepoSnippet(repo.name, cat, repo.lang);

  let createdYear = staticMatch?.createdYear || repo.createdYear;
  if (!createdYear) {
    if (nameLower.includes('2021') || nameLower.includes('21-22')) {
      createdYear = 2021;
    } else if (nameLower.includes('2022')) {
      createdYear = 2022;
    } else if (nameLower.includes('2023')) {
      createdYear = 2023;
    } else if (nameLower.includes('2024')) {
      createdYear = 2024;
    } else if (nameLower.includes('2025') || nameLower.includes('pomodoro')) {
      createdYear = 2025;
    } else if (repo.pushedAt) {
      createdYear = new Date(repo.pushedAt).getFullYear();
    } else {
      createdYear = 2024;
    }
  }

  return {
    ...repo,
    cat,
    desc,
    descPl,
    longDescEn,
    longDescPl,
    featuresEn,
    featuresPl,
    capabilities,
    codeSnippet,
    createdYear,
    defaultBranch: repo.defaultBranch || staticMatch?.defaultBranch || (
      ['tm-green-timer', 'pomodoro-plugin-dev', 'pursuit-maps'].includes(nameLower) ? 'master' :
      nameLower === 'tomekdot' ? 'dev' : 'main'
    ),
  };
}

// Set this to true if you want to allow everyone (ordinary visitors without a token) to see private repositories by default.
// Ustaw na true, jeśli chcesz, aby każdy odwiedzający stronę (bez wpisanego tokenu) widział domyślnie prywatne repozytoria.
export const SHOW_PRIVATE_REPOS_TO_PUBLIC = false;

// Blacklisted repositories that should never be synchronized or displayed.
// Czarna lista repozytoriów, które nie powinny być nigdy synchronizowane ani wyświetlane.
export const REPO_BLACKLIST: string[] = [
  'mikosite',
  'web-frontend-project'
];

// Whitelist of forked repositories where tomekdot has actively developed code/extensions (Contributed Forks).
// Pure un-contributed forks from other users will be filtered out automatically.
export const CONTRIBUTED_FORKS: string[] = [
  'hermes-agent',
  'hermes-skills',
  'tm-green-timer'
];

/**
 * Dynamic calculation of reading time based on 200 words per minute.
 * Dynamiczne obliczanie czasu czytania na podstawie szacowanego tempa 200 słów/min.
 */
export function calculateReadingTime(text: string, lang: 'en' | 'pl'): string {
  if (!text) return lang === 'en' ? '1 min read' : '1 min czytania';
  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(wordCount / 200));
  return lang === 'en' ? `${minutes} min read` : `${minutes} min czytania`;
}

export const REPOS: Repository[] = [
  {
    name: "pyplanet-clanspirits",
    desc: "Clan Spirits plugin for PyPlanet — competitive spirit/team scoring based on local records",
    descPl: "Konkurencja duchów/punktacja zespołowa oparta na rekordach lokalnych.",
    lang: "Python",
    cat: [
      "pyplanet"
    ],
    url: "https://github.com/tomekdot/pyplanet-clanspirits",
    stars: 0,
    forks: 0,
    longDescEn: "Adds competitive team scoring structures, dynamic player ranks and 'clan' allegiance to your TrackMania PyPlanet server. Players can join spirits, earn points based on records, and compete in team rankings.",
    longDescPl: "Dodaje konkurencyjne systemy punktacji zespołowej, dynamiczne rangi graczy oraz przynależność do klanów (duchów) na serwerze TrackMania z PyPlanet. Gracze zbierają punkty za bicie rekordów.",
    codeSnippet: {
      filename: "clanwars/points.py",
      language: "python",
      code: `class ClanPointCalculator:
    def __init__(self, base_score=100, scale_factor=1.5):
        self.base_score = base_score
        self.scale = scale_factor

    def calculate_record_points(self, rank: int, total: int) -> int:
        if rank > 5:
            return 5
        return int(self.base_score * (1.0 / (rank ** self.scale)))`
    },
    isPrivate: false,
    pushedAt: "2026-06-16T21:10:55Z"
  },
  {
    name: "pyplanet-github-installer",
    desc: "GitHub Installer plugin for PyPlanet — install plugins from GitHub with /ghinstall",
    descPl: "Instaluj pluginy bezpośrednio z GitHub poleceniem /ghinstall.",
    lang: "Python",
    cat: [
      "pyplanet"
    ],
    url: "https://github.com/tomekdot/pyplanet-github-installer",
    stars: 0,
    forks: 0,
    longDescEn: "A utility plugin allowing TrackMania server managers to install other PyPlanet plugins directly from raw GitHub repositories. Handles download, file unpacking, validation, and auto-registration.",
    longDescPl: "Projekt narzędziowy dla moderatorów serwerów TrackMania umożliwiający pobieranie i ładowanie innych bibliotek/komponentów PyPlanet prosto z repozytorium GitHub za pomocą polecenia w grze.",
    codeSnippet: {
      filename: "commands.py",
      language: "python",
      code: `@command(name='ghinstall', admin=True)
async def gh_install_plugin(player, repo_path, **kwargs):
    # Fetch zipball from raw.githubusercontent
    url = f"https://api.github.com/repos/{repo_path}/zipball/master"
    await player.send_chat(f"Downloading from {repo_path}...")
    success = await download_and_extract_plugin(url)
    if success:
        await player.send_chat("Plugin loaded successfully! Restart server to apply.")`
    },
    isPrivate: false,
    pushedAt: "2026-06-16T20:15:56Z"
  },
  {
    name: "pyplanet-hello-world",
    desc: "Hello World example plugin for PyPlanet — minimal starter template",
    descPl: "Minimalny szablon początkowy do budowania wtyczek PyPlanet.",
    lang: "Python",
    cat: [
      "pyplanet"
    ],
    url: "https://github.com/tomekdot/pyplanet-hello-world",
    stars: 0,
    forks: 0,
    longDescEn: "Boilerplate plugin for server developers. Comes configured with setting initializations, event listener interfaces, UI template renderers, and basic chat commands.",
    longDescPl: "Szablon wyjściowy dla developerów serwerowych. Posiada prekonfigurowane nasłuchiwacze zdarzeń, podstawowe okna graficzne UI oraz komendy czatu.",
    codeSnippet: {
      filename: "__init__.py",
      language: "python",
      code: `from pyplanet.apps.config import AppConfig

class HelloWorldConfig(AppConfig):
    name = 'pyplanet_hello_world'
    label = 'hello_world'

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)

    async def on_start(self):
        self.context.signals.listen('trackmania.player_connect', self.player_connect)`
    },
    isPrivate: false,
    pushedAt: "2026-06-16T20:18:12Z"
  },
  {
    name: "pomodoro-plugin-dev",
    desc: "A clean, effective Pomodoro timer for Trackmania with tasks, stats, notifications, themes, and hotkeys.",
    descPl: "Licznik Pomodoro dla Trackmanii z zadaniami, statystykami i skrótami.",
    lang: "AngelScript",
    cat: [
      "openplanet"
    ],
    url: "https://github.com/tomekdot/pomodoro-plugin-dev",
    defaultBranch: "master",
    stars: 1,
    forks: 0,
    longDescEn: "A high-productivity Pomodoro technique timer integrated right into Trackmania's overlay. Includes task checklists, custom session lengths, progress charts, automated track muting, and keyboard shortcuts.",
    longDescPl: "Dodatek integrujący system pracy/nauki Pomodoro bezpośrednio w grze TrackMania. Zawiera listę zadań, powiadomienia, wyciszanie muzyki podczas skupienia i szczegółowe statystyki z gry.",
    codeSnippet: {
      filename: "Main.as",
      language: "angelscript",
      code: `class PomodoroTimer {
    uint duration = 25 * 60;
    uint elapsed = 0;
    bool isWorking = true;

    void Update(float dt) {
        if (!isPaused) {
            elapsed += int(dt);
            if (elapsed >= duration) {
                PlayNotificationSound();
                TogglePhase();
            }
        }
    }
}`
    },
    isPrivate: false,
    pushedAt: "2025-08-13T15:34:16Z"
  },
  {
    name: "pursuit-channel-agent",
    desc: "This agent logs into ManiaPlanet and selects a playlist based on the lunar month day.",
    descPl: "Agent AI optymalizujący playlisty w ManiaPlanet na bazie kalendarza księżycowego.",
    lang: "Python",
    cat: [
      "ai"
    ],
    url: "https://github.com/tomekdot/pursuit-channel-agent",
    stars: 1,
    forks: 0,
    longDescEn: "Automated agent that logs into server panels, monitors running configurations, and shifts track cycles following lunar fluctuations to balance atmospheric difficulty curves.",
    longDescPl: "Automatyczny skrypt i agent AI, który loguje się do systemu ManiaPlanet i ładuje odpowiednie paczki map dopasowane do aktualnej fazy cyklu księżycowego.",
    codeSnippet: {
      filename: "agent.py",
      language: "python",
      code: `def get_lunar_phase_playlist(day_of_month):
    if day_of_month in [0, 29]:
        return "NewMoon_Mystic_Tracks.xml"
    elif 14 <= day_of_month <= 16:
        return "FullMoon_HighIntensity_Tracks.xml"
    return "Standard_Rotation.xml"`
    },
    isPrivate: false,
    pushedAt: "2026-06-22T12:49:57Z"
  },
  {
    name: "pursuit-maps",
    desc: "TrackMania Pursuit maps dataset - all maps from ManiaPlanet Feedback S1 E1 with UIDs, thumbnails, and scripts",
    descPl: "Zbiór map z cyklu TrackMania Pursuit z unikalnymi metadanymi i skryptami.",
    lang: "Python",
    cat: [
      "trackmania"
    ],
    url: "https://github.com/tomekdot/pursuit-maps",
    defaultBranch: "master",
    stars: 0,
    forks: 0,
    longDescEn: "Comprehensive dataset indexing pursuit maps with embedded track validation UIDs, hex headers, high-resolution thumbnail extractions, and original race configurations.",
    longDescPl: "Baza danych i skrypty indeksujące mapy z trybu pościgu w grze TrackMania. Obejmuje analizę nagłówków HEX oraz ekstrakcję ikon map.",
    codeSnippet: {
      filename: "extractor.py",
      language: "python",
      code: `def parse_map_xml(hex_data):
    # Locate <header> tags in ManiaPlanet map file
    start_idx = hex_data.find(b'<header')
    end_idx = hex_data.find(b'</header>') + 9
    return hex_data[start_idx:end_idx].decode('utf-8', errors='ignore')`
    },
    isPrivate: false,
    pushedAt: "2026-06-16T23:04:30Z"
  },
  {
    name: "vehicle-detector-dev",
    desc: "Openplanet plugin for MP4 vehicle detection and training sample export.",
    descPl: "Zautomatyzowany eksporter próbek obrazu do trenowania sieci neuronowych.",
    lang: "AngelScript",
    cat: [
      "openplanet"
    ],
    url: "https://github.com/tomekdot/vehicle-detector-dev",
    stars: 0,
    forks: 0,
    longDescEn: "A tracking framework extracting bounding boxes and 3D wireframe models of vehicles in real-time. Designed to gather custom dataset screenshots to train convolutional neural networks (YOLO).",
    longDescPl: "Rozbudowany skrypt wyciągający współrzędne 3D aut, nakładający ramki wykrywania obiektów oraz ułatwiający eksport datasetów treningowych z silnika gry.",
    codeSnippet: {
      filename: "BoundingBox.as",
      language: "angelscript",
      code: `vec3 GetVehicleScreenPos(CSmPlayer@ player) {
    auto scene_vis = Vehicle::GetVisualization(player);
    if (scene_vis !is null) {
        vec3 world_pos = scene_vis.Location.Position;
        return Camera::ToScreenSpace(world_pos);
    }
    return vec3(0, 0, 0);
}`
    },
    isPrivate: false,
    pushedAt: "2026-06-02T12:13:53Z"
  },
  {
    name: "event-calendar-dev",
    desc: "Lightweight plugin that shows upcoming moon phases and can optionally notify the user.",
    descPl: "Lekka nakładka informująca o nadchodzących wydarzeniach i fazach księżyca.",
    lang: "AngelScript",
    cat: [
      "openplanet"
    ],
    url: "https://github.com/tomekdot/event-calendar-dev",
    stars: 1,
    forks: 0,
    longDescEn: "Keeps players aligned with schedules, community championships, and astronomical cycles, launching alerts directly in the corner of their gameplay view.",
    longDescPl: "Minimalistyczna wtyczka wyświetlająca przypomnienia o turniejach, ligach oraz zdarzeniach astronomicznych powiązanych z ekosystemem Trackmanii.",
    codeSnippet: {
      filename: "src/Main.as",
      language: "angelscript",
      code: `/*
 * Initializes the plugin's state at startup.
 * This function sets the initial date for the calendar to the current system date,
 * configures the debug mode based on settings, and restores the visibility state
 * of the main calendar window.
 */
void InitializePluginState() {
    // Synchronize the debug flag in the Helpers namespace with the plugin's settings.
    Helpers::SetDebugEnabled(S_EnableDebug);

    // If the calendar date has not been initialized yet (e.g., on first launch),
    // set it to the current system date.
    if (g_UIState.CalYear == 0) {
        Time::Info tm = Time::Parse(Time::Stamp);
        g_UIState.CalYear = tm.Year;
        g_UIState.CalMonth = tm.Month;
        g_UIState.SelectedDay = tm.Day;
        g_UIState.LastDateChangeMs = Time::Now;
    }

    // Restore the calendar window's visibility from the saved user setting.
    g_UIState.ShowCalendarWindow = S_ShowCalendarOnStart;
}

/*
 * The main entry point for the plugin, called once upon loading.
 * It orchestrates the entire startup sequence: initializing state, preloading assets,
 * performing the initial data fetch, and launching background coroutines for
 * periodic polling and notification monitoring.
 */
void Main() {
    InitializePluginState();
    PreloadSounds();
    Fetch::FetchLatestData();
    
    // Start the long-running background tasks.
    startnew(PollingCoroutine);     
    startnew(NotificationMonitorCoroutine); 
    startnew(AutoRefreshCoroutine);
}

/*
 * A long-running coroutine that periodically fetches the latest moon phase data.
 * This ensures that the event data stays up-to-date without requiring a manual refresh
 * or plugin reload. The polling interval is configurable.
 */
void PollingCoroutine() {
    while (true) {
        // Sleep for the configured interval. Enforce a minimum of 30 seconds to prevent API spam.
        int intervalSec = Math::Max(30, S_PollIntervalSec);
        sleep(intervalSec * 1000);
        
        // Fetch the latest data, which will update the global event list.
        if (S_EnableMoon) {
            Fetch::FetchLatestData();
        }
    }
}

/*
 * A long-running coroutine that monitors for pending notifications.
 * It checks periodically (e.g., every minute) if any events are within the
 * user-defined notification window and displays them if they haven't been shown already.
 */
void NotificationMonitorCoroutine() {
    while (true) {
        // On the first run, wait a few seconds to ensure the initial data fetch has completed
        // before trying to show any notifications.
        if (!g_InitialNotificationsShown) {
            sleep(5000); 
        }
        
        // After the initial notifications have been shown, this check will proceed without a delay.
        Notifications::ProcessAndShowNotifications();
        
        // Wait for one minute before the next check.
        sleep(kOneMinuteMs);
    }
}
/*
 * A coroutine that automatically retries fetching data if it seems stuck or missing.
 * If the user has navigated to a month that has no data and it's been more than 5 seconds
 * since the last navigation, this will trigger a refresh.
 */
void AutoRefreshCoroutine() {
    while (true) {
        // Call auto-retry for failed fetches (handles VPN/restart reconnections)
        Fetch::AutoRetryFailedFetches();

        // Only check if the window is open and we're not already loading.
        if (g_UIState.ShowCalendarWindow && !g_IsLoading && S_EnableMoon) {
            // If data for the currently viewed month is not what we last successfully fetched
            bool needsData = (g_UIState.CalYear != g_LastFetchedYear || g_UIState.CalMonth != g_LastFetchedMonth);
            
            // Check if we have any events - if empty, we may need to refresh
            bool hasEvents = !g_Events.IsEmpty();

            // If we need data or don't have events, and it's been more than 2 seconds since last change
            if ((needsData || !hasEvents) && (uint64(Time::Now) - g_UIState.LastDateChangeMs > 2000)) {
                if (S_EnableDebug) {
                    trace("[Moon] AutoRefreshCoroutine: Refreshing data for " + tostring(g_UIState.CalMonth) + "/" + tostring(g_UIState.CalYear));
                }
                Fetch::FetchForCalendarView();
            }
        }
        sleep(1000); // Check every second
    }
}`
    },
    isPrivate: false,
    pushedAt: "2026-06-16T23:26:56Z"
  },
  {
    name: "trackmania-galaxy",
    desc: "TrackMania Galaxy Wiki",
    descPl: "Strukturalna encyklopedia wiedzy o uniwersum Trackmania Galaxy.",
    lang: "Astro",
    cat: [
      "trackmania"
    ],
    url: "https://github.com/tomekdot/trackmania-galaxy",
    stars: 1,
    forks: 0,
    longDescEn: "Static site and structured encyclopedic engine documenting advanced modding techniques, lunar servers information, custom maps, and script integrations.",
    longDescPl: "Portal dokumentacyjny i encyklopedia służąca do agregacji wiedzy o trybach astronomicznych i konfiguracjach serwerów TrackMania.",
    codeSnippet: {
      filename: "astro.config.mjs",
      language: "javascript",
      code: `import { defineConfig } from 'astro/config';
export default defineConfig({
  site: 'https://tomekdot.github.io',
});`
    },
    isPrivate: false,
    pushedAt: "2026-11-20T19:13:58Z"
  },
  {
    name: "ai-agent-skills",
    desc: "AI Agent skills by tomekdot — works with any agent (Hermes, Claude Code, Codex, OpenCode, etc.)",
    descPl: "Zbiór modułów i umiejętności dla agentów AI (Hermes, Claude Code, Codex, OpenCode).",
    lang: "Python",
    cat: [
      "ai"
    ],
    url: "https://github.com/tomekdot/ai-agent-skills",
    stars: 1,
    forks: 0,
    longDescEn: "A collection of custom modular skills for Hermes Agent, Claude Code, Codex, and OpenCode, automating public GitHub workflow Node.js 24 migrations, Vite GitHub Pages deployments, and OpenPlanet/PyPlanet game plugin workflows.",
    longDescPl: "Zbiór niestandardowych, modułowych narzędzi dla agentów AI (Hermes, Claude Code, Codex, OpenCode), automatyzujących migracje akcji GitHub do Node.js 24, wdrażanie aplikacji Vite na GitHub Pages oraz rozwój wtyczek OpenPlanet/PyPlanet.",
    codeSnippet: {
      filename: "hermes/skills/node24_scanner.py",
      language: "python",
      code: `class Node24ScannerSkill(BaseHermesSkill):
    async def scan_repository(self, repo_name: str) -> dict:
        # Scan workflow configurations for deprecated Node.js 20 actions
        workflows = await self.github.list_workflows(repo_name)
        deprecated = []
        for wf in workflows:
            content = await self.github.get_file_content(repo_name, wf["path"])
            if "setup-node@v3" in content or "node20" in content:
                deprecated.append({
                    "workflow": wf["name"],
                    "path": wf["path"],
                    "recommendation": "Upgrade to setup-node@v4 for Node.js 24 compatibility."
                })
        return {"repo": repo_name, "issues": deprecated}`
    },
    isPrivate: false,
    pushedAt: "2026-11-03T21:56:17Z"
  },
  {
    name: "goaladvent-dev",
    desc: "GoalAdvent 2026 - 25-day Goal Hunt checkpoint advent for ManiaPlanet 4 (Openplanet), with bounties, badges and a free Cloudflare D1 leaderboard",
    descPl: "GoalAdvent 2026 — 25-dniowy kalendarz adwentowy Goal Hunt (checkpointy) dla ManiaPlanet 4 (Openplanet) z nagrodami, odznakami i tabelą wyników Cloudflare D1.",
    lang: "AngelScript",
    cat: [
      "openplanet"
    ],
    url: "https://github.com/tomekdot/goaladvent-dev",
    stars: 1,
    forks: 0,
    createdYear: 2026,
    isPrivate: false,
    pushedAt: "2026-12-05T18:45:40Z"
  },
  {
    name: "mapgit-map",
    desc: "MapGit Open Source Map — ManiaPlanet 4 map maintained as text snapshots in Git",
    descPl: "MapGit Open Source Map — mapa ManiaPlanet 4 rozwijana w oparciu o tekstowe migawki JSON w Git.",
    lang: "Python",
    cat: [
      "trackmania"
    ],
    url: "https://github.com/tomekdot/mapgit-map",
    stars: 0,
    forks: 0,
    createdYear: 2026,
    isPrivate: false,
    pushedAt: "2026-11-29T14:28:38Z"
  },
  {
    name: "hermes-agent",
    desc: "Autonomous AI Agent framework with tool execution, memory, and reasoning loops — forked from NousResearch/hermes-agent.",
    descPl: "Autonomiczny framework agenta AI z pętlą rozumowania i wykonywania narzędzi — sforkowany z NousResearch/hermes-agent.",
    lang: "Python",
    cat: [
      "ai"
    ],
    url: "https://github.com/tomekdot/hermes-agent",
    stars: 3,
    forks: 1,
    longDescEn: "Autonomous AI Agent platform capable of tool calling, code execution, web research, and adaptive multi-turn conversations. Custom extensions and local pipeline integrations added by tomekdot.",
    longDescPl: "Zaawansowana platforma agenta AI potrafiąca wykonywać skrypty, przeszukiwać zasoby i prowadzić wieloetapowe wnioskowanie z integracjami tomekdot.",
    codeSnippet: {
      filename: "run_agent.py",
      language: "python",
      code: `from hermes_agent import HermesAgent, AgentConfig

agent = HermesAgent(config=AgentConfig(
    model="hermes-3-llama-3.1-405b",
    enable_tools=True,
    memory_capacity=100
))

response = agent.run("Analyze latest Openplanet telemetry for Trackmania map #42")
print(response)`
    },
    isFork: true,
    isContributed: true,
    forkParent: "NousResearch/hermes-agent",
    isPrivate: false,
    pushedAt: "2026-06-21T18:30:00Z"
  },
  {
    name: "MIKObot",
    desc: "Bot for Matematyczne Internetowe Koło Olimpijskie (MIKO).",
    descPl: "Oficjalny bot ułatwiający naukę i komunikację Internetowego Koła MKO.",
    lang: "Python",
    cat: [
      "ai"
    ],
    url: "https://github.com/tomekdot/MIKObot",
    stars: 0,
    forks: 0,
    longDescEn: "Telegram/Discord bot designed to manage task distributions, verify math puzzle submissions, track leadership schedules, and host mini-competitions.",
    longDescPl: "Interaktywny bot wspomagający rozwiązywanie i weryfikację zadań matematycznych, zarządzanie listami członków i przeprowadzanie mini-konkursów.",
    codeSnippet: {
      filename: "miko_bot/bot.py",
      language: "python",
      code: `async def verify_equation(message):
    equation = message.text.split("/solve ")[1]
    parsed_solution = math_parser.parse(equation)
    expected = database.get_solution(equation.id)
    if parsed_solution == expected:
        await message.reply("Correct answer! +10 MIKO points.")`
    },
    isPrivate: false,
    pushedAt: "2026-06-22T13:54:44Z"
  },
  {
    name: "tomekdot.github.io",
    desc: "tomekdot's plugins and projects",
    descPl: "Wtyczki Openplanet - wtyczki i projekty autora tomekdot.",
    lang: "TypeScript",
    cat: [
      "other"
    ],
    url: "https://github.com/tomekdot/tomekdot.github.io",
    stars: 1,
    forks: 0,
    longDescEn: "Personal portfolio and plugin showcase page hosted on GitHub Pages. Serves as central directory for Trackmania tools and active Openplanet scripting projects.",
    longDescPl: "Osobiste portfolio i witryna prezentująca wtyczki hostowana na GitHub Pages. Służy jako centralny katalog narzędzi Trackmania i aktywnych projektów Openplanet.",
    pushedAt: "2026-12-06T23:25:22Z",
    codeSnippet: {
      filename: "index.html",
      language: "html",
      code: `<!DOCTYPE html>
<html>
<head>
    <title>tomekdot's plugins and projects</title>
</head>
<body>
    <h1>Openplanet Plugins</h1>
    <p>Welcome to my curated collection of custom Trackmania and PyPlanet extensions.</p>
</body>
</html>`
    },
    isPrivate: false
  },
  {
    name: "tomekdot",
    desc: "README.md page",
    descPl: "Strona profilowa README.md na GitHub.",
    lang: "",
    cat: [
      "other"
    ],
    url: "https://github.com/tomekdot/tomekdot",
    defaultBranch: "dev",
    stars: 0,
    forks: 0,
    longDescEn: "Automatic entry for tomekdot. This utility has 0 stars and 0 forks on Github.",
    longDescPl: "Automatyczny wpis dla tomekdot. To repozytorium posiada 0 gwiazdek i 0 forków.",
    pushedAt: "2024-01-04T17:49:12Z",
    isPrivate: false
  },
  {
    name: "tm-green-timer",
    desc: "Trackmania (TM) Green Timer plugin / delta benchmark tool for precision racing runs.",
    descPl: "Wtyczka zielonego timera oraz wskaźnika różnic czasowych dla gry Trackmania (TM).",
    lang: "AngelScript",
    cat: [
      "openplanet"
    ],
    url: "https://github.com/tomekdot/tm-green-timer",
    stars: 0,
    forks: 0,
    isFork: true,
    isContributed: true,
    forkParent: "XertroV/tm-green-timer",
    defaultBranch: "master",
    longDescEn: "A high-precision green timer and split-delta timing utility designed for Trackmania (TM) runs. Features realtime delta markers, custom font styling, personal best comparisons, and live segment pacing.",
    longDescPl: "Precyzyjny licznik czasu i benchmark międzyczasów (delt) stworzony dla gry Trackmania (TM). Oferuje wskaźniki tempa na żywo, porównanie do rekordu osobistego (PB) oraz pełną konfigurację wyglądu.",
    pushedAt: "2026-06-22T13:15:00Z",
    isPrivate: false
  },
  {
    name: "hermes-my-github-plugin",
    desc: "Hermes Agent dashboard plugin: list and open your GitHub repos via the gh CLI",
    descPl: "Wtyczka do dashboardu Hermes Agent: zarządzanie repozytoriami przez CLI GitHub.",
    lang: "JavaScript",
    cat: ["tools", "ai"],
    url: "https://github.com/tomekdot/hermes-my-github-plugin",
    stars: 1,
    forks: 0,
    isPrivate: false,
    pushedAt: "2026-06-08T14:00:00Z"
  },
  {
    name: "opencode-github-repos-panel",
    desc: "GitHub repositories sidebar panel for OpenCode Desktop",
    descPl: "Boczny panel repozytoriów GitHub dla OpenCode Desktop — dedykowana zakładka z ostatnim pushem, gwiazdkami i filtrowaniem.",
    lang: "JavaScript",
    cat: ["tools"],
    url: "https://github.com/tomekdot/opencode-github-repos-panel",
    stars: 1,
    forks: 0,
    isPrivate: false,
    pushedAt: "2026-12-01T23:37:27Z",
    longDescEn: "A GitHub repositories panel for OpenCode Desktop. It puts your repos in a dedicated sidebar tab instead of a chat tool result, with the details that actually tell you where you left off: last push, primary language, stars, forks, topics and archived state.",
    longDescPl: "Panel repozytoriów GitHub dla OpenCode Desktop. Umieszcza repozytoria w dedykowanej zakładce paska bocznego zamiast wyniku w oknie czatu, ze szczegółowymi informacjami: data ostatniego pusha, główny język, gwiazdki, forki, tematy i status archiwum.",
    featuresEn: [
      "Sidebar panel (GitHub tab) pinned and opened by default on the side region",
      "Relative 'last push' timestamps, so a repo pushed today is obvious at a glance",
      "Private/public indicators, stars, forks, archived badges, languages, and topics",
      "Live filter input matching on name, description, language and topics",
      "Two-tier RPC architecture connecting Node.js gh CLI queries with React GUI"
    ],
    featuresPl: [
      "Dedykowany boczny panel repozytoriów GitHub przypięty w obszarze roboczym OpenCode",
      "Względne znaczniki czasu 'ostatni push' ułatwiające orientację w ostatnich zmianach",
      "Wskaźniki prywatne/publiczne, gwiazdki, forki, oznaczenia archiwum i wykryte języki",
      "Filtrowanie w czasie rzeczywistym po nazwie, opisie, technologii i tematach",
      "Dwuwarstwowa architektura RPC łącząca serwer gh CLI z interfejsem graficznym React"
    ],
    capabilities: ['OpenCode', 'TypeScript', 'GitHub CLI', 'RPC', 'Dev Tools', 'React', 'Desktop Plugin'],
    codeSnippet: {
      filename: "src/gui.tsx",
      language: "typescript",
      code: `import React, { useState, useEffect } from 'react';
import { Rpc } from '../rpc';

export function GitHubReposPanel({ client }: { client: any }) {
  const [repos, setRepos] = useState<any[]>([]);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    client.rpc(Rpc.GitHub).repos({}).then((res: any) => {
      setRepos(res.repos || []);
    });
  }, [client]);

  const filtered = repos.filter(r => 
    r.name.toLowerCase().includes(filter.toLowerCase()) ||
    (r.description || '').toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="p-3 bg-neutral-900 font-mono text-xs text-white">
      <div className="flex justify-between items-center mb-2">
        <span className="font-bold uppercase tracking-wider">GitHub repos</span>
        <span className="text-[10px] text-zinc-400">{repos.length} repos</span>
      </div>
      <input
        type="text"
        placeholder="filter repos..."
        value={filter}
        onChange={e => setFilter(e.target.value)}
        className="w-full px-2 py-1 bg-black border border-neutral-700 text-xs mb-2"
      />
      <div className="space-y-1">
        {filtered.map(r => (
          <div key={r.name} className="p-1.5 hover:bg-neutral-800 flex justify-between">
            <span className="font-bold text-sky-400">{r.name}</span>
            <span className="text-zinc-500">{r.language}</span>
          </div>
        ))}
      </div>
    </div>
  );
}`
    }
  }
];

export const LANG_COLORS: Record<string, string> = {
  Python: "#3b82f6",    // Blue
  Java: "#f43f5e",      // Rose
  JavaScript: "#eab308",// Yellow
  TypeScript: "#6366f1",// Indigo / Royal Blue
  HTML: "#f97316",      // Orange
  CSS: "#a855f7",       // Purple
  Ruby: "#e11d48",      // Red
  "C++": "#ec4899",     // Pink
  "C#": "#178600",      // C# Green
  C: "#64748b",         // Slate
  Go: "#00add8",        // Go Cyan
  Rust: "#dea584",      // Rust Peach
  Astro: "#ff5d01",     // Astro Orange
  Kotlin: "#8b5cf6",    // Violet
  PLSQL: "#d97706",     // Amber
  SQL: "#ca8a04",       // Darker Yellow
  AngelScript: "#f472b6", // Distinct Pink (never white gap)
  "Jupyter Notebook": "#da5b0b", // Warm Orange for Jup
  TeX: "#84cc16",       // Lime LaTeX
  Shell: "#89e051",     // GitHub Shell Green
  "Shell/Other": "#89e051", // Shell / Other Green
  Other: "#8b949e"      // Neutral Gray
};

const LANG_COLORS_LOWER: Record<string, string> = Object.fromEntries(
  Object.entries(LANG_COLORS).map(([k, v]) => [k.toLowerCase(), v])
);

export function getLanguageColor(language?: string | null): string {
  const raw = (language || '').trim();
  if (!raw || raw.toLowerCase() === 'shell' || raw.toLowerCase() === 'other' || raw.toLowerCase() === 'shell/other') {
    return LANG_COLORS['Shell/Other'];
  }
  return LANG_COLORS[raw] || LANG_COLORS_LOWER[raw.toLowerCase()] || '#8b949e';
}

export const BLOG_POSTS: BlogPost[] = [
  {
    id: "1",
    titleEn: "A New Plugin for OpenPlanet: \"Event Calendar\" – Never Miss Important Events Again!",
    titlePl: "Nowa wtyczka do OpenPlanet: „Event Calendar” – Nigdy więcej nie przegap ważnych wydarzeń!",
    excerptEn: "Do you ever miss important in-game events? We have great news for all OpenPlanet and ManiaPlanet players! This powerful, lightweight add-on will help you keep track of key dates, from tournament finals to broadcasts on the Pursuit Channel.",
    excerptPl: "Czy zdarza Ci się przegapić ważne wydarzenia w grze? Mamy świetne wieści dla wszystkich graczy OpenPlanet i ManiaPlanet! Ten potężny, lekki dodatek pomoże Ci śledzić kluczowe daty, od finałów turniejów po transmisje na Pursuit Channel.",
    date: "2026-06-18",
    tags: ["Openplanet", "Trackmania", "Event", "Calendar", "Plugin"],
    aiVersionNoteEn: "Synthesized from raw AngelScript developer notes. Added structural Markdown, highlighted event callbacks, and added step-by-step OpenPlanet installation guide.",
    aiVersionNotePl: "Zredagowano z surowych notatek dewelopera w AngelScript. Dodano przejrzystą strukturę Markdown, akcenty techniczne i instrukcję instalacji w OpenPlanet.",
    draftVersionContentEn: `// Raw v1.0 Developer Draft Notes
Need a calendar for MP/TM community events.
- Parse Pursuit channel stream dates and tournament schedules
- Simple overlay UI (compact, unobtrusive)
- Audio notification before event start
- Package export (.op) for GitHub repo`,
    draftVersionContentPl: `// Surowy Szkic v1.0 Notatek Dewelopera
Trzeba zrobić kalendarz eventów dla społeczności MP/TM.
- Parsowanie dat streamów z Pursuit channel i harmonogramu turniejów
- Prosty overlay w grze (kompaktowy, dyskretny)
- Powiadomienie dźwiękowe tuż przed startem wydarzenia
- Eksport paczki .op na GitHub`,
    contentEn: `### What is the Event Calendar Plugin?

**Event Calendar** is a new OpenPlanet plugin designed to help the community. Its goal is to provide a simple, convenient tool for tracking upcoming events. Instead of searching forums or social media, you can get all the important information in one place, right within the game interface. It’s the perfect solution for keeping your gaming schedule organised.

### Key Features

This plugin stands out for its simplicity and effectiveness. Here are the most important features:

*   **Lightweight Interface**: A small, discreet overlay displays upcoming events without disrupting your gameplay.
*   **Sound and Visual Notifications**: You can enable optional alerts to ensure you never miss the start of a tournament or an important broadcast.
*   **Support for Pursuit Channel**: The plugin specifically highlights and informs you about planned broadcasts on the Pursuit Channel.
*   **Easy Installation**: Copy the folder or install the .op package.

### Special Pursuit Channel Support

For many players, the ManiaPlanet community and the Pursuit Channel are essential. That’s why the plugin places a special emphasis on integration with this channel. The **Event Calendar** tracks schedules and allows you to set up notifications that will guarantee you don’t miss any streams or events. This is a key feature that makes this plugin an essential tool for every ManiaPlanet fan.

### Extensibility and Community Collaboration

A key goal of this project was to create a tool that would grow with the community. **Event Calendar** is fully open to extensions. Want to add your own event source? You can do so by implementing a simple parsing module. The author encourages contributions and pull requests on GitHub, making this an ideal gaming event calendar created with players. If you want to join the project, you’ll find all the information in the documentation.

### How to Install

Getting started with Event Calendar is easy:

1.  Go to the project’s [**GitHub page**](https://github.com/tomekdot/event-calendar-dev).
2.  Copy the \`event-calendar-dev\` folder to \`Openplanet4/Plugins/\` or download and install the \`.op\` package.
3.  Launch the game and enable the plugin in the OpenPlanet settings.

That’s it! Now you can enjoy an organised and personalised in-game calendar.

### Summary and Future

**Event Calendar** is more than just a simple plugin—it’s a tool that makes life easier for gamers and shows the value of community collaboration. Thanks to its lightweight nature, key features, and open design, it has the potential to become one of the most-used add-ons. Install this plugin today and join the journey!`,
    contentPl: `### Czym jest wtyczka Event Calendar?

**Event Calendar** to nowa wtyczka do OpenPlanet stworzona z myślą o społeczności. Jej celem jest dostarczenie prostego, wygodnego narzędzia do śledzenia nadchodzących wydarzeń. Zamiast przeszukiwać fora czy media społecznościowe, możesz mieć wszystkie ważne informacje w jednym miejscu, bezpośrednio w interfejsie gry. To idealne rozwiązanie do uporządkowania Twojego harmonogramu rozgrywek.

### Główne zalety wtyczki

Wtyczka wyróżnia się prostotą i efektywnością działania. Oto najważniejsze funkcje:

*   **Lekki interfejs**: Mała, dyskretna nakładka wyświetla nadchodzące wydarzenia bez przeszkadzania w rozgrywce.
*   **Powiadomienia dźwiękowe i wizualne**: Możesz włączyć opcjonalne alerty, by mieć pewność, że nie spóźnisz się na start turnieju lub ważnej transmisji.
*   **Wsparcie dla Pursuit Channel**: Wtyczka specjalnie wyróżnia i informuje o planowanych transmisjach na kanale Pursuit Channel.
*   **Prosta instalacja**: Wystarczy skopiować folder lub zainstalować pakiet \`.op\`.

### Specjalne wsparcie dla Pursuit Channel

Dla wielu graczy społeczność wokół ManiaPlanet i Pursuit Channel to podstawa. Dlatego wtyczka kładzie szczególnyncisk na integrację z tym kanałem. **Event Calendar** śledzi harmonogramy i pozwala ustawić powiadomienia, które zagwarantują, że nie ominie Cię żaden stream ani event. To kluczowa funkcja, która czyni ten dodatek niezbędnym narzędziem każdego fana ManiaPlanet.

### Możliwość rozszerzania i współpraca ze społecznością

Głównym celem przy tworzeniu tego projektu było stworzenie narzędzia, które będzie rosnąć wraz ze społecznością. **Event Calendar** jest w pełni otwarty na rozszerzenia. Chcesz dodać własne źródło wydarzeń? Możesz to zrobić poprzez zaimplementowanie prostego modułu parsującego. Autor zachęca do współtworzenia projektu i zgłaszania pull requestów na platformie GitHub, dzięki czemu jest to idealny kalendarz wydarzeń growych budowany z myślą o graczach i tworzony wraz z nimi. Jeśli chcesz dołączyć do projektu, wszystkie informacje znajdziesz w dokumentacji.

### Jak zainstalować

Rozpoczęcie korzystania z Event Calendar jest banalnie proste:

1.  Przejdź na stronę projektu w serwisie [**GitHub**](https://github.com/tomekdot/event-calendar-dev).
2.  Skopiuj folder \`event-calendar-dev\` do lokalizacji \`Openplanet4/Plugins/\` lub pobierz i zainstaluj plik \`.op\`.
3.  Uruchom grę i aktywuj wtyczkę w ustawieniach OpenPlanet.

I to wszystko! Możesz teraz cieszyć się uporządkowanym i spersonalizowanym kalendarzem wewnątrz gry.

### Podsumowanie i przyszłość

**Event Calendar** to coś więcej niż zwykły dodatek – to narzędzie ułatwiające życie fanom gry i dowód na to, jak wielką wartość niesie współpraca społeczności. Dzięki lekkości, kluczowym funkcjom i otwartej formule ma szansę stać się jedną z najchętniej używanych modyfikacji. Zainstaluj wtyczkę już dziś i stań się częścią tej przygody!`
  },
  {
    id: "2",
    titleEn: "Pomodoro Timer in Trackmania: Maintain Peak Racing Performance",
    titlePl: "Licznik Pomodoro w Trackmanii: Utrzymaj najwyższą formę wyścigową",
    excerptEn: "Tired of burning out during long practice runs? The Pomodoro Timer plugin integrates a productivity overlay directly into the game, featuring customizable alerts, automated music controls, and task checklists.",
    excerptPl: "Masz dość wypalenia podczas długich treningów? Wtyczka Pomodoro Timer integruje system produktywności bezpośrednio z nakładką gry, oferując spersonalizowane alerty, automatyczne wyciszanie muzyki i listy zadań.",
    date: "2026-07-09",
    tags: ["Openplanet", "Trackmania", "Pomodoro", "Productivity"],
    aiVersionNoteEn: "Refactored raw focus mechanics draft into an in-game productivity guide. Formatted key bindings and background sound controls.",
    aiVersionNotePl: "Przekształcono robocze notatki o skupieniu w ustrukturyzowany przewodnik produktywności w grze. Sformatowano skróty klawiszowe i automatyzację dźwięku.",
    draftVersionContentEn: `// Raw v1.0 Developer Draft Notes
25m drive / 5m rest cycle idea.
- Trackmania practice gets exhausting without structured breaks
- Overlay next to speedometer
- Auto mute game music during rest interval
- Hotkey toggle for steering wheels / gamepad`,
    draftVersionContentPl: `// Surowy Szkic v1.0 Notatek Dewelopera
Koncepcja cyklu 25 min jazdy / 5 min przerwy.
- Treningi w Trackmanii męczą bez przerw na odpoczynek
- Nakładka obok prędkościomierza
- Automatyczne wyciszanie muzyki w grze na czas pauzy
- Skróty klawiszowe pod kierownicę / pad`,
    contentEn: `### Boost Your Focus Directly In-Game

Have you ever sat down for "just a couple of minutes" of Trackmania practice, only to look up and realize four hours have passed and your shoulders are completely locked? You aren't alone. Long, unstructured practice sessions lead directly to fatigue, mental block, and lower consistency on the track.

To solve this, **Pomodoro Timer** integrates the world-renowned study and work system directly into your in-game interface.

### Core Features

*   **Modular Overlay**: Clean and subtle timer that floats elegantly alongside your speedo or map timer.
*   **Intuitive checklists**: Jot down which tracks, corners, or setups you want to practice in this specific session.
*   **Smart Automation**: The plugin can automatically mute the high-tempo in-game soundtrack during active break intervals to let you rest and breathe fully.
*   **Keyboard Shortcuts**: Start, pause, or switch phases without leaving the steering wheel or analog controller.

### Why It Works

By following the systematic 25-minute practice and 5-minute break cycles, your brain retains peak track memory much better. Instead of repeating mistakes mindlessly, you focus deeply on specific obstacles during work blocks, and completely step back during rest phases.

### Installing Pomodoro Timer

1.  Load your OpenPlanet client in-game.
2.  Search the plugin repository or grab the repository package from [**pomodoro-plugin-dev on GitHub**](https://github.com/tomekdot/pomodoro-plugin-dev).
3.  Place it into your plugin directories, and customize the sound alerts inside settings.`,
    contentPl: `### Zwiększ swoje skupienie bezpośrednio podczas jazdy

Czy kiedykolwiek zdarzyło Ci się usiąść „na chwilę”, by potrenować trasę w Trackmanii, a potem odkryć, że minęły cztery godziny, a Twoje ramiona są całkowicie zdrętwiałe? To powszechny problem. Długie treningi bez przerw prowadzą do zmęczenia, blokady psychicznej i spadku precyzji na torze.

Aby temu zaradzić, wtyczka **Pomodoro Timer** integruje uznaną na świecie technikę zarządzania czasem wprost z interfejsem gry Trackmania.

### Kluczowe funkcjonalności

*   **Modułowy interfejs**: Prosty, dyskretny czasownik wyświetlający się tuż obok prędkościomierza lub czasu okrążenia.
*   **Krótka lista zadań**: Wpisz trasy, zakręty lub triki, które chcesz potrenować w danej sesji.
*   **Inteligentna automatyzacja**: Wtyczka potrafi automatycznie wyciszyć energetyczną muzykę z gry na czas przerwy, ułatwiając odpoczynek i regenerację.
*   **Skróty klawiszowe**: Rozpoczynaj, pauzuj lub przełączaj fazy bez odrywania rąk od kierownicy czy pada.

### Dlaczego to działa?

Dzięki systematycznemu podziałowi na 25 minut głębokiego treningu i 5 minut aktywnego odpoczynku, Twój mózg o wiele szybciej rejestruje pamięć mięśniową. Zamiast bezmyślnie powtarzać te same błędy, uczysz się panować nad przejazdem ze świeżą uwagą.

### Jak zainstalować

1.  Uruchom grę Trackmania z aktywnym OpenPlanet.
2.  Wyszukaj wtyczkę w oficjalnym spisie lub pobierz najnowszy pakiet bezpośrednio z [**pomodoro-plugin-dev na GitHubie**](https://github.com/tomekdot/pomodoro-plugin-dev).
3.  Umieść pliki w folderze wtyczek i dostosuj powiadomienia dźwiękowe w menu konfiguracyjnym.`
  },
  {
    id: "3",
    titleEn: "PyPlanet ClanSpirits: Architectural Deep Dive into Competitive Server Scoring",
    titlePl: "PyPlanet ClanSpirits: Architektura zaawansowanego systemu klanowego i drużynowego",
    excerptEn: "How to safely scale active team allegiance database queries, resolve asynchronous SQLite operations, and award competitive spirit points on high-traffic ManiaPlanet servers.",
    excerptPl: "Jak bezpiecznie skalować zapytania bazodanowe o przynależność klanową, obsługiwać asynchroniczny zapis w SQLite i przyznawać punkty ducha na zatłoczonych serwerach.",
    date: "2026-07-30",
    tags: ["Pyplanet", "Python", "Database", "Trackmania"],
    aiVersionNoteEn: "Transformed raw backend concurrency notes into an architectural deep dive with asynchronous code snippets and database hazard analysis.",
    aiVersionNotePl: "Przekształcono surowe notatki o współbieżności w analizę architektury z fragmentami kodu asynchronicznego i eliminacją hazardów bazodanowych.",
    draftVersionContentEn: `// Raw v1.0 Developer Draft Notes
PyPlanet clanspirits concept:
- Divide player base into faction spirits
- Log records to DB on finish
- Hazard: blocking asyncio loop drops game server tick rate below 100hz
- Solution: decoupled non-blocking DB execute`,
    draftVersionContentPl: `// Surowy Szkic v1.0 Notatek Dewelopera
Koncepcja clanspirits pod PyPlanet:
- Podział graczy na frakcje (duchy)
- Zapis rekordów do bazy po mecie
- Problem: blokowanie pętli asyncio obniża tick rate serwera poniżej 100 Hz
- Rozwiązanie: w pełni asynchroniczny, nieblokujący db.execute`,
    contentEn: `### Redefining Competition on Dedicated Servers

Running a dedicated server for ManiaPlanet or Trackmania requires more than just loading high-tech maps. To keep a community vibrant, server managers need system mechanics that award players a real sense of cooperative identity.

This architectural requirement led directly to the creation of **pyplanet-clanspirits**, a rich custom server controller module.

### Dynamic Allegiance Architecture

Instead of calculating a single global leaderboard where only the top 3 players feel victorious, \`pyplanet-clanspirits\` groups the player base into competitive custom factions or "Spirits". Every local record beaten, checkpoint passed, or track finish recorded funnels points directly into a shared clan score.

### Solving Async Database Hazards

The biggest engineering barrier with complex server add-ons is handling filesystem / database read-writer operations. PyPlanet handles event cycles inside a single-threaded Python \`asyncio\` loop. If your database calls block for even 50ms (for instance, waiting for a locked SQLite WAL file or a distant PostgreSQL query), the server network tick rate will stall, causing other players to instantly teleport or lose connection sync.

To prevent this, the plugin utilizes fully decoupled asynchronous drivers:

\`\`\`python
# Example of non-blocking player record storage run
async def save_clan_record(self, player, record_time, spirit_id):
    await self.instance.db.execute(
        "UPDATE spirits_score SET score = score + :pts WHERE spirit_id = :sid",
        {"pts": calculate_pts(record_time), "sid": spirit_id}
    )
    await self.instance.chat.send_message(f"Spirit point updated for {player.nickname}")
\`\`\`

### Community Impact

By utilizing this asynchronous orchestration, the server maintains perfect 100hz execution speeds while handling hundreds of driver check-ins every minute. Faction status leaderboards update instantly on the screen, encouraging teams to coordinate practice hours and defend their digital territories on the tracks.`,
    contentPl: `### Nowy wymiar rywalizacji na dedykowanych serwerach

Prowadzenie popularnego serwera w ManiaPlanet lub Trackmanii to coś więcej niż wgrywanie trudnych tras. Aby utrzymać zaangażowanie społeczności, administratorzy potrzebują mechanizmów budujących poczucie wspólnej tożsamości i rywalizacji drużynowej.

Z tej potrzeby zrodził się projekt **pyplanet-clanspirits** – zaawansowany moduł kontrolera serwerowego.

### Architektura podziału na frakcje

Zamiast standardowej globalnej tabeli, w której tylko ułamek kierowców czuje satysfakcję, \`pyplanet-clanspirits\` dzieli graczy na rywalizujące obozy (klany/duchy). Każdy pobity rekord życiowy, zaliczony punkt kontrolny czy ukończony wyścig przekłada się bezpośrednio na wspólne punkty klanu.

### Przezwyciężenie barier asynchroniczności (AsyncIO)

Największym wyzwaniem inżynieryjnym w wielbędnych wtyczkach jest bezpieczny zapis danych na dysku. PyPlanet przetwarza pętlę zdarzeń w oparciu o jednowątkowe środowisko \`asyncio\`. Jeśli operacja zapisu zablokuje serwer choćby na 50 ms, silnik sieciowy gry zacznie gubić pakiety, co gracze odczują jako teleportowanie aut (lagi).

Rozwiązaniem było przeniesienie wszystkich zadań na asynchroniczne przetworniki bazodanowe:

\`\`\`python
# Przykład nieblokującego zapisu rekordu gracza w tle
async def save_clan_record(self, player, record_time, spirit_id):
    await self.instance.db.execute(
        "UPDATE spirits_score SET score = score + :pts WHERE spirit_id = :sid",
        {"pts": calculate_pts(record_time), "sid": spirit_id}
    )
    await self.instance.chat.send_message(f"Punkty ducha zaktualizowane dla: {player.nickname}")
\`\`\`

### Korzyści dla graczy

Dzięki asynchronicznemu projektowi serwer utrzymuje stałe odświeżanie 100 Hz przy jednoczesnym rejestrowaniu setek rekordów czasowych na minutę. Harmonogramy frakcji aktualizują się w czasie rzeczywistym, motywując zespoły do wspólnych sesji treningowych.`
  },
  {
    id: "4",
    titleEn: "Hermes Skills: Modular Extensibility in Modern Autonomous AI",
    titlePl: "Hermes Skills: Modułowa rozszerzalność w nowoczesnych autonomicznych agentach AI",
    excerptEn: "A comprehensive look at how modular skills streamline DevOps automations like Node.js 24 migrations and simplify plugin ecosystems for OpenPlanet/PyPlanet game platforms under a unified standard.",
    excerptPl: "Kompleksowa analiza architektury hermes-skills ułatwiającej automatyzacje DevOps (migracje na Node 24) oraz upraszczającej integrowanie wtyczek OpenPlanet/PyPlanet dla platform gier.",
    date: "2026-08-14",
    tags: ["AI", "Python", "Hermes", "Agent", "DevOps", "Trackmania"],
    aiVersionNoteEn: "Upgraded modular agent documentation with clear orthogonal capability matrices, DevOps validation rules, and deterministic skill contracts.",
    aiVersionNotePl: "Wzbogacono dokumentację modułowego agenta o macierz ortogonalnych zdolności, reguły walidacji DevOps i deterministyczne kontrakty umiejętności.",
    draftVersionContentEn: `// Raw v1.0 Developer Draft Notes
Hermes skills spec:
- Unify sensory-motor interfaces for developer agents
- Node 24 migration scanner
- OpenPlanet / PyPlanet scaffolds
- Deterministic text transformation instead of raw hallucinated scripts`,
    draftVersionContentPl: `// Surowy Szkic v1.0 Notatek Dewelopera
Specyfikacja hermes-skills:
- Ujednolicenie interfejsu akcji dla agentów
- Skaner migracji na Node 24
- Szablony OpenPlanet / PyPlanet
- Deterministyczna transformacja tekstu zamiast halucynowanych skryptów`,
    contentEn: `### The Philosophy of Pragmatic AI Agentic Extensions

To bridge the gap between large language models and production-grade developer workspaces, autonomous systems require more than generalized conversational models. We need localized, deterministic action spaces. The **hermes-skills** library acts as a unified sensory-motor interface for developer agents, translating natural language reasoning into exact, sandboxed infrastructure executions without relying on simulated environments or mock behaviors.

### Theoretical Foundations & The Bridge Concept

The core philosophy of this modular architecture lies in dividing agentic capabilities into two orthogonal yet complementary vectors: deterministic system health operations and expressive application boilerplate design. Rather than teaching a model how to construct complex CI/CD environments or game plugin abstractions from raw principles each time, we supply declarative, pre-tested boundaries.

This approach creates a symbiotic loop:
1. **DevOps Security & Optimization Protocols**: Tools like automated CI/CD checks (such as scanning workflows for obsolete runtime configurations and automating frontend build pipeline uploads) reduce user operational overhead. Each routine serves as a functional, immutable capability that safe-shields the workspace.
2. **Deterministic Structural Blueprints**: Ranging from standardized frontend templates (Vite, React, Angular) to complex, niche modding architectures (OpenPlanet AngelScript and pyplanet wrappers for Trackmania multiplayer servers), these serve as concrete development canvases.

### The Intertwined Ecosystem

What unites these distinct domains under a single agentic environment? It is the thesis that **all software maintenance is eventually a text-transformation and orchestration task**. By mapping out specialized schemas—like high-scale map processing pipelines using micro-service triggers linked to spreadsheet-driven registries—Hermes forms a coherent cognitive map.

By replacing abstract, dynamic code generation with highly structured, predictable skill boundaries, we ensure deterministic safety, rapid execution loops, and robust, production-ready developer actions.`,
    contentPl: `### Filozofia pragmatycznych rozszerzeń dla agentów AI

Aby zasypać przepaść między modelami językowymi a produkcyjnymi środowiskami deweloperskimi, autonomiczne systemy potrzebują czegoś więcej niż tylko ogólnej zdolności konwersacyjnej. Wymagają one lokalnych, deterministycznych przestrzeni akcji. Biblioteka **hermes-skills** pełni rolę zunifikowanego interfejsu sensoryczno-motorycznego dla agenta Hermes, przekładając rozumowanie w języku naturalnym na precyzyjne, odizolowane wywołania systemowe bez polegania na emulacji czy sztucznych atrapach (mockach).

### Fundamenty teoretyczne: Koncepcja pomostu technologicznego

Główna filozofia tej modułowej architektury opiera się na podziale zdolności agenta na dwa ortogonalne, lecz dopełniające się wektory: deterministyczne operacje na poziomie systemowym oraz ekspresyjne szablony architektoniczne aplikacji. Zamiast uczyć model budowania od zera złożonych środowisk CI/CD czy struktur wtyczek dla serwerów gier za każdym razem, dostarczamy gotowe, przetestowane pod kątem bezpieczeństwa granice funkcjonalne.

To podejście tworzy symbiotyczną pętlę:
1. **Protokoły DevOps i automatyzacja procesów**: Narzędzia skanowania konfiguracji workflow pod kątem przestarzałych wersji uruchomieniowych oraz automatyzacja wdrażania dynamicznych aplikacji frontendowych minimalizują narzut operacyjny. Każda rutyna stanowi niezmienną, bezpieczną funkcję w arsenale agenta.
2. **Deterministyczne szablony strukturalne**: Obejmujące zarówno czyste wzorce dla frameworków webowych (Vite, React, Angular), jak i niszowe środowiska modyfikacji gier (AngelScript dla platformy OpenPlanet oraz pyplanet dla serwerów Trackmania). Służą one jako gotowe płótno dla zautomatyzowanego rozwoju oprogramowania.

### Spójny, połączony ekosystem

Co łączy te zróżnicowane dziedziny w ramach jednego środowiska agentycznego? To teza, że **każde utrzymanie systemów sprowadza się ostatecznie do transformacji tekstu i orkiestracji procesów**. Poprzez mapowanie wyspecjalizowanych potoków danych – takich jak masowe przetwarzanie map i integracja z zewnętrznymi rejestrami arkuszy – Hermes tworzy zintegrowaną mapę kognitywną narzędzi programisty.

Zastąpienie chaotycznego generowania kodu z góry określonymi, ustrukturyzowanymi granicami funkcjonalnymi gwarantuje determinizm, bezpieczeństwo działania i błyskawiczne pętle wykonawcze procesów wytwórczych.`
  },
  {
    id: "5",
    titleEn: "Flare Hunt: Designing Small, Self-Hosted Quests That Outlive Hype",
    titlePl: "Flare Hunt: Filozofia małych systemów, które przetrwają lata",
    excerptEn: "Why every map gets its own Cloudflare Worker and D1 database, how silent MediaTracker triggers stay fair at LAN parties, and why boring constraints keep community software alive in 2031.",
    excerptPl: "Dlaczego każda mapa dostaje własnego Cloudflare Workera i bazę D1, jak ciche triggery MediaTrackera szanują graczy na LAN-ie i czemu proste ograniczenia sprawiają, że kod z 2026 roku zadziała także w 2031.",
    date: "2026-12-17",
    tags: ["Trackmania", "JavaScript", "Database", "Cloudflare", "Manialink", "Architecture"],
    aiVersionNoteEn: "Structured engineering notes from flare-hunt into an architectural & philosophical essay covering deployment isolation, quota-aware polling, per-login fairness, and zero-dependency durability.",
    aiVersionNotePl: "Przekształcono notatki projektowe flare-hunt w konkretny esej architektoniczno-filozoficzny o izolacji wdrożeń, adaptacyjnym pollingu, uczciwości per-login i długowieczności prostych narzędzi.",
    draftVersionContentEn: `// Raw v1.0 Developer Draft Notes
flare-hunt design notes:
- No central shared backend -> each map/server deploys its own CF Worker + D1
- Top HUD panel (/flare.xml) + invisible MediaTracker trigger claims (/ml/claim)
- Clock starts on first flare, not map spawn
- Throttle by login, NEVER by IP (LAN parties!)
- Adaptive polling: 5s/30s -> 15s/60s -> stop when finished
- Node 24 zero-dep tests (node:test + sqlite)`,
    draftVersionContentPl: `// Surowy Szkic v1.0 Notatek Dewelopera
Założenia projektu flare-hunt:
- Brak jednego wspólnego serwera -> każda mapa stawia własnego CF Workera + D1
- Górny panel HUD (/flare.xml) + niewidoczne triggery MediaTrackera (/ml/claim)
- Czas startuje przy pierwszej znalezionej flarze, nie przy wejściu na mapę
- Limity po loginie, NIGDY po IP (gracze na jednym LAN-ie!)
- Adaptacyjny polling: 5s/30s -> 15s/60s -> stop po ukończeniu
- Testy na Node 24 bez zewnętrznych paczek (node:test + sqlite)`,
    contentEn: `### Why Most Community Game Tools Quietly Die

Community tracks and event quests in Trackmania and ManiaPlanet rarely fail because the idea is bad. They die because their backend was a single shared server on someone's hobby VPS: a database filled up, a free-tier quota ran out because another map went viral, or the original host moved on and took every map's leaderboard down with them.

**Flare Hunt** starts from the opposite premise. Instead of building one central platform that hosts everyone, it packages the entire quest engine—live Manialink HUD, silent trigger endpoints, and persistent leaderboards—into a small template that runs in **your own** Cloudflare Worker backed by **your own** Cloudflare D1 database.

---

### The Architecture: Invisible Triggers, Calm HUD, Hard Isolation

The entire loop fits inside a handful of plain XML, text, and JavaScript files without any dedicated server controller plugin:

- **One persistent top panel** (\`/flare.xml?quest=1&count=10\`): A compact yellow-glass HUD at the top of the screen showing the next flare (or an optional 18-character hint from \`/labels\`), progress like \`2/10\`, active run time, current leader, and your own rank.
- **Silent trigger clips** (\`/ml/claim?quest=1&token=N\`): Dropped directly in MediaTracker along the map. They draw nothing over the car, report claims silently in the background, and automatically retry failed requests so a busy moment never eats a find.
- **Zero shared tenancy**: Every map owner deploys to their own \`workers.dev\` URL. One creator's traffic spike never burns another owner's daily 100k free-tier Worker quota or pollutes their D1 tables.

\`\`\`flare-hunt-graph
MediaTracker Trigger -> /ml/claim (idempotent + retry) -> D1 (quest, round, token, login)
Top HUD Panel -> polls /next (5s->15s->stop) & /board <- D1
\`\`\`

If someone wants to run a public demo without leaving writes wide open, setting \`OWNER_KEY\` gates routes behind \`&access=KEY\` automatically—while a self-hosted private event needs zero configuration beyond deploying \`schema.sql\`.

---

### Three Small Decisions That Reveal a Philosophy

Good engineering shows up less in grand frameworks and more in the small edge cases where software decides whether to respect the player.

#### 1. Start the clock when play begins, not when the map loads
Players join servers to chat, adjust cameras, or watch friends drive before hunting. Starting the timer at the **first flare found** rather than map spawn means idling in a lobby never ruins a competitive run.

#### 2. Throttle by player login, never by IP address
Per-IP rate limiting feels safe on paper until two friends play side-by-side at a LAN party or share campus Wi-Fi—then the second player's valid claim gets silently dropped. Keying both idempotency (\`INSERT OR IGNORE\` on \`quest, round, token, login\`) and throttling strictly to the player's **login** keeps shared networks fair without letting repeated triggers double-score.

#### 3. Respect free-tier physics with adaptive backoff
Constant 1-second polling burns quotas fast. Flare Hunt polls \`/next\` every 5 seconds and \`/board\` every 30 seconds while a player is actively finding flares, drops to 15s / 60s after 2 minutes without progress, and **stops polling completely** once the last flare is claimed. Crucially, polling writes to D1 *only* when creating a player row or updating a changed display name—an idle HUD costs reads, never writes. That restraint fits roughly 1,000 five-minute runs inside Cloudflare's free daily quota.

---

### Dealing Honestly With Platform Quirks

Working across both **ManiaPlanet 4** and **Trackmania 2020** means accepting that identical-looking games enforce different script sandboxes. ManiaPlanet 4 reads \`LocalUser\` cleanly, whereas Trackmania 2020 rejects \`LocalUser\` at runtime and requires \`UserMgr.MainUserWebServicesInfo\` via \`&game=tm2020\`. Instead of pretending one abstraction hides everything, Flare Hunt keeps two explicit user-lookup fragments in \`src/pages/*.txt\` and degrades cleanly to \`NO PROFILE\` if the client provides none.

The same honesty drives the test suite: **zero third-party dependencies**. Running \`npm test\` uses Node 24's built-in \`node:test\` runner and built-in SQLite driver to verify claim idempotency, \`OWNER_KEY\` gating, both game lookup paths, \`MAX_PLAYERS\` caps, and idle-write avoidance.

---

### Designing for 2031

Software longevity rarely comes from clever abstractions—it comes from having almost nothing left that can rot. D1 rows are keyed independently of the Worker version, schema updates stay strictly additive, and the entire codebase needs only Wrangler and SQLite semantics to rebuild.

A Worker deployed in 2031 can still open and read a hunt played in 2026. For small community tools, **boring durability is the highest form of craft.**`,
    contentPl: `### Dlaczego większość narzędzi społecznościowych po cichu znika

Mapy questowe i projekty wydarzeń w Trackmanii czy ManiaPlanet rzadko upadają dlatego, że pomysł był słaby. Znikają, bo stały na jednym wspólnym VPS-ie: skończyło się miejsce, inna mapa wyczerpała wspólny limit zapytań albo autor po roku przestał opłacać serwer i razem z nim zniknęły tabele wyników wszystkich innych map.

**Flare Hunt** wychodzi z odwrotnego założenia. Zamiast jednej centralnej usługi dla wszystkich, zamyka cały mechanizm — żywy HUD w Manialinku, ciche triggery w MediaTrackerze i bazę wyników — w lekkim szablonie, który stawiasz jako **własnego** Cloudflare Workera z **własną** bazą Cloudflare D1.

---

### Architektura: Niewidoczne triggery, spokojny HUD, pełna izolacja

Cała pętla działania mieści się w kilku plikach XML, tekstowych i JavaScript, bez konieczności instalowania jakichkolwiek wtyczek na serwerze gry:

- **Jeden kompaktowy panel na górze ekranu** (\`/flare.xml?quest=1&count=10\`): Półprzezroczysty HUD pokazujący kolejną flarę (lub 18-znakową podpowiedź z \`/labels\`), postęp \`2/10\`, czas przejazdu, lidera i własną pozycję w rankingu.
- **Ciche triggery na trasie** (\`/ml/claim?quest=1&token=N\`): Zwykłe bloki MediaTrackera. Nie zasłaniają samochodu żadnymi wyskakującymi okienkami i same ponawiają zapytanie przy chwilowym błędzie sieci, żeby gracz nie stracił zaliczonej flary.
- **Zero współdzielenia cudzych limitów**: Każda mapa ma własny adres \`workers.dev\`. Popularność jednej mapy nigdy nie zużyje darmowego limitu 100 tys. zapytań dziennie na cudzej mapie ani nie namiesza w jej bazie D1.

\`\`\`flare-hunt-graph
MediaTracker Trigger -> /ml/claim (idempotent + retry) -> D1 (quest, round, token, login)
Top HUD Panel -> polls /next (5s->15s->stop) & /board <- D1
\`\`\`

Jeśli wystawiasz publiczne demo, ustawienie \`OWNER_KEY\` blokuje zapis bez parametru \`&access=KEY\`, a na prywatnym serwerze wystarczy wgrać \`schema.sql\` i wdrożyć Workera.

---

### Trzy drobne decyzje, z których wynika filozofia projektu

Jakość inżynierii najłatwiej poznać nie po wielkich diagramach, lecz po detalach, w których kod decyduje, czy szanuje czas i sytuację gracza.

#### 1. Zegar startuje od pierwszej flary, nie od wejścia na mapę
Gracze wchodzą na serwer, żeby pogadać, obejrzeć trasę albo poczekać na znajomych. Ponieważ czas biegnie dopiero od znalezienia **pierwszej flary**, chwila postoju na starcie nigdy nie psuje rywalizacji.

#### 2. Limity po loginie gracza, nigdy po adresie IP
Limitowanie zapytań po IP wygląda rozsądnie tylko do momentu, gdy dwie osoby grają obok siebie na LAN-ie albo w tym samym akademiku — wtedy zgłoszenie drugiej osoby potrafi zostać po cichu odrzucone. Powiązanie zarówno idempotentności (\`INSERT OR IGNORE\` na \`quest, round, token, login\`), jak i throttlingu wyłącznie z **loginem** chroni wspólną sieć przed wycięciem uczciwych graczy, a jednocześnie wyklucza podwójne naliczanie punktów za ten sam trigger.

#### 3. Adaptacyjny polling pisany pod darmowy plan
Odpytywanie serwera co sekundę błyskawicznie zjada limity. Flare Hunt odpytuje \`/next\` co 5 s i \`/board\` co 30 s podczas aktywnego szukania, zwalnia do 15 s / 60 s po 2 minutach bez postępu i **całkowicie zatrzymuje polling**, gdy gracz zbierze komplet flar. Co więcej, odświeżanie panelu zapisuje do D1 *tylko* przy pierwszym pojawieniu się gracza lub zmianie jego nicku — bezczynny HUD generuje wyłącznie tanie odczyty. Taki reżim pozwala obsłużyć około tysiąca 5-minutowych sesji dziennie w ramach darmowego planu Cloudflare.

---

### Uczciwe podejście do realiów obu wersji gry

Obsługa zarówno **ManiaPlanet 4**, jak i **Trackmanii 2020** wymaga zaakceptowania różnic w ich piaskownicach skryptowych. ManiaPlanet 4 czyta obiekt \`LocalUser\`, podczas gdy Trackmania 2020 blokuje go w czasie wykonania i wymaga odczytu przez \`UserMgr.MainUserWebServicesInfo\` (flaga \`&game=tm2020\`). Zamiast maskować to kruchą abstrakcją, projekt utrzymuje dwa jawne fragmenty w \`src/pages/*.txt\` i wyświetla czytelne \`NO PROFILE\` zamiast błędu skryptu, gdy klient nie udostępni profilu.

Ta sama prostota napędza testy: **zero zewnętrznych bibliotek**. Polecenie \`npm test\` korzysta wyłącznie z wbudowanego w Node 24 modułu \`node:test\` oraz natywnego sterownika SQLite, sprawdzając idempotentność, bramkę \`OWNER_KEY\`, limity \`MAX_PLAYERS\` i brak zbędnych zapisów przy bezczynnym HUD-zie.

---

### Projektowanie na rok 2031

Długowieczność małych narzędzi rzadko bierze się z wymyślnych frameworków — bierze się z tego, że niemal nic nie ma prawa w nich zgnić. Schemat D1 jest niezależny od wersji kodu Workera, migracje są wyłącznie addytywne, a do odbudowy całości wystarczy sam \`wrangler\` i zwykły SQL.

Worker wdrożony w 2031 roku bez trudu odczyta rundy zapisane w 2026. W przypadku projektów dla społeczności **nudna trwałość bywa najcenniejszą cechą architektury.**`
  }
];
