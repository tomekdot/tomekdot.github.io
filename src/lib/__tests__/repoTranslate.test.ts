import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  isLikelyEnglishText,
  needsPolishTranslation,
  resolveRepoPolishDesc,
  translateRepoDescInstantPl,
} from '../repoTranslate';

describe('repoTranslate', () => {
  it('distinguishes English descriptions from Polish descriptions', () => {
    assert.equal(isLikelyEnglishText('Openplanet plugin for Trackmania maps with live filtering'), true);
    assert.equal(isLikelyEnglishText('Wtyczka Openplanet dla gry Trackmania z filtrowaniem na żywo'), false);
  });

  it('detects when a repository needs Polish translation', () => {
    assert.equal(needsPolishTranslation('Plugin for Trackmania', ''), true);
    assert.equal(needsPolishTranslation('Plugin for Trackmania', 'Plugin for Trackmania'), true);
    assert.equal(needsPolishTranslation('Plugin for Trackmania', 'Wtyczka dla gry Trackmania'), false);
  });

  it('translates English repo descriptions synchronously into readable Polish', () => {
    const pl = translateRepoDescInstantPl('README.md page');
    assert.equal(pl, 'Strona profilowa README.md na GitHub.');

    const pluginPl = translateRepoDescInstantPl('Openplanet plugin for ManiaPlanet 4');
    assert.match(pluginPl, /wtyczka/i);
    assert.match(pluginPl, /ManiaPlanet 4/);
  });

  it('prefers existing valid Polish descriptions in resolveRepoPolishDesc', () => {
    const existing = resolveRepoPolishDesc({
      name: 'custom-repo',
      desc: 'Openplanet plugin for Trackmania',
      descPl: 'Własna wtyczka Openplanet dla gry Trackmania.',
    });
    assert.equal(existing, 'Własna wtyczka Openplanet dla gry Trackmania.');
  });
});
