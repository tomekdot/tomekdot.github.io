/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface RepoFileItem {
  path: string;
  desc: string;
}

export interface ReadmeSpecs {
  type?: string;
  runtime?: string;
  target?: string;
  ui?: string;
  domain?: string;
  storage?: string;
}

const KNOWN_FILE_EXT_RE =
  /\.(?:py|as|ts|tsx|js|jsx|mjs|cjs|json|toml|ya?ml|md|txt|sql|sh|bash|css|scss|html|xml|svg|c|cpp|h|hpp|rs|go|rb|php|cs|ini|cfg|conf|env|example|lock|dockerfile|toml)$/i;

const GENERIC_BOILERPLATE_PATTERNS: RegExp[] = [
  /verified\s+codebase(?:\s+only)?/i,
  /^active\s*\/\s*verified$/i,
  /^readme\s*\/\/\s*architecture$/i,
  /operational\s+pipeline\s+directly\s+reflects/i,
  /implementation\s+of\s+core\s+computational\s+algorithms/i,
  /modular\s+architecture\s+with\s+input\s+validation/i,
  /practical\s+engineering\s+satisfying\s+academic/i,
  /comprehensive\s+project\s+documentation\s+and\s+technical\s+design/i,
  /modular\s+software\s+architecture\s+with\s+clean\s+separation/i,
  /optimized\s+asynchronous\s+i\/o/i,
  /comprehensive\s+edge-case\s+error\s+handling/i,
  /standardized\s+deployment\s+tooling/i,
  /native\s+in-game\s+hud\s+interface\s+rendered\s+inside\s+trackmania/i,
  /direct\s+event\s+handling\s+and\s+low-latency\s+tick\s+rendering/i,
  /seamless\s+integration\s+into\s+openplanet\s+menu\s+tray/i,
  /optimized\s+memory\s+allocation\s+ensuring\s+smooth\s+60\+\s*fps/i,
  /implementacja\s+kluczowych\s+algorytmów/i,
  /architektura\s+modułowa\s+z\s+walidacją\s+wejścia/i,
  /praktyczna\s+realizacja\s+wymagań\s+akademickich/i,
  /kompletna\s+dokumentacja\s+projektowa/i,
  /modularna\s+architektura\s+z\s+wyraźnym\s+podziałem/i,
  /zoptymalizowana\s+obsługa\s+wejścia\/wyjścia/i,
  /obsługa\s+błędów\s+brzegowych/i,
  /kompletny\s+zestaw\s+skryptów/i,
  /natywny\s+interfejs\s+użytkownika\s+\(hud\)\s+renderowany\s+w\s+grze\s+trackmania/i,
  /bezpośrednia\s+obsługa\s+zdarzeń\s+silnika\s+gry/i,
  /integracja\s+z\s+menu\s+i\s+panelem\s+ustawień\s+openplanet/i,
  /zoptymalizowana\s+obsługa\s+pamięci\s+zapewniająca\s+brak\s+spadków/i,
];

export function isBoilerplateText(text: string): boolean {
  const clean = text.trim();
  if (!clean) return true;
  return GENERIC_BOILERPLATE_PATTERNS.some((re) => re.test(clean));
}

const KNOWN_HTML_TAGS = new Set([
  'a', 'abbr', 'address', 'article', 'aside', 'audio', 'b', 'bdi', 'bdo', 'blockquote',
  'body', 'br', 'button', 'caption', 'center', 'cite', 'code', 'col', 'colgroup',
  'dd', 'del', 'details', 'dfn', 'div', 'dl', 'dt', 'em', 'embed', 'fieldset',
  'figcaption', 'figure', 'font', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'head', 'header', 'hgroup', 'hr', 'html', 'i', 'iframe', 'img', 'input', 'ins', 'kbd',
  'label', 'legend', 'li', 'link', 'main', 'map', 'mark', 'meta', 'nav', 'noscript',
  'object', 'ol', 'optgroup', 'option', 'p', 'param', 'picture', 'pre', 'progress', 'q',
  'rp', 'rt', 'ruby', 's', 'samp', 'script', 'section', 'select', 'small', 'source',
  'span', 'strike', 'strong', 'style', 'sub', 'summary', 'sup', 'svg', 'path', 'circle',
  'rect', 'line', 'polygon', 'polyline', 'g', 'table', 'tbody', 'td', 'textarea', 'tfoot',
  'th', 'thead', 'time', 'title', 'tr', 'track', 'tt', 'u', 'ul', 'var', 'video', 'wbr',
]);

function stripKnownHtmlTags(input: string): string {
  return input
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)(?:\s+[^<>]*)?\/?>/g, (match, tagName: string) => {
      if (KNOWN_HTML_TAGS.has(tagName.toLowerCase())) {
        return ' ';
      }
      // Preserve unknown tokens like <worker>, <account>, <query> as literal text
      return match;
    });
}

/**
 * Normalizes repeated ellipsis/dots (e.g. "...." or ".…") into a single ellipsis "…".
 */
export function normalizeEllipsis(text: string): string {
  return text
    .replace(/\.{4,}/g, '…')
    .replace(/\.\s*…/g, '…')
    .replace(/…\s*\.+/g, '…')
    .replace(/\.{3}/g, '…');
}

/**
 * Cuts text cleanly at a sentence boundary within maxLen, or at a word boundary
 * with a single Unicode ellipsis (never "...." or mid-word cuts).
 */
export function truncateAtSentenceBoundary(text: string, maxLen: number): string {
  const clean = normalizeEllipsis(text.trim());
  if (!clean || clean.length <= maxLen) return clean;

  const slice = clean.slice(0, maxLen);
  const minSentencePos = Math.max(40, Math.floor(maxLen * 0.45));
  let lastSentenceEnd = -1;
  const sentenceRe = /[.!?](?=\s|$)/g;
  let m: RegExpExecArray | null;
  while ((m = sentenceRe.exec(slice)) !== null) {
    if (m.index >= minSentencePos) {
      lastSentenceEnd = m.index + 1;
    }
  }
  if (lastSentenceEnd !== -1) {
    return slice.slice(0, lastSentenceEnd).trim();
  }

  const wordCut = clean
    .slice(0, Math.max(1, maxLen - 1))
    .replace(/\s+\S*$/, '')
    .replace(/[.,;:!?…\s]+$/g, '')
    .trim();
  return wordCut ? `${wordCut}…` : `${clean.slice(0, Math.max(1, maxLen - 1)).replace(/[.,;:!?…\s]+$/g, '')}…`;
}

/**
 * Strips raw markdown symbols, known HTML tags, checkbox prefixes, and leading emojis
 * while keeping readable inline text, angle-bracket placeholders (e.g. <worker>),
 * and optional backticked code spans.
 */
export function stripMarkdownArtefacts(raw: string, preserveInlineFormatting = false): string {
  if (!raw) return '';

  // Convert <kbd> and <br> before protecting code spans
  let text = raw
    .replace(/<kbd[^>]*>([\s\S]*?)<\/kbd>/gi, preserveInlineFormatting ? '`$1`' : '$1')
    .replace(/<br\s*\/?>/gi, ' ');

  // Protect inline code spans so literal tags/placeholders inside backticks survive intact
  const codeSpans: string[] = [];
  text = text.replace(/`([^`]*)`/g, (_m, inner: string) => {
    const idx = codeSpans.length;
    codeSpans.push(preserveInlineFormatting ? `\`${inner}\`` : inner);
    return `\u0000CODE_${idx}\u0000`;
  });

  text = stripKnownHtmlTags(text)
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label: string, url: string) => {
      if (preserveInlineFormatting && /^https?:\/\//i.test(url.trim())) {
        return `[${label.trim()}](${url.trim()})`;
      }
      return label.trim();
    })
    .replace(/^[-*+]\s+/, '')
    .replace(/^\d+\.\s+/, '')
    .replace(/^\[(?:x|X| )\]\s+/, '')
    .replace(/^[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D•·‣▪▫◦]+\s*/u, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!preserveInlineFormatting) {
    text = text
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/(^|\s)_([^_]+)_(\s|$)/g, '$1$2$3')
      .replace(/\*\*/g, '')
      .replace(/__/g, '')
      .trim();
  } else {
    // Strip unmatched standalone bold markers
    const boldMatches = text.match(/\*\*/g);
    if (boldMatches && boldMatches.length % 2 !== 0) {
      text = text.replace(/\*\*/g, '');
    }
  }

  // Restore protected code spans
  text = text.replace(/\u0000CODE_(\d+)\u0000/g, (_m, idxStr: string) => codeSpans[Number(idxStr)] ?? '');

  // Clean up accidental whitespace inside URLs like "https:// <name>" -> "https://<name>"
  text = text.replace(/(https?:\/\/)\s+([<a-zA-Z0-9])/g, '$1$2');

  return normalizeEllipsis(text);
}

const FEATURE_SECTION_INCLUDE_RE =
  /\b(features?|key\s+features?|core\s+features?|main\s+features?|highlights?|capabilities|what(?:'s|\s+is)\s+included|what\s+it\s+does|included\s+skills?|skills?\s+overview|funkcje|główne\s+funkcje|możliwości)\b/i;

const FEATURE_SECTION_EXCLUDE_RE =
  /\b(install(?:ation)?|getting\s+started|quick\s+start|setup|usage|commands?|hotkeys?|keybindings?|shortcuts?|config(?:uration)?|settings?|requirements?|prerequisites?|dependencies|architecture|project\s+structure|directory\s+structure|structure|files?|modules?|changelog|license|credits|acknowledg(?:e?ments?)?|contributing|roadmap|faq|troubleshoot(?:ing)?|table\s+of\s+contents|contents|api\s+reference|endpoints?|database\s+schema|deployment|instalacja|użycie|wymagania|komendy|skróty|konfiguracja|struktura|pliki|licencja)\b/i;

function isLikelyHighlightBullet(cleaned: string): boolean {
  if (!cleaned || cleaned.length < 12 || cleaned.length > 260) return false;
  if (cleaned.startsWith('#') || cleaned.startsWith('|')) return false;
  if (/^[├└│]──/.test(cleaned)) return false;
  if (/^https?:\/\/\S+$/i.test(cleaned)) return false;
  if (/^(?:cd|npm|pip|git|pnpm|yarn|uv|python|node|tsx|curl)\s+/i.test(cleaned)) return false;
  if (isBoilerplateText(cleaned)) return false;
  return true;
}

/**
 * Deterministically extracts highlight bullets from README feature/capability sections.
 */
export function extractReadmeFeatures(readme: string): string[] {
  if (!readme) return [];
  const lines = readme.split(/\r?\n/);
  const sectionFeatures: string[] = [];
  const introFeatures: string[] = [];

  let inCodeFence = false;
  let inFeatureSection = false;
  let sawAnyHeading = false;
  let inExcludedSection = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^(?:```|~~~)/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence || !trimmed) continue;

    // Detect markdown heading (#..######) or standalone bold subheading (**Features:**)
    const mdHeadingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    const htmlHeadingMatch = !mdHeadingMatch ? trimmed.match(/^<h([1-6])(?:\s+[^>]*)?>([\s\S]*?)<\/h\1>/i) : null;
    const boldHeadingMatch =
      !mdHeadingMatch && !htmlHeadingMatch
        ? trimmed.match(/^\*\*([^*]{3,60})\*\*:?$/)
        : null;

    if (mdHeadingMatch || htmlHeadingMatch || boldHeadingMatch) {
      const headingRaw = mdHeadingMatch
        ? mdHeadingMatch[2]
        : htmlHeadingMatch
          ? htmlHeadingMatch[2]
          : boldHeadingMatch![1];
      const headingText = stripMarkdownArtefacts(headingRaw, false);
      const level = mdHeadingMatch ? mdHeadingMatch[1].length : htmlHeadingMatch ? parseInt(htmlHeadingMatch[1], 10) : 3;

      if (level >= 2) sawAnyHeading = true;

      if (FEATURE_SECTION_INCLUDE_RE.test(headingText) && !FEATURE_SECTION_EXCLUDE_RE.test(headingText)) {
        inFeatureSection = true;
        inExcludedSection = false;
      } else if (FEATURE_SECTION_EXCLUDE_RE.test(headingText)) {
        inFeatureSection = false;
        inExcludedSection = true;
      } else if (level <= 2) {
        inFeatureSection = false;
        inExcludedSection = false;
      }
      continue;
    }

    const isBullet = /^[-*+]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed);
    if (!isBullet) continue;

    // Skip Markdown TOC anchor links like "- [Installation](#installation)"
    if (/^[-*+]\s+\[[^\]]+\]\(#[^)]+\)\s*$/.test(trimmed)) continue;

    const cleaned = stripMarkdownArtefacts(trimmed, true);
    if (!isLikelyHighlightBullet(cleaned)) continue;

    if (inFeatureSection) {
      if (!sectionFeatures.includes(cleaned)) {
        sectionFeatures.push(cleaned);
      }
    } else if (!sawAnyHeading && !inExcludedSection && introFeatures.length < 6) {
      if (!introFeatures.includes(cleaned)) {
        introFeatures.push(cleaned);
      }
    }
  }

  return sectionFeatures.length > 0 ? sectionFeatures : introFeatures;
}

function isValidRepoPathToken(candidate: string): boolean {
  const p = candidate.trim();
  if (!p || p.length < 2 || p.length > 96) return false;
  if (/\s/.test(p)) return false;
  if (/^https?:\/\//i.test(p) || /^mailto:/i.test(p)) return false;
  if (/^v?\d+\.\d+(?:\.\d+)?/i.test(p)) return false;
  if (/^(?:file|path|module|component|plik|nazwa|directory|folder|role|description|opis)$/i.test(p)) {
    return false;
  }
  const hasSlash = p.includes('/');
  const hasKnownExt = KNOWN_FILE_EXT_RE.test(p);
  return hasKnownExt || (hasSlash && /^[a-zA-Z0-9_.\-/]+$/.test(p));
}

/**
 * Parses markdown README to extract documented repository file paths and short 1-line descriptions.
 */
export function extractRepoFiles(readme: string): RepoFileItem[] {
  if (!readme) return [];
  const cleanSource = readme.replace(/<!--+[\s\S]*?--+>/g, '');
  const lines = cleanSource.split(/\r?\n/);
  const files: RepoFileItem[] = [];
  let inCodeFence = false;

  const pushFile = (rawPath: string, rawDesc: string) => {
    const path = rawPath
      .replace(/^`|`$/g, '')
      .replace(/^\*\*|\*\*$/g, '')
      .replace(/^\[([^\]]+)\]\([^)]*\)$/, '$1')
      .replace(/^\.\//, '')
      .trim();
    const desc = stripMarkdownArtefacts(rawDesc, false);
    if (!isValidRepoPathToken(path)) return;
    if (!desc || desc.length < 3 || isBoilerplateText(desc)) return;
    if (!files.some((f) => f.path.toLowerCase() === path.toLowerCase())) {
      files.push({ path, desc });
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^(?:```|~~~)/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      continue;
    }

    if (inCodeFence) {
      // Only parse ASCII tree lines inside directory structure code blocks
      const treeMatch = trimmed.match(/^(?:[│|\s]*[├└]──\s*)([a-zA-Z0-9_.\-/]+)\s+#\s+(.+)$/);
      if (treeMatch) {
        pushFile(treeMatch[1], treeMatch[2]);
      }
      continue;
    }

    if (!trimmed) continue;

    // 1. Markdown table row: | path | description |
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      if (/^\|[\s:|\-]+\|$/.test(trimmed)) continue;
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);
      if (cells.length >= 2) {
        const pathCandidate = stripMarkdownArtefacts(cells[0], false);
        const descCandidate = cells.slice(1).join(' — ');
        pushFile(pathCandidate, descCandidate);
      }
      continue;
    }

    // 2. Markdown bullet item: - `src/main.ts` — Description
    const listMatch = trimmed.match(
      /^[-*+]\s+(?:`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\([^)]*\)|([a-zA-Z0-9_.\-/]+\.[a-zA-Z0-9]+))\s*(?:—|–|:|-)\s+(.+)$/
    );
    if (listMatch) {
      const pathCandidate = listMatch[1] || listMatch[2] || listMatch[3] || listMatch[4] || '';
      const descCandidate = listMatch[5] || '';
      pushFile(pathCandidate, descCandidate);
    }
  }

  return files;
}

/**
 * Extracts deterministic technical specification fields from README tables or Key: Value bullets.
 */
export function extractReadmeSpecs(readme: string): ReadmeSpecs {
  if (!readme) return {};
  const specs: ReadmeSpecs = {};
  const lines = readme.split(/\r?\n/);
  let inCodeFence = false;

  const assignSpec = (rawKey: string, rawVal: string) => {
    const key = stripMarkdownArtefacts(rawKey, false).toLowerCase().replace(/:$/, '').trim();
    const val = stripMarkdownArtefacts(rawVal, false).trim();
    if (!key || !val || val.length > 100 || isBoilerplateText(val)) return;

    if (!specs.type && /^(?:type|project\s*type|kind|typ)$/i.test(key)) {
      specs.type = val;
    } else if (!specs.runtime && /^(?:runtime|engine|platform|environment|framework|stack|środowisko)$/i.test(key)) {
      specs.runtime = val;
    } else if (!specs.target && /^(?:target|game|compatibility|compatible\s*with|cel|wersja\s*gry)$/i.test(key)) {
      specs.target = val;
    } else if (!specs.ui && /^(?:ui|interface|hud|overlay|interfejs)$/i.test(key)) {
      specs.ui = val;
    } else if (!specs.domain && /^(?:domain|category|focus|scope|domena|kategoria)$/i.test(key)) {
      specs.domain = val;
    } else if (!specs.storage && /^(?:database|storage|backend|persistence|baza\s*danych)$/i.test(key)) {
      specs.storage = val;
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^(?:```|~~~)/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence || !trimmed) continue;

    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      if (/^\|[\s:|\-]+\|$/.test(trimmed)) continue;
      const cells = trimmed.slice(1, -1).split('|').map((c) => c.trim());
      if (cells.length >= 2) {
        assignSpec(cells[0], cells[1]);
      }
      continue;
    }

    const kvMatch = trimmed.match(/^[-*+]\s+\*\*([^*:]{2,30}):?\*\*:?\s+(.+)$/);
    if (kvMatch) {
      assignSpec(kvMatch[1], kvMatch[2]);
    }
  }

  return specs;
}

export interface ReadmeOverviewSummary {
  summary: string;
  constraints: string[];
}

const INTRO_SECTION_INCLUDE_RE =
  /^(?:overview|about|summary|description|introduction|what\s+it\s+does|o\s+projekcie|opis|wprowadzenie)$/i;

const CONSTRAINT_SECTION_RE =
  /\b(known\s+limitations?|limitations?|caveats?|constraints?|requirements?|prerequisites?|compatibility|ograniczenia|wymagania)\b/i;

function isNavOrBadgeOnlyLine(rawLine: string): boolean {
  const trimmed = rawLine.trim();
  if (!trimmed) return true;
  // Pure markdown/HTML image or badge link
  if (/^!\[[^\]]*\]\([^)]*\)$/.test(trimmed)) return true;
  if (/^\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)$/.test(trimmed)) return true;
  if (/^<(?:img|br|hr|div|\/div|p|\/p|center|\/center|a|\/a)[^>]*>$/i.test(trimmed)) return true;
  // Pipe-separated anchor navigation bar like [Features](#features) | [Usage](#usage)
  if (/^(?:\[[^\]]+\]\([^)]+\)\s*(?:\||•|·)\s*){1,}\[[^\]]+\]\([^)]+\)$/.test(trimmed)) return true;
  // Pure anchor TOC or HTML badge wrapper with no real text
  const withoutImagesAndTags = trimmed
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\[([^\]]+)\]\(#[^)]+\)/g, '')
    .replace(/[|•·\-_*`]/g, '')
    .trim();
  return withoutImagesAndTags.length === 0;
}

function isInstallLeadParagraph(cleanedText: string): boolean {
  return /^(?:install(?:ation)?|quick\s+start|setup|getting\s+started|instalacja)\s*:/i.test(cleanedText);
}

/**
 * Deterministically extracts a concrete intro summary (what the repo does and for whom)
 * plus documented constraints/requirements from README without inventing or altering facts.
 */
export function extractReadmeOverview(readme: string): ReadmeOverviewSummary {
  if (!readme) return { summary: '', constraints: [] };

  const cleanSource = readme.replace(/<!--+[\s\S]*?--+>/g, '');
  const lines = cleanSource.split(/\r?\n/);

  let inCodeFence = false;
  let beforeFirstSubheading = true;
  let inIntroSection = false;
  let inConstraintSection = false;

  const topParagraphs: string[] = [];
  const sectionIntroParagraphs: string[] = [];
  const constraints: string[] = [];

  let currentParaLines: string[] = [];
  let currentCalloutLines: string[] = [];
  let currentCalloutIsConstraint = false;

  const pushConstraint = (raw: string) => {
    const cleaned = stripMarkdownArtefacts(
      raw
        .replace(/^\[!(?:WARNING|CAUTION|IMPORTANT|NOTE|TIP)\]\s*/i, '')
        .replace(/^(?:requirements?\s*&\s*limits?|requirements?|prerequisites?|limitations?|caveats?|wymagania\s+i\s+ograniczenia|wymagania|ograniczenia)\s*:\s*/i, ''),
      false
    ).trim();
    if (!cleaned || cleaned.length < 14 || isBoilerplateText(cleaned)) return;
    const normalized = cleaned.length > 900 ? truncateAtSentenceBoundary(cleaned, 900) : cleaned;
    if (!constraints.includes(normalized)) {
      constraints.push(normalized);
    }
  };

  const flushParagraph = () => {
    if (currentParaLines.length === 0) return;
    const joined = currentParaLines.join(' ');
    currentParaLines = [];
    const cleaned = stripMarkdownArtefacts(joined, false).trim();
    if (!cleaned || cleaned.length < 24 || isBoilerplateText(cleaned)) return;

    if (/^(?:requirements?\s*&\s*limits?|requirements?|prerequisites?|limitations?|caveats?|wymagania\s+i\s+ograniczenia|wymagania|ograniczenia)\s*:/i.test(cleaned)) {
      pushConstraint(cleaned);
      return;
    }

    if (isInstallLeadParagraph(cleaned)) return;

    if (beforeFirstSubheading) {
      if (topParagraphs.length < 2) topParagraphs.push(cleaned);
    } else if (inIntroSection) {
      if (sectionIntroParagraphs.length < 2) sectionIntroParagraphs.push(cleaned);
    } else if (inConstraintSection && constraints.length < 3) {
      pushConstraint(cleaned);
    }
  };

  const flushCallout = () => {
    if (currentCalloutLines.length === 0) return;
    const joined = currentCalloutLines.join(' ');
    const shouldPush = currentCalloutIsConstraint || beforeFirstSubheading;
    currentCalloutLines = [];
    currentCalloutIsConstraint = false;
    if (shouldPush && constraints.length < 3) {
      pushConstraint(joined);
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (/^(?:```|~~~)/.test(trimmed)) {
      flushParagraph();
      flushCallout();
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    if (!trimmed) {
      flushParagraph();
      flushCallout();
      continue;
    }

    // Markdown or HTML heading
    const mdHeadingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    const htmlHeadingMatch = !mdHeadingMatch ? trimmed.match(/^<h([1-6])(?:\s+[^>]*)?>([\s\S]*?)<\/h\1>/i) : null;
    if (mdHeadingMatch || htmlHeadingMatch) {
      flushParagraph();
      flushCallout();
      const level = mdHeadingMatch ? mdHeadingMatch[1].length : parseInt(htmlHeadingMatch![1], 10);
      const headingText = stripMarkdownArtefacts(
        mdHeadingMatch ? mdHeadingMatch[2] : htmlHeadingMatch![2],
        false
      ).trim();

      if (level >= 2) {
        beforeFirstSubheading = false;
        inIntroSection = INTRO_SECTION_INCLUDE_RE.test(headingText);
        inConstraintSection = CONSTRAINT_SECTION_RE.test(headingText);
      }
      continue;
    }

    // Blockquotes (GitHub callouts like > [!WARNING] / > Requirements: ...)
    if (trimmed.startsWith('>')) {
      flushParagraph();
      const inner = trimmed.replace(/^>\s?/, '').trim();
      if (/^\[!(?:WARNING|CAUTION|IMPORTANT)\]/i.test(inner) || /\b(?:requirements?|limitations?|requires|developer\s+mode|not\s+on|unsigned|only\s+works|wymagania|ograniczenia)\b/i.test(inner)) {
        currentCalloutIsConstraint = true;
      }
      if (inner) {
        currentCalloutLines.push(inner);
      }
      continue;
    }
    flushCallout();

    // Horizontal rules, tables, or badge/nav bars
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed) || trimmed.startsWith('|') || isNavOrBadgeOnlyLine(trimmed)) {
      flushParagraph();
      continue;
    }

    // Explicit constraint bullets inside constraint section or labeled bullets anywhere near top
    const isBullet = /^[-*+]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed);
    if (isBullet) {
      flushParagraph();
      const cleanedBullet = stripMarkdownArtefacts(trimmed, false).trim();
      if (
        inConstraintSection &&
        constraints.length < 3 &&
        !/^[-*+]\s+\[[^\]]+\]\(#[^)]+\)/.test(trimmed)
      ) {
        pushConstraint(cleanedBullet);
      } else if (
        beforeFirstSubheading &&
        constraints.length < 3 &&
        /^(?:requirements?\s*&\s*limits?|requirements?|prerequisites?|limitations?|wymagania\s+i\s+ograniczenia|wymagania|ograniczenia)\s*:/i.test(cleanedBullet)
      ) {
        pushConstraint(cleanedBullet);
      }
      continue;
    }

    if (beforeFirstSubheading || inIntroSection || inConstraintSection) {
      currentParaLines.push(trimmed);
    }
  }

  flushParagraph();
  flushCallout();

  const chosenParagraphs = topParagraphs.length > 0 ? topParagraphs : sectionIntroParagraphs;
  const summary = chosenParagraphs[0] ? normalizeEllipsis(chosenParagraphs[0].trim()) : '';

  return {
    summary,
    constraints: constraints.slice(0, 3),
  };
}
