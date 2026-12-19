import { createContext, useContext } from 'react'
import { BUILT_IN_CATALOG, type PlantCatalog } from '../lib/catalog'

/**
 * The plant catalog (built-in plants plus the user's own, see lib/catalog), provided by App
 * so the plan's components name and describe custom plants like built-in ones without
 * passing the catalog through every level. Without a provider (some component tests), it's
 * the built-in plants only.
 */
export const PlantCatalogContext = createContext<PlantCatalog>(BUILT_IN_CATALOG)

export function usePlantCatalog(): PlantCatalog {
  return useContext(PlantCatalogContext)
}
