// Turns the user's settings and plant selection into a ready-to-render agenda.

import { parseIsoDate } from './dates'
import { formatMonthYear } from './format'
import { PLANTS } from './plants'
import { gardenPlants } from './plantSelection'
import { computeGardenSchedule, type ScheduleEvent } from './schedule'
import type { StoredSettings } from './storage'

export type MonthGroup = {
  /** "YYYY-MM", unique per group. */
  key: string
  /** "March 2027" */
  label: string
  events: ScheduleEvent[]
}

/**
 * Groups events by the month they start in. Groups and the events inside them keep
 * input order, so pass events already sorted by start date.
 */
export function groupEventsByMonth(events: readonly ScheduleEvent[]): MonthGroup[] {
  const groups = new Map<string, MonthGroup>()
  for (const event of events) {
    const { year, month } = parseIsoDate(event.start)
    const key = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`
    let group = groups.get(key)
    if (!group) {
      group = { key, label: formatMonthYear(event.start), events: [] }
      groups.set(key, group)
    }
    group.events.push(event)
  }
  return [...groups.values()]
}

export type Agenda =
  | { status: 'incomplete'; missingLastFrost: boolean; missingPlants: boolean }
  | { status: 'error'; message: string }
  | { status: 'ready'; groups: MonthGroup[]; warnings: string[]; plantCount: number }

/**
 * Builds the agenda from the frost dates as entered. Plants in `selectedPlantIds` get their
 * own steps (spring, or a fall-only plant's fall planting); plants in `fallCropPlantIds`
 * get their fall crop. The two are independent, so a plant can have either or both.
 */
export function buildAgenda(
  settings: StoredSettings,
  selectedPlantIds: readonly string[],
  fallCropPlantIds: readonly string[] = [],
): Agenda {
  // Catalog order, so plants that share a date always list in the same order.
  const plants = gardenPlants({ selectedPlantIds, fallCropPlantIds })
  const { lastFrost, firstFrost } = settings
  if (lastFrost === undefined || plants.length === 0) {
    return {
      status: 'incomplete',
      missingLastFrost: lastFrost === undefined,
      missingPlants: plants.length === 0,
    }
  }
  try {
    const { events, warnings } = computeGardenSchedule(
      plants,
      { lastFrost, firstFrost },
      new Set(fallCropPlantIds),
      new Set(selectedPlantIds),
    )
    return {
      status: 'ready',
      groups: groupEventsByMonth(events),
      warnings,
      plantCount: plants.length,
    }
  } catch (err) {
    // E.g. a frost date so close to year 0000 or 9999 that a planting date falls outside.
    return { status: 'error', message: err instanceof Error ? err.message : String(err) }
  }
}

/** Display name for a plant id, falling back to the id itself. */
export function plantName(id: string): string {
  return PLANTS.find((p) => p.id === id)?.name ?? id
}

/** A plant's growing tips (its catalog notes), or undefined if it has none or is unknown. */
export function plantTips(id: string): string | undefined {
  const notes = PLANTS.find((p) => p.id === id)?.notes?.trim()
  return notes ? notes : undefined
}

function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`
}

/**
 * One short sentence describing the agenda, for the polite live region and the empty state:
 * what's missing, or e.g. "12 planting dates for 3 plants."
 */
export function summarizeAgenda(agenda: Agenda): string {
  switch (agenda.status) {
    case 'error':
      return `Couldn't build a schedule from these dates: ${agenda.message}`
    case 'incomplete':
      if (agenda.missingLastFrost && agenda.missingPlants) {
        return 'Enter your last spring frost date and pick at least one plant to see your planting schedule.'
      }
      if (agenda.missingLastFrost) return 'Enter your last spring frost date to see your planting schedule.'
      return 'Pick at least one plant to see your planting schedule.'
    case 'ready': {
      const eventCount = agenda.groups.reduce((sum, g) => sum + g.events.length, 0)
      const plants = plural(agenda.plantCount, 'plant', 'plants')
      if (eventCount === 0) return `No planting dates for ${plants}.`
      return `${plural(eventCount, 'planting date', 'planting dates')} for ${plants}.`
    }
  }
}
