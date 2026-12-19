// The full plant catalog: the built-in plants (see lib/plants) plus the user's own plants
// (see lib/customPlants), sorted by name, with a lookup by id. Garden code (selection,
// schedule, notes, backups, calendar file) uses this instead of PLANTS directly, so the
// user's own plants work everywhere a built-in plant does.

import { PLANTS, type Plant } from './plants'

export type PlantCatalog = {
  /** Every plant, alphabetical by name (equal names: built-ins first, then custom plants in saved order). */
  plants: readonly Plant[]
  byId: ReadonlyMap<string, Plant>
  /** Ids of the user's own plants. */
  customIds: ReadonlySet<string>
}

/** Name order used by the plant list: case and accents ignored, as in the built-in list. */
export function compareByName(a: Plant, b: Plant): number {
  return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })
}

/**
 * The catalog with the user's own plants added. A custom plant whose id is already taken
 * (which sanitizing never lets through) is ignored, so built-in plants always win.
 */
export function buildCatalog(customPlants: readonly Plant[]): PlantCatalog {
  const byId = new Map<string, Plant>(PLANTS.map((p) => [p.id, p]))
  const customIds = new Set<string>()
  for (const plant of customPlants) {
    if (byId.has(plant.id)) continue
    byId.set(plant.id, plant)
    customIds.add(plant.id)
  }
  // Stable sort, so equal names keep built-ins first, then custom plants in their order.
  const plants = [...byId.values()].sort(compareByName)
  return { plants, byId, customIds }
}

/** The built-in plants only: the default wherever no custom plants are passed. */
export const BUILT_IN_CATALOG: PlantCatalog = buildCatalog([])

/** A plant by id, or undefined if it isn't in the catalog. */
export function findPlant(catalog: PlantCatalog, id: string): Plant | undefined {
  return catalog.byId.get(id)
}

/** Whether `id` is one of the user's own plants. */
export function isCustomPlant(catalog: PlantCatalog, id: string): boolean {
  return catalog.customIds.has(id)
}
