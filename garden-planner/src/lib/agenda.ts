// Turns the user's settings and plant selection into a ready-to-render agenda.

import { parseIsoDate } from './dates'
import { defaultFertilizeSettings, fertilizeEvents, type FertilizeSettings } from './fertilize'
import { EVENT_LABELS, formatMonthYear } from './format'
import { BUILT_IN_CATALOG, findPlant, type PlantCatalog } from './catalog'
import { careEvents } from './perennialCare'
import { chosenPerennials, findPerennial } from './perennials'
import { gardenPlants } from './plantSelection'
import { compareEvents, computeGardenSchedule, type ScheduleEvent } from './schedule'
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
  | {
      status: 'ready'
      groups: MonthGroup[]
      warnings: string[]
      /** Vegetable-catalog plants (built-in or the user's own) in the garden. */
      plantCount: number
      /** Perennials in the garden (see lib/perennials). */
      perennialCount: number
    }

/** What the agenda is built from besides the frost dates; only the main plantings are required. */
export type AgendaChoices = {
  selectedPlantIds: readonly string[]
  fallCropPlantIds?: readonly string[]
  perennialIds?: readonly string[]
  fertilize?: FertilizeSettings
  catalog?: PlantCatalog
}

/**
 * Builds the agenda from the frost dates as entered. Plants in `selectedPlantIds` get their
 * own steps (spring, or a fall-only plant's fall planting); plants in `fallCropPlantIds`
 * get their fall crop. The two are independent, so a plant can have either or both.
 * Perennials in `perennialIds` get their yearly care tasks (see lib/perennialCare). The
 * garden-wide fertilizing reminders (see lib/fertilize) are mixed in by date; they are for
 * the vegetable plants only.
 */
export function buildAgenda(
  settings: StoredSettings,
  {
    selectedPlantIds,
    fallCropPlantIds = [],
    perennialIds = [],
    fertilize = defaultFertilizeSettings(),
    catalog = BUILT_IN_CATALOG,
  }: AgendaChoices,
): Agenda {
  // Catalog order, so plants that share a date always list in the same order.
  const plants = gardenPlants({ selectedPlantIds, fallCropPlantIds }, catalog)
  const perennials = chosenPerennials(perennialIds)
  const { lastFrost, firstFrost } = settings
  const missingPlants = plants.length === 0 && perennials.length === 0
  if (lastFrost === undefined || missingPlants) {
    return { status: 'incomplete', missingLastFrost: lastFrost === undefined, missingPlants }
  }
  try {
    const schedule = computeGardenSchedule(
      plants,
      { lastFrost, firstFrost },
      new Set(fallCropPlantIds),
      new Set(selectedPlantIds),
    )
    const care = careEvents(perennials, { lastFrost, firstFrost })
    const events: ScheduleEvent[] = [
      ...schedule.events,
      ...care.events,
      ...fertilizeEvents({ lastFrost, firstFrost }, fertilize, plants),
    ]
    // Stable, so plant steps keep their order, then care, then fertilizing on a given day.
    events.sort(compareEvents)
    return {
      status: 'ready',
      groups: groupEventsByMonth(events),
      warnings: [...schedule.warnings, ...care.warnings],
      plantCount: plants.length,
      perennialCount: perennials.length,
    }
  } catch (err) {
    // E.g. a frost date so close to year 0000 or 9999 that a planting date falls outside.
    return { status: 'error', message: err instanceof Error ? err.message : String(err) }
  }
}

/** Display name for a plant id, falling back to the id itself. */
export function plantName(id: string, catalog: PlantCatalog = BUILT_IN_CATALOG): string {
  return findPlant(catalog, id)?.name ?? id
}

/** A plant's growing tips (its catalog notes), or undefined if it has none or is unknown. */
export function plantTips(id: string, catalog: PlantCatalog = BUILT_IN_CATALOG): string | undefined {
  const notes = findPlant(catalog, id)?.notes?.trim()
  return notes ? notes : undefined
}

/** Display name for a perennial id, falling back to the id itself. */
export function perennialName(id: string): string {
  return findPerennial(id)?.name ?? id
}

/**
 * A task's tips: a fertilize task's own, its plant's notes, or for a perennial care task its
 * detail followed by the perennial's notes (undefined if none).
 */
export function eventTips(
  event: ScheduleEvent,
  catalog: PlantCatalog = BUILT_IN_CATALOG,
): string | undefined {
  if (event.kind === 'fertilize') return event.tips
  if (event.kind === 'perennialCare') {
    const parts = [event.detail, findPerennial(event.perennialId)?.notes.trim()].filter(Boolean)
    return parts.length > 0 ? parts.join(' ') : undefined
  }
  return plantTips(event.plantId, catalog)
}

/** The plant or perennial a task is for ("Tomato", "Lilac"), or undefined for a garden-wide one. */
export function eventSubject(
  event: ScheduleEvent,
  catalog: PlantCatalog = BUILT_IN_CATALOG,
): string | undefined {
  if (event.kind === 'fertilize') return undefined
  if (event.kind === 'perennialCare') return perennialName(event.perennialId)
  return plantName(event.plantId, catalog)
}

/** What to do: "Start seeds indoors", "Prune" or "Fertilize garden". */
export function eventStep(event: ScheduleEvent): string {
  return event.kind === 'perennialCare' ? event.title : EVENT_LABELS[event.kind]
}

/** "Tomato: Start seeds indoors", "Lilac: Prune", or "Fertilize garden" for a task not tied to a plant. */
export function eventLabel(event: ScheduleEvent, catalog: PlantCatalog = BUILT_IN_CATALOG): string {
  const subject = eventSubject(event, catalog)
  return subject === undefined ? eventStep(event) : `${subject}: ${eventStep(event)}`
}

function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`
}

/**
 * A short description of the agenda, for the polite live region and the empty state:
 * what's missing, or e.g. "12 planting dates for 3 plants.", then "4 perennial care tasks
 * for 2 perennials." when perennials are chosen and "Plus 10 fertilizing reminders." when
 * there are any.
 */
export function summarizeAgenda(agenda: Agenda): string {
  switch (agenda.status) {
    case 'error':
      return `Couldn't build a schedule from these dates: ${agenda.message}`
    case 'incomplete':
      if (agenda.missingLastFrost && agenda.missingPlants) {
        return 'Enter your last spring frost date and pick at least one plant or perennial to see your schedule.'
      }
      if (agenda.missingLastFrost) return 'Enter your last spring frost date to see your schedule.'
      return 'Pick at least one plant or perennial to see your schedule.'
    case 'ready': {
      const events = agenda.groups.flatMap((g) => g.events)
      const fertilizeCount = events.filter((e) => e.kind === 'fertilize').length
      const careCount = events.filter((e) => e.kind === 'perennialCare').length
      const plantingCount = events.length - fertilizeCount - careCount
      const sentences: string[] = []
      if (agenda.plantCount > 0) {
        const plants = plural(agenda.plantCount, 'plant', 'plants')
        sentences.push(
          plantingCount === 0
            ? `No planting dates for ${plants}.`
            : `${plural(plantingCount, 'planting date', 'planting dates')} for ${plants}.`,
        )
      }
      if (agenda.perennialCount > 0) {
        const perennials = plural(agenda.perennialCount, 'perennial', 'perennials')
        sentences.push(
          careCount === 0
            ? `No perennial care tasks for ${perennials}.`
            : `${plural(careCount, 'perennial care task', 'perennial care tasks')} for ${perennials}.`,
        )
      }
      if (fertilizeCount > 0) {
        sentences.push(
          `Plus ${plural(fertilizeCount, 'fertilizing reminder', 'fertilizing reminders')}.`,
        )
      }
      return sentences.join(' ')
    }
  }
}
