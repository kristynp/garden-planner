import { describe, expect, it } from 'vitest'
import {
  buildAgenda,
  groupEventsByMonth,
  parseBufferDays,
  plantName,
  summarizeAgenda,
} from './agenda'
import { MAX_SAFETY_BUFFER_DAYS, type ScheduleEvent } from './schedule'

function event(start: string, end = start, plantId = 'tomato'): ScheduleEvent {
  return { plantId, kind: 'startIndoors', start, end }
}

describe('parseBufferDays', () => {
  it.each([
    ['14', 14],
    ['0', 0],
    [' 7 ', 7],
    ['007', 7],
    [String(MAX_SAFETY_BUFFER_DAYS), MAX_SAFETY_BUFFER_DAYS],
  ])('accepts %j', (text, value) => {
    expect(parseBufferDays(text)).toEqual({ ok: true, value })
  })

  it.each(['', '  ', '-1', '1.5', '1e2', 'abc', '14 days', String(MAX_SAFETY_BUFFER_DAYS + 1)])(
    'rejects %j with a message',
    (text) => {
      const result = parseBufferDays(text)
      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/whole number of days/)
    },
  )
})

describe('groupEventsByMonth', () => {
  it('returns no groups for no events', () => {
    expect(groupEventsByMonth([])).toEqual([])
  })

  it('groups by start month and keeps order', () => {
    const a = event('2027-03-24', '2027-04-07')
    const b = event('2027-03-31')
    const c = event('2027-04-01')
    const groups = groupEventsByMonth([a, b, c])
    expect(groups).toEqual([
      { key: '2027-03', label: 'March 2027', events: [a, b] },
      { key: '2027-04', label: 'April 2027', events: [c] },
    ])
  })

  it('separates the same month in different years', () => {
    const groups = groupEventsByMonth([event('2026-12-31'), event('2027-01-01'), event('2027-12-01')])
    expect(groups.map((g) => g.label)).toEqual(['December 2026', 'January 2027', 'December 2027'])
  })

  it('puts a leap day in February', () => {
    const groups = groupEventsByMonth([event('2028-02-29'), event('2028-03-01')])
    expect(groups.map((g) => g.key)).toEqual(['2028-02', '2028-03'])
  })
})

describe('buildAgenda', () => {
  const settings = { lastFrost: '2027-05-05', safetyBufferDays: 14 }

  it('waits for a valid buffer', () => {
    expect(buildAgenda(settings, ['tomato'], false)).toEqual({ status: 'invalidBuffer' })
  })

  it('reports a missing last frost', () => {
    expect(buildAgenda({ safetyBufferDays: 14 }, ['tomato'], true)).toEqual({
      status: 'incomplete',
      missingLastFrost: true,
      missingPlants: false,
    })
  })

  it('reports missing plants', () => {
    expect(buildAgenda(settings, [], true)).toEqual({
      status: 'incomplete',
      missingLastFrost: false,
      missingPlants: true,
    })
  })

  it('treats unknown plant ids as nothing selected', () => {
    expect(buildAgenda(settings, ['kudzu'], true)).toMatchObject({ missingPlants: true })
  })

  it('reports both missing', () => {
    expect(buildAgenda({ safetyBufferDays: 14 }, [], true)).toEqual({
      status: 'incomplete',
      missingLastFrost: true,
      missingPlants: true,
    })
  })

  it('builds tomato events from the buffered last frost', () => {
    const agenda = buildAgenda(settings, ['tomato'], true)
    if (agenda.status !== 'ready') throw new Error(`unexpected ${agenda.status}`)
    expect(agenda.warnings).toEqual([])
    expect(agenda.groups.map((g) => g.label)).toEqual(['March 2027', 'May 2027'])
    expect(agenda.groups[0].events[0]).toEqual({
      plantId: 'tomato',
      kind: 'startIndoors',
      start: '2027-03-24',
      end: '2027-04-07',
    })
  })

  it('lists plants that share dates in catalog (alphabetical) order, not selection order', () => {
    const agenda = buildAgenda(settings, ['tomato', 'basil'], true)
    if (agenda.status !== 'ready') throw new Error(`unexpected ${agenda.status}`)
    expect(agenda.groups[0].events.map((e) => e.plantId)).toEqual(['basil', 'tomato'])
  })

  it('passes schedule warnings through', () => {
    const agenda = buildAgenda(settings, ['garlic'], true)
    if (agenda.status !== 'ready') throw new Error(`unexpected ${agenda.status}`)
    expect(agenda.groups).toEqual([])
    expect(agenda.warnings).toEqual([
      'Garlic: fall planting skipped because no first fall frost date is set.',
    ])
  })

  it('returns an error instead of throwing when dates fall out of range', () => {
    const agenda = buildAgenda({ lastFrost: '0000-01-05', safetyBufferDays: 0 }, ['tomato'], true)
    expect(agenda.status).toBe('error')
  })
})

describe('plantName', () => {
  it('looks up the catalog name', () => {
    expect(plantName('tomato')).toBe('Tomato')
  })

  it('falls back to the id', () => {
    expect(plantName('kudzu')).toBe('kudzu')
  })
})

describe('summarizeAgenda', () => {
  const settings = { lastFrost: '2027-05-05', safetyBufferDays: 14 }

  it('says what is missing', () => {
    expect(summarizeAgenda(buildAgenda({ safetyBufferDays: 14 }, [], true))).toBe(
      'Enter your last spring frost date and pick at least one plant to see your planting schedule.',
    )
    expect(summarizeAgenda(buildAgenda({ safetyBufferDays: 14 }, ['tomato'], true))).toBe(
      'Enter your last spring frost date to see your planting schedule.',
    )
    expect(summarizeAgenda(buildAgenda(settings, [], true))).toBe(
      'Pick at least one plant to see your planting schedule.',
    )
  })

  it('asks to fix the buffer', () => {
    expect(summarizeAgenda({ status: 'invalidBuffer' })).toBe(
      'Fix the safety buffer to see your planting schedule.',
    )
  })

  it('reports an error', () => {
    expect(summarizeAgenda({ status: 'error', message: 'boom' })).toContain('boom')
  })

  it('counts dates and plants', () => {
    // Tomato: start indoors, harden off, transplant. Pea: direct sow.
    expect(summarizeAgenda(buildAgenda(settings, ['tomato', 'pea'], true))).toBe(
      '4 planting dates for 2 plants.',
    )
  })

  it('uses singular forms', () => {
    expect(summarizeAgenda(buildAgenda(settings, ['pea'], true))).toBe(
      '1 planting date for 1 plant.',
    )
  })

  it('handles a plant with no dates', () => {
    expect(summarizeAgenda(buildAgenda(settings, ['garlic'], true))).toBe(
      'No planting dates for 1 plant.',
    )
  })
})
