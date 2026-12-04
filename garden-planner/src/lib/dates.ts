// Helpers for calendar dates stored as `YYYY-MM-DD` strings.
// All arithmetic uses UTC so the local time zone (and DST) can never shift a day.

export type IsoDate = string

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const MS_PER_DAY = 86_400_000

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0')
}

/** Days since 1970-01-01 (UTC) for a valid IsoDate. Throws on invalid input. */
function toDayNumber(date: IsoDate): number {
  const match = typeof date === 'string' ? ISO_DATE_PATTERN.exec(date) : null
  if (!match) {
    throw new Error(`Invalid date "${String(date)}": expected format YYYY-MM-DD`)
  }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])

  // setUTCFullYear avoids Date.UTC's mapping of years 0-99 to 1900-1999.
  const d = new Date(0)
  d.setUTCFullYear(year, month - 1, day)
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    throw new Error(`Invalid date "${date}": no such calendar day`)
  }
  return Math.round(d.getTime() / MS_PER_DAY)
}

function fromDayNumber(dayNumber: number): IsoDate {
  const d = new Date(dayNumber * MS_PER_DAY)
  const year = d.getUTCFullYear()
  if (year < 0 || year > 9999) {
    throw new Error(`Date out of supported range (years 0000-9999)`)
  }
  return `${pad(year, 4)}-${pad(d.getUTCMonth() + 1, 2)}-${pad(d.getUTCDate(), 2)}`
}

function assertInteger(value: number, label: string): void {
  if (!Number.isInteger(value)) {
    throw new Error(`${label} must be an integer, got ${value}`)
  }
}

export function isValidIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string') return false
  try {
    toDayNumber(value)
    return true
  } catch {
    return false
  }
}

/** Throws a descriptive error if `value` is not a real `YYYY-MM-DD` date. */
export function assertIsoDate(value: unknown): asserts value is IsoDate {
  toDayNumber(value as IsoDate)
}

/** Parses and validates an IsoDate into its numeric parts. */
export function parseIsoDate(date: IsoDate): { year: number; month: number; day: number } {
  toDayNumber(date)
  const [year, month, day] = date.split('-').map(Number)
  return { year, month, day }
}

export function addDays(date: IsoDate, days: number): IsoDate {
  assertInteger(days, 'days')
  return fromDayNumber(toDayNumber(date) + days)
}

export function addWeeks(date: IsoDate, weeks: number): IsoDate {
  assertInteger(weeks, 'weeks')
  return addDays(date, weeks * 7)
}

/** Returns a negative number if a < b, 0 if equal, positive if a > b. */
export function compareDates(a: IsoDate, b: IsoDate): number {
  return Math.sign(toDayNumber(a) - toDayNumber(b))
}
