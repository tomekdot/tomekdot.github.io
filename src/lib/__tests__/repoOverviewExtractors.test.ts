import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  extractReadmeFeatures,
  extractReadmeOverview,
  extractReadmeSpecs,
  extractRepoFiles,
  isBoilerplateText,
  normalizeEllipsis,
  stripMarkdownArtefacts,
  truncateAtSentenceBoundary,
} from '../repoOverviewExtractors';

describe('repoOverviewExtractors', () => {
  it('strips raw markdown artefacts, emojis, and <kbd> cleanly', () => {
    assert.equal(
      stripMarkdownArtefacts('- ✅ **Fast search**: Finds maps using <kbd>Alt</kbd>+<kbd>M</kbd>', true),
      '**Fast search**: Finds maps using `Alt`+`M`'
    );
    assert.equal(
      stripMarkdownArtefacts('- ✅ **Fast search**: Finds maps using <kbd>Alt</kbd>+<kbd>M</kbd>', false),
      'Fast search: Finds maps using Alt+M'
    );
    assert.equal(stripMarkdownArtefacts('🚀 **Core engine** with [docs](https://example.com)', false), 'Core engine with docs');
  });

  it('preserves angle-bracket URL placeholders while stripping known HTML tags', () => {
    assert.equal(
      stripMarkdownArtefacts('Use https://<worker>.<account>.workers.dev with <token> and <b>bold</b> <div>box</div> <script>alert(1)</script>.', false),
      'Use https://<worker>.<account>.workers.dev with <token> and bold box alert(1) .'
    );
    assert.equal(
      stripMarkdownArtefacts('Endpoint: `https://<worker>.<account>.workers.dev/ml/claim` and <img src="x" onerror="y">', true),
      'Endpoint: `https://<worker>.<account>.workers.dev/ml/claim` and'
    );
  });

  it('normalizes repeated dots into a single ellipsis and truncates at sentence boundaries', () => {
    assert.equal(normalizeEllipsis('someone else\'s database....'), 'someone else\'s database…');
    assert.equal(normalizeEllipsis('database.…'), 'database…');
    assert.equal(normalizeEllipsis('wait .… what'), 'wait … what');
    assert.equal(normalizeEllipsis('loading...'), 'loading…');

    const multi = 'The first sentence clearly explains the core goal of this plugin. The second sentence adds extra details about deployment quotas and limits that go past the cap.';
    assert.equal(
      truncateAtSentenceBoundary(multi, 100),
      'The first sentence clearly explains the core goal of this plugin.'
    );

    const singleLong = 'This is a single long sentence without any early period that should cut cleanly between words instead of chopping midword';
    const cut = truncateAtSentenceBoundary(singleLong, 60);
    assert.ok(cut.endsWith('…'));
    assert.ok(!cut.endsWith('….'));
    assert.ok(!cut.includes('....'));
    assert.ok(cut.length <= 60);
  });

  it('keeps only the first intro paragraph as summary and strips leading Requirements & limits label', () => {
    const flareHuntReadme = `
# flare-hunt

A "find the flare" quest for ManiaPlanet / Trackmania maps: one live HUD panel, silent MediaTracker triggers that report claims, and durable storage in Cloudflare D1.

Second intro paragraph that should not be merged into the summary block.

**Requirements & limits:** Run your own worker. There is no shared public instance: every map or server must deploy its own copy and use its own https://<worker>.<account>.workers.dev URL, so players on one map never consume another owner's Cloudflare quota or write to someone else's database....
`;
    const overview = extractReadmeOverview(flareHuntReadme);
    assert.equal(
      overview.summary,
      'A "find the flare" quest for ManiaPlanet / Trackmania maps: one live HUD panel, silent MediaTracker triggers that report claims, and durable storage in Cloudflare D1.'
    );
    assert.equal(overview.constraints.length, 1);
    assert.match(overview.constraints[0], /^Run your own worker\./);
    assert.match(overview.constraints[0], /https:\/\/<worker>\.<account>\.workers\.dev/);
    assert.ok(!overview.constraints[0].includes('....'));
    assert.ok(overview.constraints[0].endsWith('…'));
  });

  it('extracts concrete README overview summary and documented constraints without badges or install steps', () => {
    const mapSearchReadme = `
# Map Search

A searchable view over the map pool of the current server or channel in ManiaPlanet 4 (Trackmania 2), built as an Openplanet plugin for players and mappers who need to find a map without scrolling the game dialog.

![ManiaPlanet 4](https://img.shields.io/badge/ManiaPlanet-4-informational) [![Openplanet 1.29](https://img.shields.io/badge/Openplanet-1.29-informational)](https://openplanet.dev)

![Map Search quick panel over the SELECT NEXT MAP dialog](docs/img/window-server.webp)

**Install:** copy the \`map-search-dev\` folder into \`Openplanet4\\Plugins\`, enable developer mode, then press <kbd>Alt</kbd>+<kbd>M</kbd> in game.

> [!WARNING]
> Development build \`v0.1.7-dev\`: it is **not** on the official Openplanet plugin list, and unsigned plugin folders require developer mode in Openplanet. Requirements: ManiaPlanet 4 and Openplanet 1.29.

[Features](#features) | [Quick start](#quick-start)

## Features
- **Two separate sources.** SERVER PLAYLIST never reads the local map folder.

## Known limitations
- Channels often announce an empty ChallengeNames list until the dialog is scanned.
`;
    const overview = extractReadmeOverview(mapSearchReadme);
    assert.equal(
      overview.summary,
      'A searchable view over the map pool of the current server or channel in ManiaPlanet 4 (Trackmania 2), built as an Openplanet plugin for players and mappers who need to find a map without scrolling the game dialog.'
    );
    assert.equal(overview.constraints.length, 2);
    assert.match(overview.constraints[0], /Development build v0\.1\.7-dev/);
    assert.match(overview.constraints[0], /Requirements: ManiaPlanet 4 and Openplanet 1\.29/);
    assert.match(overview.constraints[1], /Channels often announce an empty ChallengeNames list/);
  });

  it('extracts highlights strictly from feature/highlight sections and skips install/commands', () => {
    const readme = `
# map-search-dev

## Features
- **Instant search**: Filter local maps quickly by name or author
- **Hotkeys**: Toggle overlay with <kbd>Alt</kbd>+<kbd>M</kbd>
- Verified codebase only

## Installation
- Clone into OpenplanetScripts/Plugins
- Reload scripts

## Commands
- \`/search <query>\` — Search command
`;
    const features = extractReadmeFeatures(readme);
    assert.equal(features.length, 2);
    assert.match(features[0], /Instant search/);
    assert.match(features[1], /Hotkeys/);
    assert.ok(!features.some((f) => /Clone into OpenplanetScripts/i.test(f)));
    assert.ok(!features.some((f) => /Verified codebase only/i.test(f)));
  });

  it('extracts documented files cleanly and ignores code blocks & tables without files', () => {
    const readmeWithFiles = `
## Architecture
| File | Description |
| --- | --- |
| \`src/Main.as\` | Entry point and Dear ImGui loop |
| \`src/Search/Indexer.as\` | Local map index builder |

\`\`\`python
print("ignore non-tree code")
\`\`\`
`;
    const files = extractRepoFiles(readmeWithFiles);
    assert.equal(files.length, 2);
    assert.equal(files[0].path, 'src/Main.as');
    assert.equal(files[0].desc, 'Entry point and Dear ImGui loop');

    const readmeWithoutFiles = `
# ai-agent-skills
## Overview
Collection of workflow skills for coding agents.
- **node24-audit** — Checks GitHub Actions for Node 20 usage
`;
    assert.deepEqual(extractRepoFiles(readmeWithoutFiles), []);
  });

  it('extracts technical specifications from README tables without inventing missing fields', () => {
    const readme = `
| Property | Value |
| --- | --- |
| Type | Openplanet Plugin |
| Runtime | AngelScript / Dear ImGui |
| Target | Trackmania 2020 |
| Storage | Local JSON cache |
`;
    const specs = extractReadmeSpecs(readme);
    assert.equal(specs.type, 'Openplanet Plugin');
    assert.equal(specs.runtime, 'AngelScript / Dear ImGui');
    assert.equal(specs.target, 'Trackmania 2020');
    assert.equal(specs.storage, 'Local JSON cache');
    assert.equal(specs.ui, undefined);
  });

  it('flags known generic boilerplate strings accurately', () => {
    assert.equal(isBoilerplateText('Native in-game HUD interface rendered inside TrackMania using Dear ImGui bindings'), true);
    assert.equal(isBoilerplateText('Active / Verified'), true);
    assert.equal(isBoilerplateText('Real-time map browser with fuzzy author matching'), false);
  });
});
