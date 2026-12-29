/**
 * Shared C1-continuous track geometry and camera path for The Forge Line:
 *   1. Straight Projects Rail (-Z):  x = 0, z = +10 -> -196 (Stations 00..08)
 *   2. 90-degree Right-Turn Arc:     R = 14, center (14, -196), alpha 0 -> pi/2
 *   3. Straight Team Rail (+X):      z = -210, x = 14 -> 46 (Station 09 at x = 34)
 */

export const PROJECTS_RAIL_START_Z = 10;
export const TURN_START_Z = -196;
export const TURN_RADIUS = 14;
export const TEAM_RAIL_Z = -210;
export const TEAM_RAIL_END_X = 46;

export const STRAIGHT_PROJECTS_LENGTH = PROJECTS_RAIL_START_Z - TURN_START_Z; // 206
export const TURN_ARC_LENGTH = (TURN_RADIUS * Math.PI) / 2; // ~21.9911
export const STRAIGHT_TEAM_LENGTH = TEAM_RAIL_END_X - TURN_RADIUS; // 32
export const TOTAL_RAIL_LENGTH =
  STRAIGHT_PROJECTS_LENGTH + TURN_ARC_LENGTH + STRAIGHT_TEAM_LENGTH;

export const TEAM_STATION_POS = { x: 34, z: TEAM_RAIL_Z } as const;
export const TEAM_CAM_X_DESKTOP = 23;
export const TEAM_CAM_X_MOBILE = 21;

export interface RailSample {
  x: number;
  z: number;
  tx: number;
  tz: number;
}

export interface TurnCameraPose {
  camPos: { x: number; y: number; z: number };
  lookPos: { x: number; y: number; z: number };
}

function easeSmooth(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/**
 * Samples position (x, z) and forward unit tangent (tx, tz) at arc-length
 * distance s measured from (0, PROJECTS_RAIL_START_Z).
 */
export function sampleRailPoint(distance: number): RailSample {
  const s = Math.min(TOTAL_RAIL_LENGTH, Math.max(0, distance));

  // Segment 1: straight along -Z
  if (s <= STRAIGHT_PROJECTS_LENGTH) {
    return {
      x: 0,
      z: PROJECTS_RAIL_START_Z - s,
      tx: 0,
      tz: -1,
    };
  }

  // Segment 2: 90-degree right-turn arc centered at (TURN_RADIUS, TURN_START_Z)
  const arcS = s - STRAIGHT_PROJECTS_LENGTH;
  if (arcS <= TURN_ARC_LENGTH) {
    const alpha = arcS / TURN_RADIUS; // 0 -> pi/2
    const sinA = Math.sin(alpha);
    const cosA = Math.cos(alpha);
    return {
      x: TURN_RADIUS * (1 - cosA),
      z: TURN_START_Z - TURN_RADIUS * sinA,
      tx: sinA,
      tz: -cosA,
    };
  }

  // Segment 3: straight Team presenting rail along +X
  const teamS = arcS - TURN_ARC_LENGTH;
  return {
    x: TURN_RADIUS + teamS,
    z: TEAM_RAIL_Z,
    tx: 1,
    tz: 0,
  };
}

/**
 * Smoothly moves camera & look target from Project 08 (#itrc-website) around
 * the 90-degree right turn onto the perpendicular Team presenting rail (+X).
 * Guarantees exact continuity at t = 0 and straight +X alignment at t = 1.
 */
export function sampleTeamTurnCamera(t: number, isNarrow: boolean): TurnCameraPose {
  // Complete the smooth 90° turn over t ∈ [0, 0.88] and hold cleanly at #team for [0.88, 1.0]
  const u = Math.min(1, Math.max(0, t / 0.88));
  const eased = easeSmooth(u);

  const camOffsetStart = isNarrow ? 13.0 : 11.4;
  const camOffsetEnd = isNarrow ? TEAM_STATION_POS.x - TEAM_CAM_X_MOBILE : TEAM_STATION_POS.x - TEAM_CAM_X_DESKTOP; // 13 or 11
  const lookAhead = camOffsetStart + (camOffsetEnd - camOffsetStart) * eased;

  const camStartDist = PROJECTS_RAIL_START_Z - (isNarrow ? -179.0 : -180.6); // 189.0 or 190.6
  const camEndX = isNarrow ? TEAM_CAM_X_MOBILE : TEAM_CAM_X_DESKTOP;
  const camEndDist = STRAIGHT_PROJECTS_LENGTH + TURN_ARC_LENGTH + (camEndX - TURN_RADIUS);

  const camDist = camStartDist + (camEndDist - camStartDist) * eased;
  const camSample = sampleRailPoint(camDist);
  const lookSample = sampleRailPoint(camDist + lookAhead);

  const baseCamY = isNarrow ? 2.7 : 2.35;
  const teamCamY = isNarrow ? 2.5 : 2.1;

  return {
    camPos: {
      x: camSample.x,
      y: baseCamY + (teamCamY - baseCamY) * eased,
      z: camSample.z,
    },
    lookPos: {
      x: lookSample.x,
      y: 1.15 + (1.95 - 1.15) * eased,
      z: lookSample.z,
    },
  };
}
