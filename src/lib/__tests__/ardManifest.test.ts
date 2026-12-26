import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

interface ArdEntry {
  identifier?: string;
  displayName?: string;
  type?: string;
  url?: string;
  data?: unknown;
  representativeQueries?: string[];
}

interface ArdManifest {
  specVersion?: string;
  entries?: ArdEntry[];
}

const MANIFEST_PATHS = [
  'public/.well-known/ard.json',
  'public/.well-known/ai-catalog.json',
  'public/ard.json',
  'public/ai-catalog.json',
];

describe('ARD manifest and deployment config', () => {
  it('validates all published ARD / AI-catalog manifests against core schema rules', () => {
    const urnPattern = /^urn:air:[a-z0-9.-]+:[a-z0-9.-]+:[a-z0-9._-]+$/i;

    for (const relPath of MANIFEST_PATHS) {
      const fullPath = path.resolve(process.cwd(), relPath);
      const raw = fs.readFileSync(fullPath, 'utf-8');
      const parsed = JSON.parse(raw) as ArdManifest;

      assert.equal(parsed.specVersion, '1.0', `${relPath} specVersion must be 1.0`);
      assert.ok(Array.isArray(parsed.entries), `${relPath} must define an entries array`);

      for (const entry of parsed.entries) {
        assert.ok(
          typeof entry.identifier === 'string' && urnPattern.test(entry.identifier),
          `${relPath} entry identifier must match urn:air:<publisher>:<namespace>:<name>`
        );
        assert.ok(
          typeof entry.displayName === 'string' && entry.displayName.trim().length > 0,
          `${relPath} entry must define displayName`
        );
        assert.ok(
          typeof entry.type === 'string' && entry.type.includes('/'),
          `${relPath} entry must define a media type`
        );

        const hasUrl = typeof entry.url === 'string' && entry.url.trim().length > 0;
        const hasData = entry.data !== undefined;
        assert.notEqual(
          hasUrl,
          hasData,
          `${relPath} entry must specify exactly one of url or inline data`
        );
        assert.ok(
          Array.isArray(entry.representativeQueries) && entry.representativeQueries.length >= 2,
          `${relPath} entry should include at least 2 representativeQueries`
        );
      }
    }
  });

  it('includes hidden files in GitHub Pages deploy workflow so .well-known is served', () => {
    const workflowPath = path.resolve(process.cwd(), '.github/workflows/deploy.yml');
    const workflow = fs.readFileSync(workflowPath, 'utf-8');
    assert.match(workflow, /upload-pages-artifact@v\d+[\s\S]*?include-hidden-files:\s*true/);
  });

  it('advertises canonical ARD discovery via robots.txt and index.html', () => {
    const robots = fs.readFileSync(path.resolve(process.cwd(), 'public/robots.txt'), 'utf-8');
    assert.match(robots, /^Agentmap:\s*https:\/\/tomekdot\.github\.io\/\.well-known\/ard\.json$/m);

    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
    assert.match(html, /<link\s+rel="ard"\s+href="\.\/\.well-known\/ard\.json"/);
    assert.doesNotMatch(html, /rel="ai-catalog"/);
  });
});
