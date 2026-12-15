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
import {
  getStatueState,
  STATUE_MAX_WOBBLE_X,
  STATUE_SIDE_ROTATION_Y,
} from '../src/engine/statueMesh.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SITE_ROOT = path.resolve(__dirname, '..');

describe('The Forge Line — Modular Rail Architecture & Dedicated Project Pages', () => {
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

  it('keeps background, opening, and each project 3D animation separated in dedicated files', () => {
    const engineDir = path.join(SITE_ROOT, 'src', 'engine');
    const requiredFiles = [
      'foundryBackground.ts',
      'openingStationObject.ts',
      'foundryScene.ts',
      'stations/shared.ts',
      'stations/index.ts',
      'stations/kap.ts',
      'stations/printq.ts',
      'stations/collegeshub.ts',
      'stations/itrcWorkforce.ts',
      'stations/uvems.ts',
      'stations/gifto.ts',
      'stations/nutritrack.ts',
      'stations/itrcWebsite.ts',
    ];
    for (const rel of requiredFiles) {
      expect(fs.existsSync(path.join(engineDir, rel))).toBe(true);
    }
    expect(fs.existsSync(path.join(engineDir, 'kapStationObject.ts'))).toBe(false);
    expect(fs.existsSync(path.join(engineDir, 'stationObjects.ts'))).toBe(false);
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

  it('removes Forge Map from / and generates dedicated static project pages under /projects/<id>/', () => {
    const distHtmlPath = path.join(SITE_ROOT, 'dist', 'index.html');
    if (!fs.existsSync(distHtmlPath)) {
      return;
    }

    const indexHtml = fs.readFileSync(distHtmlPath, 'utf8');
    expect(indexHtml).toContain('Sanaullah');
    expect(indexHtml).toContain('Full-Stack MERN Developer');
    expect(indexHtml).not.toContain('forge-map-overlay');
    expect(indexHtml).not.toContain('map-toggle-btn');
    expect(indexHtml).not.toContain('Forge Map');
    expect(indexHtml).not.toMatch(/panel\.renderforge/i);
    expect(indexHtml).not.toMatch(/\/admin/i);

    for (const station of ACTIVE_STATIONS) {
      const escapedName = station.name.replace(/&/g, '&amp;');
      expect(indexHtml).toContain(escapedName);
      expect(indexHtml).toContain(`href="/projects/${station.id}/"`);

      const detailPath = path.join(SITE_ROOT, 'dist', 'projects', station.id, 'index.html');
      expect(fs.existsSync(detailPath)).toBe(true);
      const detailHtml = fs.readFileSync(detailPath, 'utf8');
      expect(detailHtml).toContain(escapedName);
      expect(detailHtml).toContain(`href="/#${station.id}"`);
      expect(detailHtml).toContain('System Architecture Layers');
      expect(detailHtml).toContain('923135013303');
      expect(detailHtml).not.toMatch(/panel\.renderforge/i);
      expect(detailHtml).not.toMatch(/\/admin/i);
    }
  });

  it('guarantees [hidden] overrides utility display rules in global.css', () => {
    const cssPath = path.join(SITE_ROOT, 'src', 'styles', 'global.css');
    const css = fs.readFileSync(cssPath, 'utf8');
    expect(css).toMatch(/\[hidden\]\s*\{[^}]*display:\s*none\s*!important/i);
  });

  it('computes scroll-driven statue rotation, wobble, and skin tint monotonically and reversibly', () => {
    expect(fs.existsSync(path.join(SITE_ROOT, 'public', 'images', 'sanaullah-cutout.png'))).toBe(true);
    expect(fs.existsSync(path.join(SITE_ROOT, 'public', 'images', 'sanaullah-skin-mask.png'))).toBe(
      true
    );
    expect(fs.existsSync(path.join(SITE_ROOT, 'scripts', 'make-skin-mask.py'))).toBe(true);

    // Phase A (p = 0.00..0.20): side view held
    expect(getStatueState(0)).toEqual({
      rotationY: STATUE_SIDE_ROTATION_Y,
      rotationX: 0,
      skinTint: 0,
    });
    expect(getStatueState(0.2)).toEqual({
      rotationY: STATUE_SIDE_ROTATION_Y,
      rotationX: 0,
      skinTint: 0,
    });

    // Phase B (p = 0.20..0.60): easeInOutCubic turn from -0.9 to 0 with gentle x wobble
    const midTurn = getStatueState(0.4);
    expect(midTurn.rotationY).toBeCloseTo(STATUE_SIDE_ROTATION_Y * 0.5, 4);
    expect(midTurn.rotationX).toBeGreaterThan(0);
    expect(midTurn.rotationX).toBeLessThanOrEqual(STATUE_MAX_WOBBLE_X);
    expect(midTurn.skinTint).toBe(0);

    // Phase C (p = 0.60..0.85): front facing locked at 0, skin tint eases 0 -> 1
    expect(getStatueState(0.6)).toEqual({ rotationY: 0, rotationX: 0, skinTint: 0 });
    const midTint = getStatueState(0.725);
    expect(midTint.rotationY).toBe(0);
    expect(midTint.rotationX).toBe(0);
    expect(midTint.skinTint).toBeCloseTo(0.5, 4);

    // Phase D (p = 0.85..1.00): hold final state
    expect(getStatueState(0.85)).toEqual({ rotationY: 0, rotationX: 0, skinTint: 1 });
    expect(getStatueState(1)).toEqual({ rotationY: 0, rotationX: 0, skinTint: 1 });

    // Pure reversibility when scrolling back up
    expect(getStatueState(0.1)).toEqual(getStatueState(0));
  });
});
