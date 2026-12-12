import { buildCollegesHub } from './collegeshub';
import { buildGifto } from './gifto';
import { buildItrcWebsite } from './itrcWebsite';
import { buildItrcWorkforce } from './itrcWorkforce';
import { buildKap } from './kap';
import { buildNutriTrack } from './nutritrack';
import { buildPrintQ } from './printq';
import type { StationBuilderFn, StationObjectHandle } from './shared';
import { buildUvems } from './uvems';

export type { StationObjectHandle };

const STATION_BUILDERS: Record<string, StationBuilderFn> = {
  kap: buildKap,
  printq: buildPrintQ,
  collegeshub: buildCollegesHub,
  'itrc-workforce': buildItrcWorkforce,
  uvems: buildUvems,
  gifto: buildGifto,
  nutritrack: buildNutriTrack,
  'itrc-website': buildItrcWebsite,
};

export function createStationObject(id: string, compactMode: boolean): StationObjectHandle {
  const builder = STATION_BUILDERS[id] ?? buildKap;
  return builder(compactMode);
}
