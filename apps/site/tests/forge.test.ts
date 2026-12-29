import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ACTIVE_STATIONS,
  OPENING_STATION,
  OWNER_CONTACT,
  TEAM_STATION,
  buildProjectWhatsAppUrl,
} from '../src/data/forge.js';
import { detectRenderProfile } from '../src/engine/quality.js';
import {
  TEAM_RAIL_Z,
  TEAM_STATION_POS,
  TOTAL_RAIL_LENGTH,
  TURN_RADIUS,
  sampleRailPoint,
  sampleTeamTurnCamera,
} from '../src/engine/railCurve.js';
import {
  CURVE_BEND_DEPTH,
  STATUE_FIXED_ROTATION_X,
  STATUE_FIXED_ROTATION_Y,
  STATUE_REVEAL_RANGE,
  computeDesktopStatueZ,
  getStatueVisibility,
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
    expect(OPENING_STATION.brandName).toBe('RenderForge');
    expect(OPENING_STATION.hash).toBe('');
    expect(OPENING_STATION.logoSrc).toBe('/brand/renderforge-logo.png');
    expect(fs.existsSync(path.join(SITE_ROOT, 'public', 'brand', 'renderforge-logo.png'))).toBe(
      true
    );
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

    const serialized = JSON.stringify({
      OPENING_STATION,
      OWNER_CONTACT,
      TEAM_STATION,
      ACTIVE_STATIONS,
    });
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
    expect(indexHtml).toContain('RenderForge');
    expect(indexHtml).toContain('/brand/renderforge-logo.png');
    expect(indexHtml).toContain('Software Engineering Studio');
    expect(indexHtml).not.toContain('href="#opening"');
    expect(indexHtml).toContain('Sanaullah');
    expect(indexHtml).toContain('Full-Stack MERN Developer');
    expect(indexHtml).toContain('id="team"');
    expect(indexHtml).toContain('Station 09');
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

  it('keeps the Team statue fixed with zero motion and reveals it only around the right turn', () => {
    expect(fs.existsSync(path.join(SITE_ROOT, 'public', 'images', 'sanaullah-cutout.png'))).toBe(true);
    expect(fs.existsSync(path.join(SITE_ROOT, 'public', 'images', 'sanaullah-skin-mask.png'))).toBe(
      true
    );
    expect(fs.existsSync(path.join(SITE_ROOT, 'scripts', 'make-skin-mask.py'))).toBe(true);

    expect(TEAM_STATION.id).toBe('team');
    expect(TEAM_STATION.zPosition).toBe(TEAM_RAIL_Z);
    expect(STATUE_FIXED_ROTATION_X).toBe(0);
    expect(STATUE_FIXED_ROTATION_Y).toBeLessThan(-Math.PI / 2 - 0.25);
    expect(CURVE_BEND_DEPTH).toBeGreaterThan(0);

    // Far-right Z shifts further right on wider 16:9 screens than 16:10
    const z16x9 = computeDesktopStatueZ(16 / 9);
    const z16x10 = computeDesktopStatueZ(16 / 10);
    expect(z16x9).toBeGreaterThan(z16x10);
    expect(z16x10).toBeGreaterThan(TEAM_RAIL_Z + 2.5);

    // Completely hidden on Opening (00) and Projects 01..07
    expect(getStatueVisibility(0)).toBe(0);
    expect(getStatueVisibility(1 / 9)).toBe(0);
    expect(getStatueVisibility(0.5)).toBe(0);
    expect(getStatueVisibility(STATUE_REVEAL_RANGE.start)).toBe(0);

    // Smoothly rises as camera banks around the right turn into Station 09 (#team)
    const mid = (STATUE_REVEAL_RANGE.start + STATUE_REVEAL_RANGE.end) / 2;
    expect(getStatueVisibility(mid)).toBeCloseTo(0.5, 4);
    expect(getStatueVisibility(STATUE_REVEAL_RANGE.end)).toBe(1);
    expect(getStatueVisibility(1)).toBe(1);
  });

  it('curves the crimson rail 90 degrees right seamlessly into the perpendicular Team rail', () => {
    const startPt = sampleRailPoint(0);
    expect(startPt.x).toBe(0);
    expect(startPt.z).toBe(10);
    expect(startPt.tx).toBe(0);
    expect(startPt.tz).toBe(-1);

    const endPt = sampleRailPoint(TOTAL_RAIL_LENGTH);
    expect(endPt.x).toBeCloseTo(46, 6);
    expect(endPt.z).toBeCloseTo(TEAM_RAIL_Z, 6);
    expect(endPt.tx).toBeCloseTo(1, 6);
    expect(endPt.tz).toBeCloseTo(0, 6);

    const t0 = sampleTeamTurnCamera(0, false);
    expect(t0.camPos.x).toBeCloseTo(0, 4);
    expect(t0.camPos.y).toBeCloseTo(2.35, 4);
    expect(t0.camPos.z).toBeCloseTo(-180.6, 4);
    expect(t0.lookPos.x).toBeCloseTo(0, 4);
    expect(t0.lookPos.y).toBeCloseTo(1.15, 4);
    expect(t0.lookPos.z).toBeCloseTo(-192.0, 4);

    const tMid = sampleTeamTurnCamera(0.5, false);
    expect(tMid.camPos.x).toBeGreaterThan(0);
    expect(tMid.camPos.x).toBeLessThan(TURN_RADIUS);
    expect(tMid.lookPos.x).toBeGreaterThan(tMid.camPos.x);

    const t1 = sampleTeamTurnCamera(1, false);
    expect(t1.camPos.x).toBeCloseTo(23, 4);
    expect(t1.camPos.y).toBeCloseTo(2.1, 4);
    expect(t1.camPos.z).toBeCloseTo(TEAM_RAIL_Z, 4);
    expect(t1.lookPos.x).toBeCloseTo(TEAM_STATION_POS.x, 4);
    expect(t1.lookPos.y).toBeCloseTo(1.95, 4);
    expect(t1.lookPos.z).toBeCloseTo(TEAM_STATION_POS.z, 4);
  });
});
