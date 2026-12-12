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

describe('The Forge Line — Step 1 (Opening + KAP Station)', () => {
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

  it('keeps opening & KAP data honest, complete, and free of admin links or unverified claims', () => {
    expect(OPENING_STATION.title).toBe('Sanaullah');
    expect(OPENING_STATION.subtitle).toBe('Full-Stack MERN Developer');
    expect(OWNER_CONTACT.whatsappNumber).toBe('923135013303');
    expect(ACTIVE_STATIONS).toHaveLength(1);

    const kap = ACTIVE_STATIONS[0]!;
    expect(kap.id).toBe('kap');
    expect(kap.hash).toBe('#kap');
    expect(kap.status).toBe('Live in production');
    expect(kap.screenshots).toEqual([]);
    expect(kap.architecture.screen.details.length).toBeGreaterThan(0);
    expect(kap.architecture.api.details.length).toBeGreaterThan(0);
    expect(kap.architecture.database.details.length).toBeGreaterThan(0);

    const waUrl = buildProjectWhatsAppUrl(kap.name);
    expect(waUrl).toContain('https://wa.me/923135013303?text=');
    expect(decodeURIComponent(waUrl)).toContain(kap.name);

    const serialized = JSON.stringify({ OPENING_STATION, OWNER_CONTACT, ACTIVE_STATIONS });
    expect(serialized).not.toMatch(/panel\.renderforge/i);
    expect(serialized).not.toMatch(/\/admin/i);
    expect(serialized).not.toContain('8+');
    expect(serialized).not.toContain('< 24h');
    expect(serialized).not.toContain('2,100+');
    expect(serialized).not.toContain('2,160+');
    expect(serialized).not.toContain('68+');
  });

  it('builds static HTML containing real SEO text and zero forbidden admin links', () => {
    const distHtmlPath = path.join(SITE_ROOT, 'dist', 'index.html');
    if (!fs.existsSync(distHtmlPath)) {
      return;
    }
    const html = fs.readFileSync(distHtmlPath, 'utf8');
    expect(html).toContain('Sanaullah');
    expect(html).toContain('Full-Stack MERN Developer');
    expect(html).toContain('KAP Inventory &amp; POS');
    expect(html).toContain('Separate Shop Vaults (MongoDB)');
    expect(html).toContain('923135013303');
    expect(html).not.toMatch(/panel\.renderforge/i);
    expect(html).not.toMatch(/\/admin/i);
  });
});
