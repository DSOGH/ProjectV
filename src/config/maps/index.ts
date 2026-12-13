import { FOUNDRY } from './foundry';
import type { MapDef } from './types';

export const MAPS: MapDef[] = [FOUNDRY];

export function mapById(id: string): MapDef {
  return MAPS.find((m) => m.id === id) ?? MAPS[0];
}
