// Which plantings the user picked, per plant and season, and the plants that are in their
// garden as a result. The Setup page shows a Spring and a Fall checkbox per plant; each
// maps onto one of the two stored lists:
//
// - selectedPlantIds: a plant's main planting, i.e. its own steps (spring steps counted from
//   the last spring frost, or for fall-only plants such as garlic, the fall planting).
// - fallCropPlantIds: the optional second, fall crop of a spring plant (Plant.fallCrop).
//
// The two are independent: a plant with a fall crop can be grown in spring, in fall or both.

import { BUILT_IN_CATALOG, type PlantCatalog } from './catalog'
import { hasFallCrop, type Plant } from './plants'

/** Which stored list a season's checkbox for a plant reads and writes. */
export type SelectionList = 'main' | 'fallCrop'

/** Whether a plant has steps counted from the last spring frost. */
export function hasSpringPlanting(plant: Plant): boolean {
  return Boolean(plant.startIndoors || plant.transplant || plant.directSow)
}

/** The list a plant's Spring checkbox uses, or undefined if it has no spring planting. */
export function springOption(plant: Plant): SelectionList | undefined {
  return hasSpringPlanting(plant) ? 'main' : undefined
}

/**
 * The list a plant's Fall checkbox uses: its fall crop if it has one; for a fall-only plant
 * (such as garlic) its main planting; otherwise undefined (no fall planting). The catalog
 * never gives a plant both spring steps and a fallPlant range (a test checks this), so the
 * Spring and Fall checkboxes never share a list.
 */
export function fallOption(plant: Plant): SelectionList | undefined {
  if (hasFallCrop(plant)) return 'fallCrop'
  if (plant.fallPlant && !hasSpringPlanting(plant)) return 'main'
  return undefined
}

export type PlantSelection = {
  selectedPlantIds: readonly string[]
  fallCropPlantIds: readonly string[]
}

/** Whether `list` includes the plant. */
export function isChosen(selection: PlantSelection, list: SelectionList, plantId: string): boolean {
  const ids = list === 'main' ? selection.selectedPlantIds : selection.fallCropPlantIds
  return ids.includes(plantId)
}

/**
 * The plants in the user's garden, in catalog order: every plant in `catalog` (built-in
 * and the user's own, see lib/catalog) with its main planting chosen or a fall crop opted
 * into. Unknown ids, and fall crop opt-ins for plants without one, are ignored.
 */
export function gardenPlants(
  selection: PlantSelection,
  catalog: PlantCatalog = BUILT_IN_CATALOG,
): Plant[] {
  const main = new Set(selection.selectedPlantIds)
  const fallCrop = new Set(selection.fallCropPlantIds)
  return catalog.plants.filter((p) => main.has(p.id) || (fallCrop.has(p.id) && hasFallCrop(p)))
}

/** Ids of gardenPlants, in catalog order. */
export function gardenPlantIds(
  selection: PlantSelection,
  catalog: PlantCatalog = BUILT_IN_CATALOG,
): string[] {
  return gardenPlants(selection, catalog).map((p) => p.id)
}

/**
 * Ticks every main planting in `catalog`: each Spring checkbox and each fall-only plant's
 * Fall checkbox. Fall crops are left as they are, since they are an extra the user opts into.
 */
export function selectAllMain<T extends PlantSelection>(
  selection: T,
  catalog: PlantCatalog = BUILT_IN_CATALOG,
): T {
  return { ...selection, selectedPlantIds: catalog.plants.map((p) => p.id) }
}

/** Unticks everything, fall crops included. */
export function clearSelection<T extends PlantSelection>(selection: T): T {
  return { ...selection, selectedPlantIds: [], fallCropPlantIds: [] }
}

/** Adds or removes a plant from one list, without duplicates; the other list is unchanged. */
export function setChosen<T extends PlantSelection>(
  selection: T,
  list: SelectionList,
  plantId: string,
  chosen: boolean,
): T {
  const key = list === 'main' ? 'selectedPlantIds' : 'fallCropPlantIds'
  const others = selection[key].filter((id) => id !== plantId)
  return { ...selection, [key]: chosen ? [...others, plantId] : others }
}
