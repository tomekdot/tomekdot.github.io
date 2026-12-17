import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  extractReadmeFeatures,
  extractReadmeOverview,
  extractReadmeSpecs,
  extractRepoFiles,
  isBoilerplateText,
  stripMarkdownArtefacts,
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
