import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ACTIVE_STATIONS,
  OPENING_STATION,
  OWNER_CONTACT,
  buildProjectWhatsAppUrl,
} from '../src/data/forge.js';
import { detectRenderProfile } from '../src/engine/quality.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SITE_ROOT = path.resolve(__dirname, '..');

describe('The Forge Line — All 8 Stations & Compact 3D Glassy Cards', () => {
  it('detects device GPU/accessibility profiles cleanly without blank screen', () => {
    expect(
      detectRenderProfile({
        reducedMotion: false,
        width: 1440,
        deviceMemory: 16,
        hardwareConcurrency: 8,
        webglSupported: true,
      })
    ).toMatchObject({ tier: 'desktop', enableWebGL: true });

    expect(
      detectRenderProfile({
        reducedMotion: false,
        width: 390,
        deviceMemory: 4,
        hardwareConcurrency: 4,
        webglSupported: true,
      })
    ).toMatchObject({ tier: 'mobile', enableWebGL: true, antialias: false });

    expect(
      detectRenderProfile({
        reducedMotion: true,
        width: 1440,
        webglSupported: true,
      })
    ).toMatchObject({ tier: 'reduced', ambientAnimation: false });

    expect(
      detectRenderProfile({
        reducedMotion: false,
        width: 1440,
        webglSupported: false,
      })
    ).toMatchObject({ tier: 'fallback', enableWebGL: false });
  });

  it('keeps opening & all 8 project stations honest, complete, and free of admin links or unverified claims', () => {
    expect(OPENING_STATION.title).toBe('Sanaullah');
    expect(OPENING_STATION.subtitle).toBe('Full-Stack MERN Developer');
    expect(OWNER_CONTACT.whatsappNumber).toBe('923135013303');
    expect(ACTIVE_STATIONS).toHaveLength(8);

    const expectedIds = [
      'kap',
      'printq',
      'collegeshub',
      'itrc-workforce',
      'uvems',
      'gifto',
      'nutritrack',
      'itrc-website',
    ];
    expect(ACTIVE_STATIONS.map((s) => s.id)).toEqual(expectedIds);

    ACTIVE_STATIONS.forEach((station, idx) => {
      expect(station.zPosition).toBe(-24 * (idx + 1));
      expect(station.hash).toBe(`#${station.id}`);
      expect(station.whatItIs.length).toBeGreaterThan(15);
      expect(station.whatItOffers).toHaveLength(3);
      expect(station.architecture.screen.details.length).toBeGreaterThan(0);
      expect(station.architecture.api.details.length).toBeGreaterThan(0);
      expect(station.architecture.database.details.length).toBeGreaterThan(0);

      const waUrl = buildProjectWhatsAppUrl(station.name);
      expect(waUrl).toContain('https://wa.me/923135013303?text=');
      expect(decodeURIComponent(waUrl)).toContain(station.name);
    });

    const kap = ACTIVE_STATIONS.find((s) => s.id === 'kap')!;
    expect(kap.status).toBe('Live in production');
    expect(kap.screenshots).toEqual([]);

    const printq = ACTIVE_STATIONS.find((s) => s.id === 'printq')!;
    expect(printq.status).toBe('In development');

    const serialized = JSON.stringify({ OPENING_STATION, OWNER_CONTACT, ACTIVE_STATIONS });
    expect(serialized).not.toMatch(/panel\.renderforge/i);
    expect(serialized).not.toMatch(/\/admin/i);
    expect(serialized).not.toContain('8+');
    expect(serialized).not.toContain('< 24h');
    expect(serialized).not.toContain('2,100+');
    expect(serialized).not.toContain('2,160+');
    expect(serialized).not.toContain('68+');
  });

  it('builds static HTML containing real SEO text for all 8 projects and zero forbidden admin links', () => {
    const distHtmlPath = path.join(SITE_ROOT, 'dist', 'index.html');
    if (!fs.existsSync(distHtmlPath)) {
      return;
    }
    const html = fs.readFileSync(distHtmlPath, 'utf8');
    expect(html).toContain('Sanaullah');
    expect(html).toContain('Full-Stack MERN Developer');
    expect(html).toContain('923135013303');
    expect(html).toContain('In development');
    for (const station of ACTIVE_STATIONS) {
      const escapedName = station.name.replace(/&/g, '&amp;');
      expect(html).toContain(escapedName);
      expect(html).toContain(`id="${station.id}"`);
      expect(html).toContain(`data-fly-station="${station.id}"`);
    }
    expect(html).toContain('data-fly-station="opening"');
    expect(html).not.toMatch(/panel\.renderforge/i);
    expect(html).not.toMatch(/\/admin/i);
  });

  it('guarantees [hidden] overrides utility display rules in global.css', () => {
    const cssPath = path.join(SITE_ROOT, 'src', 'styles', 'global.css');
    const css = fs.readFileSync(cssPath, 'utf8');
    expect(css).toMatch(/\[hidden\]\s*\{[^}]*display:\s*none\s*!important/i);
  });
});
