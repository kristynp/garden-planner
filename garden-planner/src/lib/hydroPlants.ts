// Starting nutrient strength (EC) and pH for plants grown hydroponically, grouped into low and
// high nutrient plants, shown on the Hydroponics page. General guidelines written for this app, not copied from
// any one source.

/** Which kind of unit a plant usually grows in: a low or a high nutrient unit. */
export type HydroUnit = 'low' | 'high'

/** An inclusive range of values, e.g. EC 0.8 to 1.2. */
export type ValueRange = { from: number; to: number }

export type HydroPlant = {
  id: string
  name: string
  unit: HydroUnit
  /** Electrical conductivity of the nutrient solution, in mS/cm. */
  ec: ValueRange
  ph: ValueRange
}

/** Table order on the Hydroponics page: low first. */
export const HYDRO_UNITS: readonly HydroUnit[] = ['low', 'high']

/** The nutrient guide's table caption for each group of plants. */
export const HYDRO_GROUP_CAPTIONS: Record<HydroUnit, string> = {
  low: 'Low nutrient plants',
  high: 'High nutrient plants',
}

/** A group's short label, for a plant's guide line ("Low nutrient · EC …"). */
export const HYDRO_GROUP_LABELS: Record<HydroUnit, string> = {
  low: 'Low nutrient',
  high: 'High nutrient',
}

/** The two common PPM scales: PPM = EC (mS/cm) × 500 or × 700. */
export type PpmScale = 500 | 700

// Keep entries grouped by unit (low, then high) and in alphabetical order by name within
// each unit (a test checks this).
export const HYDRO_PLANTS: readonly HydroPlant[] = [
  // Low nutrient plants
  { id: 'arugula', name: 'Arugula', unit: 'low', ec: { from: 0.8, to: 1.2 }, ph: { from: 6.0, to: 6.5 } },
  { id: 'basil', name: 'Basil', unit: 'low', ec: { from: 1.0, to: 1.6 }, ph: { from: 5.5, to: 6.5 } },
  { id: 'bok-choy', name: 'Bok choy', unit: 'low', ec: { from: 1.2, to: 1.8 }, ph: { from: 6.0, to: 7.0 } },
  { id: 'chives', name: 'Chives', unit: 'low', ec: { from: 1.2, to: 1.8 }, ph: { from: 6.0, to: 6.5 } },
  { id: 'cilantro', name: 'Cilantro', unit: 'low', ec: { from: 1.0, to: 1.6 }, ph: { from: 6.0, to: 6.5 } },
  { id: 'dill', name: 'Dill', unit: 'low', ec: { from: 1.0, to: 1.6 }, ph: { from: 5.5, to: 6.5 } },
  { id: 'kale', name: 'Kale', unit: 'low', ec: { from: 1.2, to: 1.8 }, ph: { from: 5.5, to: 6.5 } },
  { id: 'lettuce', name: 'Lettuce', unit: 'low', ec: { from: 0.8, to: 1.2 }, ph: { from: 5.5, to: 6.5 } },
  { id: 'mint', name: 'Mint', unit: 'low', ec: { from: 1.2, to: 1.8 }, ph: { from: 5.5, to: 6.5 } },
  { id: 'oregano', name: 'Oregano', unit: 'low', ec: { from: 1.0, to: 1.6 }, ph: { from: 6.0, to: 7.0 } },
  { id: 'parsley', name: 'Parsley', unit: 'low', ec: { from: 1.0, to: 1.6 }, ph: { from: 5.5, to: 6.5 } },
  { id: 'pea', name: 'Peas', unit: 'low', ec: { from: 0.8, to: 1.8 }, ph: { from: 6.0, to: 7.0 } },
  { id: 'spinach', name: 'Spinach', unit: 'low', ec: { from: 1.2, to: 1.8 }, ph: { from: 6.0, to: 7.0 } },
  { id: 'thyme', name: 'Thyme', unit: 'low', ec: { from: 1.0, to: 1.6 }, ph: { from: 5.5, to: 7.0 } },
  // High nutrient plants
  { id: 'cucumber', name: 'Cucumber', unit: 'high', ec: { from: 1.7, to: 2.5 }, ph: { from: 5.5, to: 6.0 } },
  { id: 'eggplant', name: 'Eggplant', unit: 'high', ec: { from: 2.0, to: 3.0 }, ph: { from: 5.5, to: 6.5 } },
  { id: 'kohlrabi', name: 'Kohlrabi', unit: 'high', ec: { from: 1.8, to: 2.5 }, ph: { from: 6.0, to: 7.0 } },
  { id: 'pepper', name: 'Pepper', unit: 'high', ec: { from: 1.8, to: 2.8 }, ph: { from: 5.5, to: 6.5 } },
  { id: 'strawberry', name: 'Strawberry', unit: 'high', ec: { from: 1.5, to: 2.2 }, ph: { from: 5.5, to: 6.2 } },
  { id: 'swiss-chard', name: 'Swiss chard', unit: 'high', ec: { from: 1.8, to: 2.3 }, ph: { from: 6.0, to: 6.5 } },
  { id: 'tomato', name: 'Tomato', unit: 'high', ec: { from: 2.0, to: 3.5 }, ph: { from: 5.5, to: 6.5 } },
]

/**
 * PPM for an EC reading (mS/cm) on a 500 or 700 scale, rounded to the nearest 10 (halves
 * round up). EC × scale is first rounded to 2 decimals, so floating-point noise (e.g.
 * 1.2 × 700 = 839.9999…) can't tip a value across a rounding boundary.
 */
export function ecToPpm(ec: number, scale: PpmScale): number {
  const ppm = Math.round(ec * scale * 100) / 100
  return Math.round(ppm / 10) * 10
}

/** An EC range as a PPM range on a scale. */
export function ppmRange(ec: ValueRange, scale: PpmScale): ValueRange {
  return { from: ecToPpm(ec.from, scale), to: ecToPpm(ec.to, scale) }
}

/**
 * A range for display, with an en dash and no spaces: "0.8–1.2" (decimals 1) or "400–600"
 * (decimals 0). A range whose ends are equal is shown as one value.
 */
export function formatRange(range: ValueRange, decimals: number): string {
  const from = range.from.toFixed(decimals)
  const to = range.to.toFixed(decimals)
  return from === to ? from : `${from}–${to}`
}

export type HydroPlantGroup = { unit: HydroUnit; plants: HydroPlant[] }

/**
 * Plants grouped by unit, in HYDRO_UNITS order (low first), each group sorted by name.
 * Units with no plants are left out.
 */
export function groupHydroPlantsByUnit(plants: readonly HydroPlant[]): HydroPlantGroup[] {
  return HYDRO_UNITS.map((unit) => ({
    unit,
    plants: plants
      .filter((p) => p.unit === unit)
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })),
  })).filter((group) => group.plants.length > 0)
}
