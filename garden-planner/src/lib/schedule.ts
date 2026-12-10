import { addDays, addWeeks, assertIsoDate, compareDates, type IsoDate } from './dates'
import {
  DEFAULT_HARDEN_OFF_DAYS,
  FALL_HARDEN_OFF_DAYS,
  hasFallCrop,
  type Plant,
  type WeekRange,
} from './plants'

export type Settings = {
  lastFrost: IsoDate
  firstFrost?: IsoDate
}

export type EventKind =
  | 'startIndoors'
  | 'hardenOff'
  | 'transplant'
  | 'directSow'
  | 'fallPlant'
  // A plant's optional second, fall crop (see Plant.fallCrop). Separate kinds, so task
  // keys and calendar UIDs never collide with the same plant's spring steps.
  | 'fallStartIndoors'
  | 'fallHardenOff'
  | 'fallTransplant'
  | 'fallDirectSow'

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
  fallStartIndoors: 5,
  fallHardenOff: 6,
  fallTransplant: 7,
  fallDirectSow: 8,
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

/** Hardening off for `days` days, ending the day before the transplant window opens. */
function hardenOffEvent(
  plant: Plant,
  kind: EventKind,
  transplantStart: IsoDate,
  days: number,
): ScheduleEvent {
  if (!Number.isInteger(days) || days < 1) {
    throw new Error(`${plant.id}: hardenOffDays must be a positive integer, got ${days}`)
  }
  return {
    plantId: plant.id,
    kind,
    start: addDays(transplantStart, -days),
    end: addDays(transplantStart, -1),
  }
}

/** The fall crop's steps, counted from the first fall frost; none if the plant has no fall crop. */
function fallCropEvents(plant: Plant, fall: IsoDate): ScheduleEvent[] {
  const crop = plant.fallCrop
  if (!crop) return []
  const events: ScheduleEvent[] = []
  if (crop.startIndoors) {
    events.push(rangeEvent(plant, 'fallStartIndoors', crop.startIndoors, fall))
  }
  if (crop.transplant) {
    const transplant = rangeEvent(plant, 'fallTransplant', crop.transplant, fall)
    if (crop.startIndoors) {
      events.push(hardenOffEvent(plant, 'fallHardenOff', transplant.start, FALL_HARDEN_OFF_DAYS))
    }
    events.push(transplant)
  }
  if (crop.directSow) {
    events.push(rangeEvent(plant, 'fallDirectSow', crop.directSow, fall))
  }
  return events
}

/** Which of a plant's plantings to schedule: its own steps (`main`) and/or its fall crop. */
type Plantings = { main: boolean; fallCrop: boolean }

function scheduleWithoutSort(
  plant: Plant,
  frosts: Frosts,
  { main, fallCrop }: Plantings,
): ScheduleResult {
  const events: ScheduleEvent[] = []
  const warnings: string[] = []
  if (main) {
    const result = mainEvents(plant, frosts)
    events.push(...result.events)
    warnings.push(...result.warnings)
  }
  if (fallCrop && hasFallCrop(plant)) {
    if (frosts.fall === undefined) {
      warnings.push(`${plant.name}: fall crop skipped because no first fall frost date is set.`)
    } else {
      events.push(...fallCropEvents(plant, frosts.fall))
    }
  }
  return { events, warnings }
}

/** A plant's own steps: spring ones from the last frost, a fall planting from the first. */
function mainEvents(plant: Plant, { spring, fall }: Frosts): ScheduleResult {
  const events: ScheduleEvent[] = []
  const warnings: string[] = []
  if (plant.startIndoors) {
    events.push(rangeEvent(plant, 'startIndoors', plant.startIndoors, spring))
  }
  if (plant.transplant) {
    const transplant = rangeEvent(plant, 'transplant', plant.transplant, spring)
    if (plant.startIndoors) {
      const days = plant.hardenOffDays ?? DEFAULT_HARDEN_OFF_DAYS
      events.push(hardenOffEvent(plant, 'hardenOff', transplant.start, days))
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

/** `withFallCrop`: also schedule the plant's fall crop, if it has one. */
export function computeSchedule(
  plant: Plant,
  settings: Settings,
  withFallCrop = false,
): ScheduleResult {
  const { frosts, warnings } = prepare(settings)
  const result = scheduleWithoutSort(plant, frosts, { main: true, fallCrop: withFallCrop })
  result.events.sort(compareEvents)
  return { events: result.events, warnings: [...warnings, ...result.warnings] }
}

/**
 * Events for all plants sorted by start date, then event kind, then plant input order.
 * Plants in `fallCropPlantIds` get their fall crop, if they have one. Plants in
 * `mainPlantIds` get their own steps (spring steps, or a fall-only plant's fall planting);
 * when it is omitted, every plant does. So a plant only in `fallCropPlantIds` gets just
 * its fall crop.
 */
export function computeGardenSchedule(
  plants: readonly Plant[],
  settings: Settings,
  fallCropPlantIds: ReadonlySet<string> = new Set(),
  mainPlantIds?: ReadonlySet<string>,
): ScheduleResult {
  const { frosts, warnings } = prepare(settings)
  const events: ScheduleEvent[] = []
  for (const plant of plants) {
    const result = scheduleWithoutSort(plant, frosts, {
      main: mainPlantIds === undefined || mainPlantIds.has(plant.id),
      fallCrop: fallCropPlantIds.has(plant.id),
    })
    events.push(...result.events)
    warnings.push(...result.warnings)
  }
  // Array.prototype.sort is stable, so equal events keep plant input order.
  events.sort(compareEvents)
  return { events, warnings }
}
