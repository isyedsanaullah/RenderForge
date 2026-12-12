export type RenderTier = 'desktop' | 'mobile' | 'reduced' | 'fallback';

export interface RenderProfileInput {
  reducedMotion: boolean;
  width: number;
  deviceMemory?: number;
  hardwareConcurrency?: number;
  webglSupported: boolean;
}

export interface RenderProfile {
  tier: RenderTier;
  enableWebGL: boolean;
  dpr: number;
  emberCount: number;
  antialias: boolean;
  ambientAnimation: boolean;
}

export function detectRenderProfile(input: RenderProfileInput): RenderProfile {
  if (!input.webglSupported) {
    return {
      tier: 'fallback',
      enableWebGL: false,
      dpr: 1,
      emberCount: 0,
      antialias: false,
      ambientAnimation: false,
    };
  }

  if (input.reducedMotion) {
    return {
      tier: 'reduced',
      enableWebGL: true,
      dpr: 1,
      emberCount: 0,
      antialias: false,
      ambientAnimation: false,
    };
  }

  const lowMem = input.deviceMemory !== undefined && input.deviceMemory <= 4;
  const lowCores = input.hardwareConcurrency !== undefined && input.hardwareConcurrency <= 4;
  const isSmallScreen = input.width < 820;

  if (isSmallScreen || lowMem || lowCores) {
    return {
      tier: 'mobile',
      enableWebGL: true,
      dpr: 1.25,
      emberCount: 85,
      antialias: false,
      ambientAnimation: true,
    };
  }

  return {
    tier: 'desktop',
    enableWebGL: true,
    dpr: 1.75,
    emberCount: 240,
    antialias: true,
    ambientAnimation: true,
  };
}
