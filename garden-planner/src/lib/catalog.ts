// The full catalog: the built-in plants (see lib/plants) plus the user's own plants (see
// lib/customPlants), and the built-in perennials (see lib/perennials) plus the user's own
// perennials (see lib/customPerennials), each sorted by name, with lookups by id. Garden
// code (selection, schedule, care, notes, backups, calendar file) uses this instead of
// PLANTS or PERENNIALS directly, so the user's own plants and perennials work everywhere a
// built-in one does.

import { PERENNIALS, type Perennial } from './perennials'
import { PLANTS, type Plant } from './plants'

export type PlantCatalog = {
  /** Every plant, alphabetical by name (equal names: built-ins first, then custom plants in saved order). */
  plants: readonly Plant[]
  byId: ReadonlyMap<string, Plant>
  /** Ids of the user's own plants. */
  customIds: ReadonlySet<string>
  /** Every perennial, alphabetical by name (equal names: built-ins first, then the user's own). */
  perennials: readonly Perennial[]
  perennialsById: ReadonlyMap<string, Perennial>
  /** Ids of the user's own perennials. */
  customPerennialIds: ReadonlySet<string>
}

/** Name order used by the plant and perennial lists: case and accents ignored, as in the built-in lists. */
export function compareByName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })
}

/**
 * The built-in items plus the user's own, sorted by name. A custom item whose id is already
 * taken (which sanitizing never lets through) is ignored, so built-ins always win.
 */
function withCustom<T extends { id: string; name: string }>(
  builtIn: readonly T[],
  custom: readonly T[],
): { items: T[]; byId: Map<string, T>; customIds: Set<string> } {
  const byId = new Map<string, T>(builtIn.map((item) => [item.id, item]))
  const customIds = new Set<string>()
  for (const item of custom) {
    if (byId.has(item.id)) continue
    byId.set(item.id, item)
    customIds.add(item.id)
  }
  // Stable sort, so equal names keep built-ins first, then custom items in their order.
  return { items: [...byId.values()].sort(compareByName), byId, customIds }
}

/** The catalog with the user's own plants and perennials added. */
export function buildCatalog(
  customPlants: readonly Plant[],
  customPerennials: readonly Perennial[] = [],
): PlantCatalog {
  const plants = withCustom(PLANTS, customPlants)
  const perennials = withCustom(PERENNIALS, customPerennials)
  return {
    plants: plants.items,
    byId: plants.byId,
    customIds: plants.customIds,
    perennials: perennials.items,
    perennialsById: perennials.byId,
    customPerennialIds: perennials.customIds,
  }
}

/** The built-in plants and perennials only: the default wherever no custom ones are passed. */
export const BUILT_IN_CATALOG: PlantCatalog = buildCatalog([])

/** A plant by id, or undefined if it isn't in the catalog. */
export function findPlant(catalog: PlantCatalog, id: string): Plant | undefined {
  return catalog.byId.get(id)
}

/** Whether `id` is one of the user's own plants. */
export function isCustomPlant(catalog: PlantCatalog, id: string): boolean {
  return catalog.customIds.has(id)
}

/** A perennial by id, built-in or the user's own, or undefined if there is none. */
export function findPerennial(catalog: PlantCatalog, id: string): Perennial | undefined {
  return catalog.perennialsById.get(id)
}

/** Whether `id` is one of the user's own perennials. */
export function isCustomPerennial(catalog: PlantCatalog, id: string): boolean {
  return catalog.customPerennialIds.has(id)
}

/** The chosen perennials, in catalog (alphabetical) order; unknown ids are ignored. */
export function chosenPerennials(
  catalog: PlantCatalog,
  perennialIds: readonly string[],
): Perennial[] {
  const ids = new Set(perennialIds)
  return catalog.perennials.filter((p) => ids.has(p.id))
}
