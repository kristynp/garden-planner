import { describe, expect, it } from 'vitest'
import { addDays } from './dates'
import {
  buildIcs,
  escapeText,
  eventUid,
  foldLine,
  icsDate,
  icsFileName,
  icsTimestamp,
} from './ics'
import { BUILT_IN_CATALOG, type PlantCatalog } from './catalog'
import type { Plant } from './plants'
import type { ScheduleEvent } from './schedule'

const NOW = new Date(Date.UTC(2026, 11, 4, 15, 30, 5))

const TOMATO: Plant = { id: 'tomato', name: 'Tomato', feeding: 'heavy', startIndoors: { from: -8, to: -6 } }
const PLANTS = new Map<string, Plant>([['tomato', TOMATO]])

/** A catalog of just these plants, so the tests control names and notes. */
function catalogOf(plants: ReadonlyMap<string, Plant>): PlantCatalog {
  return { ...BUILT_IN_CATALOG, plants: [...plants.values()], byId: plants, customIds: new Set() }
}

const TOMATO_START: ScheduleEvent = {
  plantId: 'tomato',
  kind: 'startIndoors',
  start: '2027-03-24',
  end: '2027-04-07',
}

/** Unfolds and splits an ics string into content lines (RFC 5545 3.1). */
function unfold(ics: string): string[] {
  return ics.replace(/\r\n /g, '').split('\r\n')
}

function eventBlock(ics: string): string[] {
  const lines = unfold(ics)
  return lines.slice(lines.indexOf('BEGIN:VEVENT'), lines.indexOf('END:VEVENT') + 1)
}

function utf8Length(s: string): number {
  return new TextEncoder().encode(s).length
}

describe('icsDate and icsTimestamp', () => {
  it('formats a date as YYYYMMDD', () => {
    expect(icsDate('2027-03-24')).toBe('20270324')
    expect(icsDate('2028-02-29')).toBe('20280229')
  })

  it('formats an instant in UTC', () => {
    expect(icsTimestamp(NOW)).toBe('20261204T153005Z')
    expect(icsTimestamp(new Date(Date.UTC(2027, 0, 1, 0, 0, 0)))).toBe('20270101T000000Z')
  })

  it('throws on an invalid date', () => {
    expect(() => icsDate('2027-02-29')).toThrow()
    expect(() => icsTimestamp(new Date(Number.NaN))).toThrow()
  })
})

describe('escapeText', () => {
  it('escapes backslash, semicolon, comma and newlines', () => {
    expect(escapeText('a\\b;c,d\ne')).toBe('a\\\\b\\;c\\,d\\ne')
    expect(escapeText('x\r\ny\rz')).toBe('x\\ny\\nz')
  })

  it('escapes backslash first, so its own escapes are not doubled', () => {
    expect(escapeText('\\;')).toBe('\\\\\\;')
  })

  it('leaves colons and plain text alone', () => {
    expect(escapeText('Start seeds indoors: Tomato')).toBe('Start seeds indoors: Tomato')
  })
})

describe('foldLine', () => {
  it('leaves a line of exactly 75 octets alone', () => {
    const line = 'a'.repeat(75)
    expect(foldLine(line)).toBe(line)
  })

  it('folds a 76-octet line with CRLF and a single space', () => {
    expect(foldLine('a'.repeat(76))).toBe(`${'a'.repeat(75)}\r\n a`)
  })

  it('keeps every physical line within 75 octets, counting the leading space', () => {
    const folded = foldLine('b'.repeat(200))
    const lines = folded.split('\r\n')
    // 75 + 74 + 51 content octets; each continuation line adds its leading space.
    expect(lines.map(utf8Length)).toEqual([75, 75, 52])
    expect(lines.slice(1).every((l) => l.startsWith(' ') && !l.startsWith('  '))).toBe(true)
    expect(folded.replace(/\r\n /g, '')).toBe('b'.repeat(200))
  })

  it('counts UTF-8 bytes and never splits a multi-byte character', () => {
    // 74 ASCII octets, then "é" (2 octets) would make 76, so it moves to the next line.
    const line = `${'a'.repeat(74)}é`
    expect(foldLine(line)).toBe(`${'a'.repeat(74)}\r\n é`)
  })

  it('never splits an emoji (4 octets, a surrogate pair in JS)', () => {
    const line = `${'a'.repeat(73)}🌱🌱`
    const lines = foldLine(line).split('\r\n')
    expect(lines).toEqual([`${'a'.repeat(73)}`, ' 🌱🌱'])
    expect(lines.every((l) => utf8Length(l) <= 75)).toBe(true)
  })

  it('folds long non-ASCII text within 75 octets per line and unfolds losslessly', () => {
    const text = 'Jalapeño señor café ☀️ crème brûlée '.repeat(6)
    const folded = foldLine(`DESCRIPTION:${text}`)
    const lines = folded.split('\r\n')
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.every((l) => utf8Length(l) <= 75)).toBe(true)
    expect(folded.replace(/\r\n /g, '')).toBe(`DESCRIPTION:${text}`)
    expect(folded).not.toContain('�')
  })
})

describe('eventUid', () => {
  it('uses the plant, step and the year of the start date', () => {
    expect(eventUid(TOMATO_START)).toBe('tomato-startIndoors-2027@garden-planner')
  })

  it('stays the same when the window moves within the same year', () => {
    const moved = { ...TOMATO_START, start: '2027-03-10', end: '2027-03-24' }
    expect(eventUid(moved)).toBe(eventUid(TOMATO_START))
    expect(eventUid({ ...TOMATO_START, start: '2027-01-01' })).toBe(eventUid(TOMATO_START))
    expect(eventUid({ ...TOMATO_START, start: '2027-12-31', end: '2028-01-05' })).toBe(
      eventUid(TOMATO_START),
    )
  })

  it('differs by step and plant, and when the start moves into another year', () => {
    expect(eventUid({ ...TOMATO_START, kind: 'transplant' })).not.toBe(eventUid(TOMATO_START))
    expect(eventUid({ ...TOMATO_START, plantId: 'pepper' })).not.toBe(eventUid(TOMATO_START))
    expect(eventUid({ ...TOMATO_START, start: '2026-12-31' })).toBe(
      'tomato-startIndoors-2026@garden-planner',
    )
  })
})

describe('buildIcs', () => {
  it('wraps events in a VCALENDAR with CRLF line endings', () => {
    const ics = buildIcs([TOMATO_START], catalogOf(PLANTS), { now: NOW })
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
    // Every LF is part of a CRLF.
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
    const lines = unfold(ics)
    expect(lines).toContain('VERSION:2.0')
    expect(lines).toContain('PRODID:-//Garden Planner//EN')
    expect(lines).toContain('CALSCALE:GREGORIAN')
    expect(lines).toContain('X-WR-CALNAME:Garden planner')
  })

  it('writes a one-day all-day tomato event on the window start, with the window described', () => {
    const ics = buildIcs([TOMATO_START], catalogOf(PLANTS), { now: NOW })
    expect(eventBlock(ics)).toEqual([
      'BEGIN:VEVENT',
      'UID:tomato-startIndoors-2027@garden-planner',
      'DTSTAMP:20261204T153005Z',
      'DTSTART;VALUE=DATE:20270324',
      'DTEND;VALUE=DATE:20270325',
      'SUMMARY:Tomato: Start seeds indoors',
      'DESCRIPTION:Window: Mar 24 – Apr 7\\, 2027',
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:Tomato: Start seeds indoors',
      'TRIGGER:PT9H30M',
      'END:VALARM',
      'END:VEVENT',
    ])
  })

  it('writes one VEVENT per event, in input order', () => {
    const events: ScheduleEvent[] = [
      TOMATO_START,
      { plantId: 'tomato', kind: 'hardenOff', start: '2027-05-16', end: '2027-05-25' },
      { plantId: 'tomato', kind: 'transplant', start: '2027-05-26', end: '2027-06-02' },
    ]
    const lines = unfold(buildIcs(events, catalogOf(PLANTS), { now: NOW }))
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(3)
    expect(lines.filter((l) => l.startsWith('SUMMARY:'))).toEqual([
      'SUMMARY:Tomato: Start seeds indoors',
      'SUMMARY:Tomato: Begin hardening off',
      'SUMMARY:Tomato: Transplant outdoors',
    ])
  })

  it('writes a fall crop as its own events, with fall-crop summaries and distinct UIDs', () => {
    const events: ScheduleEvent[] = [
      TOMATO_START,
      { plantId: 'tomato', kind: 'fallStartIndoors', start: '2027-06-17', end: '2027-07-01' },
      { plantId: 'tomato', kind: 'fallHardenOff', start: '2027-07-08', end: '2027-07-14' },
      { plantId: 'tomato', kind: 'fallTransplant', start: '2027-07-15', end: '2027-07-29' },
      { plantId: 'tomato', kind: 'fallDirectSow', start: '2027-08-12', end: '2027-08-26' },
    ]
    const lines = unfold(buildIcs(events, catalogOf(PLANTS), { now: NOW }))
    expect(lines.filter((l) => l.startsWith('SUMMARY:'))).toEqual([
      'SUMMARY:Tomato: Start seeds indoors',
      'SUMMARY:Tomato: Start seeds indoors for fall crop',
      'SUMMARY:Tomato: Begin hardening off fall crop',
      'SUMMARY:Tomato: Transplant fall crop outdoors',
      'SUMMARY:Tomato: Sow fall crop outdoors',
    ])
    const uids = lines.filter((l) => l.startsWith('UID:'))
    expect(new Set(uids).size).toBe(5)
    expect(uids[1]).toBe('UID:tomato-fallStartIndoors-2027@garden-planner')
  })

  it('writes an empty calendar when there are no events', () => {
    const ics = buildIcs([], catalogOf(PLANTS), { now: NOW })
    expect(ics).not.toContain('BEGIN:VEVENT')
    expect(ics).toContain('END:VCALENDAR')
  })

  describe('single-day event with an exclusive DTEND', () => {
    /** DTSTART and DTEND for an event whose window runs from `start` for two weeks. */
    function dates(start: string): string[] {
      const end = addDays(start, 14)
      const ics = buildIcs([{ plantId: 'tomato', kind: 'transplant', start, end }], catalogOf(PLANTS), {
        now: NOW,
      })
      return unfold(ics).filter((l) => l.startsWith('DTSTART') || l.startsWith('DTEND'))
    }

    it('starts on the window start and ends the next day, ignoring the window end', () => {
      expect(dates('2027-05-26')).toEqual([
        'DTSTART;VALUE=DATE:20270526',
        'DTEND;VALUE=DATE:20270527',
      ])
    })

    it('crosses a month end', () => {
      expect(dates('2027-04-30')).toEqual([
        'DTSTART;VALUE=DATE:20270430',
        'DTEND;VALUE=DATE:20270501',
      ])
    })

    it('crosses a year end', () => {
      expect(dates('2027-12-31')).toEqual([
        'DTSTART;VALUE=DATE:20271231',
        'DTEND;VALUE=DATE:20280101',
      ])
    })

    it('goes from Feb 28 to Mar 1 in a common year', () => {
      expect(dates('2027-02-28')).toEqual([
        'DTSTART;VALUE=DATE:20270228',
        'DTEND;VALUE=DATE:20270301',
      ])
    })

    it('goes from Feb 28 to Feb 29 in a leap year, and from Feb 29 to Mar 1', () => {
      expect(dates('2028-02-28')[1]).toBe('DTEND;VALUE=DATE:20280229')
      expect(dates('2028-02-29')).toEqual([
        'DTSTART;VALUE=DATE:20280229',
        'DTEND;VALUE=DATE:20280301',
      ])
    })
  })

  describe('description', () => {
    function description(event: ScheduleEvent, plants = PLANTS): string | undefined {
      return unfold(buildIcs([event], catalogOf(plants), { now: NOW })).find((l) =>
        l.startsWith('DESCRIPTION:Window'),
      )
    }

    it('names both years for a range across a year end', () => {
      const event: ScheduleEvent = {
        plantId: 'tomato',
        kind: 'startIndoors',
        start: '2027-12-20',
        end: '2028-01-03',
      }
      expect(description(event)).toBe(
        'DESCRIPTION:Window: Dec 20\\, 2027 – Jan 3\\, 2028',
      )
    })

    it('uses a single date when the window is one day', () => {
      const event = { ...TOMATO_START, end: TOMATO_START.start }
      expect(description(event)).toBe('DESCRIPTION:Window: Mar 24\\, 2027')
    })

    it('adds the plant notes on a new line, escaped', () => {
      const plants = new Map([['tomato', { ...TOMATO, notes: 'Warm soil; deep pots, please.' }]])
      expect(description(TOMATO_START, plants)).toBe(
        'DESCRIPTION:Window: Mar 24 – Apr 7\\, 2027\\nWarm soil\\; deep pots\\, please.',
      )
    })

    it('folds a long non-ASCII note without breaking any character', () => {
      const notes = 'Piment d’Espelette: sème à l’intérieur, à 25 °C — germe lentement. 🌶️ Très frileux.'
      const plants = new Map([['tomato', { ...TOMATO, notes }]])
      const ics = buildIcs([TOMATO_START], catalogOf(plants), { now: NOW })
      const physical = ics.split('\r\n')
      expect(physical.every((l) => utf8Length(l) <= 75)).toBe(true)
      expect(physical.some((l) => l.startsWith(' '))).toBe(true)
      expect(ics).not.toContain('�')
      expect(description(TOMATO_START, plants)).toBe(
        `DESCRIPTION:Window: Mar 24 – Apr 7\\, 2027\\n${escapeText(notes)}`,
      )
    })

    it('falls back to the plant id when the plant is unknown', () => {
      const ics = buildIcs([TOMATO_START], catalogOf(new Map()), { now: NOW })
      expect(unfold(ics)).toContain('SUMMARY:tomato: Start seeds indoors')
    })
  })

  it('escapes special characters in plant names', () => {
    const plants = new Map([['tomato', { ...TOMATO, name: 'Tomato, cherry; red' }]])
    expect(unfold(buildIcs([TOMATO_START], catalogOf(plants), { now: NOW }))).toContain(
      'SUMMARY:Tomato\\, cherry\\; red: Start seeds indoors',
    )
  })

  it('uses the given now for DTSTAMP on every event', () => {
    const later = new Date(Date.UTC(2027, 1, 28, 23, 59, 59))
    const events = [TOMATO_START, { ...TOMATO_START, kind: 'transplant' as const }]
    const stamps = unfold(buildIcs(events, catalogOf(PLANTS), { now: later })).filter((l) =>
      l.startsWith('DTSTAMP'),
    )
    expect(stamps).toEqual(['DTSTAMP:20270228T235959Z', 'DTSTAMP:20270228T235959Z'])
  })
})

describe('icsFileName', () => {
  it('uses the year of the earliest event, even if not first in the list', () => {
    expect(
      icsFileName([
        { ...TOMATO_START, start: '2028-01-05', end: '2028-01-06' },
        { ...TOMATO_START, start: '2027-12-30', end: '2028-01-02' },
      ]),
    ).toBe('garden-planner-2027.ics')
  })

  it('throws when there are no events', () => {
    expect(() => icsFileName([])).toThrow()
  })
})

describe('fertilize tasks in the calendar file', () => {
  const FEED: ScheduleEvent = {
    kind: 'fertilize',
    start: '2027-05-19',
    end: '2027-05-19',
    tips: 'Mix liquid feed at half strength unless the label says otherwise. Go light or skip: Pea.',
  }

  it('writes an all-day "Fertilize garden" event with a date-based UID and the tips', () => {
    // No plant map entry is needed: the task isn't tied to a plant.
    const ics = buildIcs([FEED], catalogOf(new Map()), { now: NOW })
    expect(eventBlock(ics)).toEqual([
      'BEGIN:VEVENT',
      'UID:garden-fertilize-2027-05-19@garden-planner',
      'DTSTAMP:20261204T153005Z',
      'DTSTART;VALUE=DATE:20270519',
      'DTEND;VALUE=DATE:20270520',
      'SUMMARY:Fertilize garden',
      'DESCRIPTION:Date: May 19\\, 2027\\nMix liquid feed at half strength unless the label says otherwise. Go light or skip: Pea.',
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:Fertilize garden',
      'TRIGGER:PT9H30M',
      'END:VALARM',
      'END:VEVENT',
    ])
  })

  it('gives each reminder its own UID, alongside plant events', () => {
    const next = { ...FEED, start: '2027-06-02', end: '2027-06-02' }
    const lines = unfold(buildIcs([TOMATO_START, FEED, next], catalogOf(PLANTS), { now: NOW }))
    expect(lines.filter((l) => l.startsWith('UID:'))).toEqual([
      'UID:tomato-startIndoors-2027@garden-planner',
      'UID:garden-fertilize-2027-05-19@garden-planner',
      'UID:garden-fertilize-2027-06-02@garden-planner',
    ])
    expect(lines.filter((l) => l.startsWith('SUMMARY:'))).toEqual([
      'SUMMARY:Tomato: Start seeds indoors',
      'SUMMARY:Fertilize garden',
      'SUMMARY:Fertilize garden',
    ])
  })
})

describe('perennial care tasks in the calendar file', () => {
  const PRUNE: ScheduleEvent = {
    kind: 'perennialCare',
    perennialId: 'perennial-lilac',
    action: 'prune',
    title: 'Prune',
    detail: 'Right after flowering.',
    start: '2027-05-26',
    end: '2027-06-16',
  }

  it('writes an all-day event tagged as perennial care, with the window and the notes', () => {
    // No plant map entry is needed: perennials have their own catalog.
    const lines = eventBlock(buildIcs([PRUNE], catalogOf(new Map()), { now: NOW }))
    expect(lines.slice(0, 5)).toEqual([
      'BEGIN:VEVENT',
      'UID:perennial-lilac-prune-2027@garden-planner',
      'DTSTAMP:20261204T153005Z',
      'DTSTART;VALUE=DATE:20270526',
      'DTEND;VALUE=DATE:20270527',
    ])
    expect(lines).toContain('SUMMARY:Lilac: Prune – perennial care')
    expect(lines).toContain('DESCRIPTION:Lilac: Prune – perennial care')
    // The detail left out of the short summary leads the description, then the notes.
    const description = lines.find((l) => l.startsWith('DESCRIPTION:Window'))
    expect(description).toMatch(
      /^DESCRIPTION:Window: May 26 – Jun 16\\, 2027\\nRight after flowering\. Blooms on last year’s wood/,
    )
  })

  it('names both years for a window across a year end, and keeps UIDs apart from plant steps', () => {
    const late = { ...PRUNE, start: '2027-12-20', end: '2028-01-10' }
    const lines = unfold(buildIcs([TOMATO_START, late], catalogOf(PLANTS), { now: NOW }))
    expect(lines.filter((l) => l.startsWith('UID:'))).toEqual([
      'UID:tomato-startIndoors-2027@garden-planner',
      'UID:perennial-lilac-prune-2027@garden-planner',
    ])
    expect(lines.some((l) => l.startsWith('DESCRIPTION:Window: Dec 20\\, 2027 – Jan 10\\, 2028'))).toBe(true)
  })
})
