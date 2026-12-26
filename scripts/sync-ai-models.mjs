#!/usr/bin/env node
/**
 * Syncs active Gemini and Anthropic Claude model IDs into:
 *   1. src/lib/models.snapshot.json (source of truth for MODEL_CATALOG)
 *   2. README.md and README.pl.md Supported AI Providers tables (between AI-MODELS-TABLE markers)
 *
 * Uses native fetch with API keys strictly in HTTP headers (never in URLs).
 * Gracefully skips any provider whose API key env var is not configured.
 *
 * Usage:
 *   GEMINI_API_KEY=... ANTHROPIC_API_KEY=... node scripts/sync-ai-models.mjs
 *   node scripts/sync-ai-models.mjs --dry-run
 */

import fs from 'node:fs';
import path from 'node:path';

const SNAPSHOT_PATH = path.resolve(process.cwd(), 'src/lib/models.snapshot.json');
const README_PATH = path.resolve(process.cwd(), 'README.md');
const README_PL_PATH = path.resolve(process.cwd(), 'README.pl.md');
const DRY_RUN = process.argv.includes('--dry-run');

const GEMINI_SKIP_RE =
  /(embedding|aqa|imagen|veo|tts|audio|transcribe|omni|live|robotics|computer-use|learnlm|gemma|deep-research|image|vision|dialog|native|bisheng|nano-banana|exp|preview-\d{2}-\d{2}|-\d{3}$)/i;

const CLAUDE_SKIP_RE = /^(claude-instant|claude-2|claude-3-)/i;
const DATE_SUFFIX_RE = /-\d{8}$/;

function isCleanStableId(id, list) {
  if (!DATE_SUFFIX_RE.test(id)) return true;
  const alias = id.replace(DATE_SUFFIX_RE, '');
  return !list.includes(alias);
}

function compareModelIds(a, b) {
  const nums = (s) => (s.match(/\d+/g) || []).map(Number);
  const na = nums(a);
  const nb = nums(b);
  for (let i = 0; i < Math.max(na.length, nb.length); i++) {
    const diff = (na[i] ?? 0) - (nb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return a.localeCompare(b);
}

const GEMINI_LEGACY_RE = /^gemini-(?:1|2)(?:[.-]|$)|-latest$/i;

async function fetchGeminiModels(apiKey) {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
    method: 'GET',
    headers: {
      'x-goog-api-key': apiKey,
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`Gemini /v1beta/models returned HTTP ${res.status}`);
  }
  const data = await res.json();
  const raw = Array.isArray(data?.models) ? data.models : [];

  const candidates = raw
    .filter((m) => Array.isArray(m?.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
    .map((m) => String(m?.name || '').replace(/^models\//i, '').trim())
    .filter(
      (id) =>
        /^gemini-/i.test(id) &&
        !GEMINI_LEGACY_RE.test(id) &&
        !GEMINI_SKIP_RE.test(id) &&
        !id.includes('preview')
    );

  const unique = Array.from(new Set(candidates)).sort(compareModelIds);
  if (unique.length === 0) {
    throw new Error('Gemini API returned 0 matching stable chat models; keeping existing snapshot.');
  }
  return unique;
}

async function fetchClaudeModels(apiKey) {
  const res = await fetch('https://api.anthropic.com/v1/models?limit=100', {
    method: 'GET',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`Anthropic /v1/models returned HTTP ${res.status}`);
  }
  const data = await res.json();
  const raw = Array.isArray(data?.data) ? data.data : [];
  const allIds = raw.map((m) => String(m?.id || '').trim()).filter(Boolean);

  const filtered = allIds.filter(
    (id) => /^claude-/i.test(id) && !CLAUDE_SKIP_RE.test(id) && isCleanStableId(id, allIds)
  );
  const unique = Array.from(new Set(filtered)).sort(compareModelIds);
  if (unique.length === 0) {
    throw new Error('Anthropic API returned 0 matching models; keeping existing snapshot.');
  }
  return unique;
}

function pickDefault(currentDefault, models, preferPattern) {
  if (models.includes(currentDefault)) return currentDefault;
  const preferred = models.find((id) => preferPattern.test(id));
  return preferred || models[0];
}

function buildReadmeTable(snapshot) {
  const gemList = snapshot.gemini.models.map((id) => `\`${id}\``).join(', ');
  const claudeList = snapshot.claude.models.map((id) => `\`${id}\``).join(', ');
  return [
    '| Provider | Authentication | Default Model | Supported Models / Endpoints |',
    '|---|---|---|---|',
    `| **Google Gemini** | Header (\`x-goog-api-key\`) via \`AIza...\` (Google AI Studio) or \`AQ....\` (Vertex AI Express) | \`${snapshot.gemini.default}\` | ${gemList} |`,
    `| **Anthropic Claude** | Header (\`x-api-key\`) via \`sk-ant-...\` | \`${snapshot.claude.default}\` | ${claudeList} |`,
    '| **Ollama (Local)** | None (local loopback) | `llama3.2` | `http://localhost:11434/v1` (auto-discovers installed models via `/v1/models`) |',
    '| **LM Studio (Local)** | None (local loopback) | `local-model` | `http://localhost:1234/v1` |',
    '| **Custom OpenAI-Compatible** | Optional bearer key | Any model ID | **DeepSeek**, **OpenRouter**, **Groq**, **OpenAI**, **xAI (Grok)**, **Mistral**, vLLM, or any `/v1/chat/completions` endpoint (live `/v1/models` scan) |',
    '| **Offline Knowledge Engine** | Built-in | Deterministic | Automatically answers portfolio/repo questions offline or if cloud quota is exhausted |',
  ].join('\n');
}

function buildReadmeTablePl(snapshot) {
  const gemList = snapshot.gemini.models.map((id) => `\`${id}\``).join(', ');
  const claudeList = snapshot.claude.models.map((id) => `\`${id}\``).join(', ');
  return [
    '| Dostawca | Uwierzytelnianie | Domyślny model | Obsługiwane modele / endpointy |',
    '|---|---|---|---|',
    `| **Google Gemini** | Nagłówek (\`x-goog-api-key\`) przez \`AIza...\` (Google AI Studio) lub \`AQ....\` (Vertex AI Express) | \`${snapshot.gemini.default}\` | ${gemList} |`,
    `| **Anthropic Claude** | Nagłówek (\`x-api-key\`) przez \`sk-ant-...\` | \`${snapshot.claude.default}\` | ${claudeList} |`,
    '| **Ollama (lokalnie)** | Brak (lokalna pętla zwrotna) | `llama3.2` | `http://localhost:11434/v1` (automatyczne wykrywanie modeli przez `/v1/models`) |',
    '| **LM Studio (lokalnie)** | Brak (lokalna pętla zwrotna) | `local-model` | `http://localhost:1234/v1` |',
    '| **Własny endpoint zgodny z OpenAI** | Opcjonalny klucz bearer | Dowolny identyfikator modelu | **DeepSeek**, **OpenRouter**, **Groq**, **OpenAI**, **xAI (Grok)**, **Mistral**, vLLM lub dowolny endpoint `/v1/chat/completions` (skan `/v1/models` na żywo) |',
    '| **Silnik wiedzy offline** | Wbudowany | Deterministyczny | Automatycznie odpowiada na pytania o portfolio/repozytoria offline lub po wyczerpaniu limitu chmury |',
  ].join('\n');
}

function updateReadmeTable(readmePath, buildTable, snapshot) {
  if (!fs.existsSync(readmePath)) return false;
  const startMarker = '<!-- AI-MODELS-TABLE:START -->';
  const endMarker = '<!-- AI-MODELS-TABLE:END -->';
  const raw = fs.readFileSync(readmePath, 'utf-8');
  const startIdx = raw.indexOf(startMarker);
  const endIdx = raw.indexOf(endMarker);
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return false;

  const replacement = `${startMarker}\n${buildTable(snapshot)}\n${endMarker}`;
  const updated = raw.slice(0, startIdx) + replacement + raw.slice(endIdx + endMarker.length);
  if (updated === raw) return false;
  if (!DRY_RUN) {
    fs.writeFileSync(readmePath, updated, 'utf-8');
  }
  return true;
}

async function main() {
  const current = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf-8'));
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const anthropicKey = (process.env.ANTHROPIC_API_KEY || '').trim();

  let changed = false;
  const next = {
    updatedAt: current.updatedAt,
    gemini: { ...current.gemini, models: [...current.gemini.models] },
    claude: { ...current.claude, models: [...current.claude.models] },
  };

  if (geminiKey) {
    const models = await fetchGeminiModels(geminiKey);
    const def = pickDefault(current.gemini.default, models, /flash-lite|flash/i);
    if (JSON.stringify(models) !== JSON.stringify(current.gemini.models) || def !== current.gemini.default) {
      next.gemini = { default: def, models };
      changed = true;
      console.log(`Gemini updated: ${models.length} models (default: ${def})`);
    } else {
      console.log('Gemini: already up to date.');
    }
  } else {
    console.log('Gemini: skipped (GEMINI_API_KEY not set).');
  }

  if (anthropicKey) {
    const models = await fetchClaudeModels(anthropicKey);
    const def = pickDefault(current.claude.default, models, /haiku/i);
    if (JSON.stringify(models) !== JSON.stringify(current.claude.models) || def !== current.claude.default) {
      next.claude = { default: def, models };
      changed = true;
      console.log(`Claude updated: ${models.length} models (default: ${def})`);
    } else {
      console.log('Claude: already up to date.');
    }
  } else {
    console.log('Claude: skipped (ANTHROPIC_API_KEY not set).');
  }

  if (changed) {
    next.updatedAt = new Date().toISOString().slice(0, 10);
    if (!DRY_RUN) {
      fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(next, null, 2) + '\n', 'utf-8');
    }
  }

  const readmeChanged = updateReadmeTable(README_PATH, buildReadmeTable, next);
  if (readmeChanged) {
    console.log('README.md AI models table synced.');
  }
  const readmePlChanged = updateReadmeTable(README_PL_PATH, buildReadmeTablePl, next);
  if (readmePlChanged) {
    console.log('README.pl.md AI models table synced.');
  }
  if (!changed && !readmeChanged && !readmePlChanged) {
    console.log('No model changes detected.');
  }
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
