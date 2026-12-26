import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PUBLIC = path.join(ROOT, 'public');

function pngSize(file: string): { width: number; height: number } {
  const bytes = fs.readFileSync(file);
  assert.deepEqual([...bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], `${file} must be a PNG`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe('orb brand assets', () => {
  it('ships the orb logo as favicon, ICO, apple-touch icon and PWA icons', () => {
    const svg = fs.readFileSync(path.join(PUBLIC, 'favicon.svg'), 'utf-8');
    assert.match(svg, /<image[^>]+href="data:image\/png;base64,/);
    assert.doesNotMatch(svg, /href="(?:https?:)?\/\//);

    const ico = fs.readFileSync(path.join(PUBLIC, 'favicon.ico'));
    assert.equal(ico.readUInt16LE(0), 0);
    assert.equal(ico.readUInt16LE(2), 1);
    const count = ico.readUInt16LE(4);
    assert.ok(count >= 3, 'favicon.ico should contain multiple sizes');
    const sizes: number[] = [];
    for (let i = 0; i < count; i += 1) {
      const entry = 6 + i * 16;
      sizes.push(ico[entry] === 0 ? 256 : ico[entry]);
      const length = ico.readUInt32LE(entry + 8);
      const offset = ico.readUInt32LE(entry + 12);
      assert.deepEqual([...ico.subarray(offset, offset + 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      assert.ok(offset + length <= ico.length);
    }
    for (const size of [16, 32, 48]) {
      assert.ok(sizes.includes(size), `favicon.ico should include ${size}x${size}`);
    }

    assert.deepEqual(pngSize(path.join(PUBLIC, 'apple-touch-icon.png')), { width: 180, height: 180 });
    assert.deepEqual(pngSize(path.join(PUBLIC, 'icons', 'icon-192.png')), { width: 192, height: 192 });
    assert.deepEqual(pngSize(path.join(PUBLIC, 'icons', 'icon-512.png')), { width: 512, height: 512 });
    assert.deepEqual(pngSize(path.join(PUBLIC, 'icons', 'maskable-512.png')), { width: 512, height: 512 });
    assert.deepEqual(pngSize(path.join(PUBLIC, 'logo.png')), { width: 225, height: 225 });
  });

  it('links the orb icon set from index.html and preloads the local logo', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf-8');
    assert.match(html, /rel="icon"[^>]+href="\.\/favicon\.ico/);
    assert.match(html, /rel="icon"[^>]+type="image\/svg\+xml"[^>]+href="\.\/favicon\.svg/);
    assert.match(html, /rel="apple-touch-icon"[^>]+href="\.\/apple-touch-icon\.png/);
    assert.match(html, /rel="manifest"[^>]+href="\.\/manifest\.webmanifest/);
    assert.match(html, /rel="preload"[^>]+href="\.\/logo\.png"/);
    assert.doesNotMatch(html, /avatars\.githubusercontent\.com/);
  });

  it('declares only orb icons in the web manifest', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'manifest.webmanifest'), 'utf-8')) as {
      icons?: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
    };
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 4);
    for (const icon of manifest.icons) {
      assert.ok(icon.src.startsWith('./'), `${icon.src} should be a local icon`);
      const rel = icon.src.replace(/^\.\//, '').split('?')[0];
      assert.ok(fs.existsSync(path.join(PUBLIC, rel)), `${rel} must exist in public/`);
    }
    assert.ok(manifest.icons.some((icon) => icon.purpose === 'maskable' && icon.src.includes('maskable-512.png')));
    assert.ok(manifest.icons.some((icon) => icon.src.includes('icon-192.png')));
    assert.ok(manifest.icons.some((icon) => icon.src.includes('icon-512.png')));
  });

  it('uses the local orb logo in the app UI instead of the remote GitHub avatar', () => {
    const app = fs.readFileSync(path.join(ROOT, 'src', 'App.tsx'), 'utf-8');
    assert.match(app, /const BRAND_LOGO_SRC = '\.\/logo\.png'/);
    assert.doesNotMatch(app, /avatars\.githubusercontent\.com/);
    const uses = app.match(/src=\{BRAND_LOGO_SRC\}/g) ?? [];
    assert.ok(uses.length >= 3, 'navbar, hero and footer should all render the orb logo');
  });

  it('shows the orb logo and real previews in both READMEs', () => {
    for (const readme of ['README.md', 'README.pl.md']) {
      const text = fs.readFileSync(path.join(ROOT, readme), 'utf-8');
      assert.match(text, /<img src="public\/logo\.png"/);
      for (const shot of ['desktop-preview.png', 'mobile-preview.png', 'constellation.gif']) {
        assert.ok(text.includes(`docs/screenshots/${shot}`), `${readme} should embed ${shot}`);
        assert.ok(fs.existsSync(path.join(ROOT, 'docs', 'screenshots', shot)), `${shot} must exist`);
      }
    }
  });

  it('ships a branded JPEG social card', () => {
    const card = fs.readFileSync(path.join(PUBLIC, 'og-card.jpg'));
    assert.deepEqual([...card.subarray(0, 3)], [0xff, 0xd8, 0xff]);
    assert.ok(card.length > 10_000);
  });

  it('points every ARD / AI-catalog manifest logoUrl at the local orb logo', () => {
    for (const rel of ['public/ard.json', 'public/ai-catalog.json', 'public/.well-known/ard.json', 'public/.well-known/ai-catalog.json']) {
      const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf-8')) as { host?: { logoUrl?: string } };
      assert.equal(manifest.host?.logoUrl, 'https://tomekdot.github.io/logo.png', `${rel} should use the orb logo`);
    }
  });
});
