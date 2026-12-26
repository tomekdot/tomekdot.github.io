import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  findRepoByName,
  getTabCompletion,
  parseCommandLine,
  resolveCategory,
} from '../terminalCommands';
import type { Repository } from '../../types';

const SAMPLE_REPOS: Repository[] = [
  {
    name: 'flare-hunt',
    desc: 'Quest plugin',
    lang: 'JavaScript',
    cat: ['trackmania'],
    url: 'https://github.com/tomekdot/flare-hunt',
    stars: 1,
    forks: 0,
    commitsCount: 10,
  },
  {
    name: 'map-search-dev',
    desc: 'Search maps',
    lang: 'AngelScript',
    cat: ['openplanet'],
    url: 'https://github.com/tomekdot/map-search-dev',
    stars: 1,
    forks: 0,
    commitsCount: 20,
  },
];

describe('terminalCommands', () => {
  it('parses command lines into structured tokens', () => {
    const parsed = parseCommandLine('  git   open   flare-hunt  ');
    assert.equal(parsed.primary, 'git');
    assert.equal(parsed.subAction, 'open');
    assert.equal(parsed.argument, 'open flare-hunt');
    assert.deepEqual(parsed.parts, ['git', 'open', 'flare-hunt']);
  });

  it('resolves exact and unique prefix categories', () => {
    assert.equal(resolveCategory('openplanet').matched, 'openplanet');
    assert.equal(resolveCategory('open').matched, 'openplanet');
    assert.equal(resolveCategory('nonexistent').error, true);
  });

  it('finds repositories by exact, prefix, substring, or GitHub URL', () => {
    assert.equal(findRepoByName('flare-hunt', SAMPLE_REPOS)?.name, 'flare-hunt');
    assert.equal(findRepoByName('map-search', SAMPLE_REPOS)?.name, 'map-search-dev');
    assert.equal(findRepoByName('https://github.com/tomekdot/flare-hunt.git', SAMPLE_REPOS)?.name, 'flare-hunt');
    assert.equal(findRepoByName('missing-repo', SAMPLE_REPOS), null);
  });

  it('provides tab completion for commands, git subcommands, and repo names', () => {
    assert.equal(getTabCompletion('hel', SAMPLE_REPOS), 'help ');
    assert.equal(getTabCompletion('git st', SAMPLE_REPOS), 'git status ');
    assert.equal(getTabCompletion('open fl', SAMPLE_REPOS), 'open flare-hunt ');
    assert.equal(getTabCompletion('filter op', SAMPLE_REPOS), 'filter openplanet ');
  });
});
