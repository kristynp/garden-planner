import { addDays, addWeeks, assertIsoDate, compareDates, type IsoDate } from './dates'
import { DEFAULT_HARDEN_OFF_DAYS, type Plant, type WeekRange } from './plants'

export type Settings = {
  lastFrost: IsoDate
  firstFrost?: IsoDate
}

export type EventKind = 'startIndoors' | 'hardenOff' | 'transplant' | 'directSow' | 'fallPlant'

/** Inclusive date range; start <= end. */
export type ScheduleEvent = {
  plantId: string
  kind: EventKind
  start: IsoDate
  end: IsoDate
}

export type ScheduleResult = { events: ScheduleEvent[]; warnings: string[] }

// Tie-break order for events that start on the same day.
const KIND_ORDER: Record<EventKind, number> = {
  startIndoors: 0,
  hardenOff: 1,
  transplant: 2,
  directSow: 3,
  fallPlant: 4,
}

function validateSettings(settings: Settings): void {
  assertIsoDate(settings.lastFrost)
  if (settings.firstFrost !== undefined) assertIsoDate(settings.firstFrost)
}

function validateRange(plant: Plant, label: string, range: WeekRange): void {
  if (!Number.isInteger(range.from) || !Number.isInteger(range.to)) {
    throw new Error(`${plant.id}: ${label} weeks must be integers`)
  }
  if (range.from > range.to) {
    throw new Error(`${plant.id}: ${label} range has from (${range.from}) > to (${range.to})`)
  }
}

function rangeEvent(
  plant: Plant,
  kind: EventKind,
  range: WeekRange,
  frost: IsoDate,
): ScheduleEvent {
  validateRange(plant, kind, range)
  return {
    plantId: plant.id,
    kind,
    start: addWeeks(frost, range.from),
    end: addWeeks(frost, range.to),
  }
}

function compareEvents(a: ScheduleEvent, b: ScheduleEvent): number {
  return compareDates(a.start, b.start) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]
}

type Frosts = { spring: IsoDate; fall: IsoDate | undefined }

/** Validates settings once and returns the frost dates, used exactly as entered, plus settings warnings. */
function prepare(settings: Settings): { frosts: Frosts; warnings: string[] } {
  validateSettings(settings)
  const frosts = { spring: settings.lastFrost, fall: settings.firstFrost }
  const warnings: string[] = []
  if (settings.firstFrost !== undefined && compareDates(settings.firstFrost, settings.lastFrost) <= 0) {
    warnings.push(
      `First fall frost (${settings.firstFrost}) is on or before last spring frost (${settings.lastFrost}); check the frost dates.`,
    )
  }
  return { frosts, warnings }
}

function scheduleWithoutSort(plant: Plant, { spring, fall }: Frosts): ScheduleResult {
  const events: ScheduleEvent[] = []
  const warnings: string[] = []
  if (plant.startIndoors) {
    events.push(rangeEvent(plant, 'startIndoors', plant.startIndoors, spring))
  }
  if (plant.transplant) {
    const transplant = rangeEvent(plant, 'transplant', plant.transplant, spring)
    if (plant.startIndoors) {
      const days = plant.hardenOffDays ?? DEFAULT_HARDEN_OFF_DAYS
      if (!Number.isInteger(days) || days < 1) {
        throw new Error(`${plant.id}: hardenOffDays must be a positive integer, got ${days}`)
      }
      events.push({
        plantId: plant.id,
        kind: 'hardenOff',
        start: addDays(transplant.start, -days),
        end: addDays(transplant.start, -1),
      })
    }
    events.push(transplant)
  }
  if (plant.directSow) {
    events.push(rangeEvent(plant, 'directSow', plant.directSow, spring))
  }
  if (plant.fallPlant) {
    if (fall === undefined) {
      warnings.push(
        `${plant.name}: fall planting skipped because no first fall frost date is set.`,
      )
    } else {
      events.push(rangeEvent(plant, 'fallPlant', plant.fallPlant, fall))
    }
  }
  return { events, warnings }
}

export function computeSchedule(plant: Plant, settings: Settings): ScheduleResult {
  const { frosts, warnings } = prepare(settings)
  const result = scheduleWithoutSort(plant, frosts)
  result.events.sort(compareEvents)
  return { events: result.events, warnings: [...warnings, ...result.warnings] }
}

/** Events for all plants sorted by start date, then event kind, then plant input order. */
export function computeGardenSchedule(
  plants: readonly Plant[],
  settings: Settings,
): ScheduleResult {
  const { frosts, warnings } = prepare(settings)
  const events: ScheduleEvent[] = []
  for (const plant of plants) {
    const result = scheduleWithoutSort(plant, frosts)
    events.push(...result.events)
    warnings.push(...result.warnings)
  }
  // Array.prototype.sort is stable, so equal events keep plant input order.
  events.sort(compareEvents)
  return { events, warnings }
}
