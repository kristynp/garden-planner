// The yearly care tasks of the user's perennials (see lib/perennials), as schedule events.
// Each task's week range is counted from the frost date it names, used exactly as entered.
// The tasks repeat every year: each season's frost dates give that season's tasks.

import { addWeeks, assertIsoDate, type IsoDate } from './dates'
import { careEventTitle, careTitleDetail, type CareTask, type Perennial } from './perennials'
import { compareEvents, type CareEvent, type Settings } from './schedule'

export type CareResult = { events: CareEvent[]; warnings: string[] }

function validateTask(perennial: Perennial, task: CareTask): void {
  const { from, to } = task.weeks
  if (!Number.isInteger(from) || !Number.isInteger(to)) {
    throw new Error(`${perennial.id}: ${task.action} weeks must be integers`)
  }
  if (from > to) {
    throw new Error(`${perennial.id}: ${task.action} range has from (${from}) > to (${to})`)
  }
}

function careEvent(perennial: Perennial, task: CareTask, frost: IsoDate): CareEvent {
  validateTask(perennial, task)
  const detail = careTitleDetail(task)
  return {
    kind: 'perennialCare',
    perennialId: perennial.id,
    action: task.action,
    title: careEventTitle(task),
    ...(detail === undefined ? {} : { detail }),
    start: addWeeks(frost, task.weeks.from),
    end: addWeeks(frost, task.weeks.to),
  }
}

/** "A", "A and B", "A, B and C". */
function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/**
 * The care events for `perennials`, sorted by start date (ties keep perennial and task
 * order). Tasks counted from the first fall frost are skipped when none is set, like fall
 * plantings, with one warning naming the perennials affected.
 */
export function careEvents(perennials: readonly Perennial[], settings: Settings): CareResult {
  assertIsoDate(settings.lastFrost)
  if (settings.firstFrost !== undefined) assertIsoDate(settings.firstFrost)
  const events: CareEvent[] = []
  const skipped: string[] = []
  for (const perennial of perennials) {
    let skippedHere = false
    for (const task of perennial.care) {
      const frost = task.relativeTo === 'lastFrost' ? settings.lastFrost : settings.firstFrost
      if (frost === undefined) {
        skippedHere = true
        continue
      }
      events.push(careEvent(perennial, task, frost))
    }
    if (skippedHere) skipped.push(perennial.name)
  }
  events.sort(compareEvents)
  const warnings =
    skipped.length === 0
      ? []
      : [`Fall care for ${joinNames(skipped)} skipped because no first fall frost date is set.`]
  return { events, warnings }
}

