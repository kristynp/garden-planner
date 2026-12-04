// Turns the user's settings and plant selection into a ready-to-render agenda.

import { parseIsoDate } from './dates'
import { formatMonthYear } from './format'
import { PLANTS } from './plants'
import { computeGardenSchedule, MAX_SAFETY_BUFFER_DAYS, type ScheduleEvent } from './schedule'
import type { StoredSettings } from './storage'

export type BufferParseResult = { ok: true; value: number } | { ok: false; error: string }

/** Parses the safety buffer text field: a whole number of days from 0 to MAX_SAFETY_BUFFER_DAYS. */
export function parseBufferDays(text: string): BufferParseResult {
  const trimmed = text.trim()
  const error = `Enter a whole number of days from 0 to ${MAX_SAFETY_BUFFER_DAYS}.`
  if (!/^\d+$/.test(trimmed)) return { ok: false, error }
  const value = Number(trimmed)
  if (value > MAX_SAFETY_BUFFER_DAYS) return { ok: false, error }
  return { ok: true, value }
}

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
  | { status: 'invalidBuffer' }
  | { status: 'error'; message: string }
  | { status: 'ready'; groups: MonthGroup[]; warnings: string[]; plantCount: number }

/**
 * Builds the agenda for the selected plants. `bufferValid` is false while the buffer
 * input holds text that doesn't parse; the agenda then waits instead of using a stale value.
 */
export function buildAgenda(
  settings: StoredSettings,
  selectedPlantIds: readonly string[],
  bufferValid: boolean,
): Agenda {
  if (!bufferValid) return { status: 'invalidBuffer' }
  const selected = new Set(selectedPlantIds)
  // Catalog order, so plants that share a date always list in the same order.
  const plants = PLANTS.filter((p) => selected.has(p.id))
  const { lastFrost, firstFrost, safetyBufferDays } = settings
  if (lastFrost === undefined || plants.length === 0) {
    return {
      status: 'incomplete',
      missingLastFrost: lastFrost === undefined,
      missingPlants: plants.length === 0,
    }
  }
  try {
    const { events, warnings } = computeGardenSchedule(plants, {
      lastFrost,
      firstFrost,
      safetyBufferDays,
    })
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

function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`
}

/**
 * One short sentence describing the agenda, for the polite live region and the empty state:
 * what's missing, or e.g. "12 planting dates for 3 plants."
 */
export function summarizeAgenda(agenda: Agenda): string {
  switch (agenda.status) {
    case 'invalidBuffer':
      return 'Fix the safety buffer to see your planting schedule.'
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
