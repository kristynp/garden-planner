import { describe, expect, it } from 'vitest'
import { compareDates } from './dates'
import { careEvents } from './perennialCare'
import { BUILT_IN_CATALOG, chosenPerennials as chosenIn, findPerennial as findIn } from './catalog'
import type { Perennial } from './perennials'

const findPerennial = (id: string) => findIn(BUILT_IN_CATALOG, id)
const chosenPerennials = (ids: readonly string[]) => chosenIn(BUILT_IN_CATALOG, ids)

const SETTINGS = { lastFrost: '2027-05-05', firstFrost: '2027-10-07' }

function perennial(id: string): Perennial {
  const found = findPerennial(id)
  if (!found) throw new Error(`no perennial ${id}`)
  return found
}

describe('careEvents', () => {
  it('counts spring tasks from the last frost and fall tasks from the first, as entered', () => {
    const { events, warnings } = careEvents([perennial('perennial-iris')], SETTINGS)
    expect(warnings).toEqual([])
    expect(events).toEqual([
      {
        kind: 'perennialCare',
        perennialId: 'perennial-iris',
        action: 'deadhead',
        title: 'Deadhead',
        detail: 'Cut spent stalks low; keep the leaves.',
        // 4 to 8 weeks after May 5.
        start: '2027-06-02',
        end: '2027-06-30',
      },
      {
        kind: 'perennialCare',
        perennialId: 'perennial-iris',
        action: 'divide',
        title: 'Divide (only if crowded, every 3–5 years)',
        // 10 to 6 weeks before Oct 7.
        start: '2027-07-29',
        end: '2027-08-26',
      },
      {
        kind: 'perennialCare',
        perennialId: 'perennial-iris',
        action: 'cutBack',
        title: 'Cut back',
        detail: 'Only yellow or brown leaves.',
        // From the first frost to 3 weeks after.
        start: '2027-10-07',
        end: '2027-10-28',
      },
    ])
  })

  it('uses the frost date itself, with no buffer, for a range starting at week 0', () => {
    const { events } = careEvents([perennial('perennial-torch-lily')], SETTINGS)
    const cutBack = events.find((e) => e.action === 'cutBack')
    expect(cutBack).toMatchObject({ start: '2027-05-05', end: '2027-05-26' })
  })

  it('skips fall tasks without a first frost, with one warning naming the perennials', () => {
    const perennials = chosenPerennials(['perennial-iris', 'perennial-apple-tree', 'perennial-lilac'])
    const { events, warnings } = careEvents(perennials, { lastFrost: '2027-05-05' })
    expect(events.map((e) => `${e.perennialId}/${e.action}`)).toEqual([
      'perennial-apple-tree/prune',
      'perennial-lilac/prune',
      'perennial-iris/deadhead',
    ])
    expect(warnings).toEqual([
      'Fall care for Apple tree and Iris (bearded) skipped because no first fall frost date is set.',
    ])
    const three = careEvents(
      chosenPerennials(['perennial-iris', 'perennial-apple-tree', 'perennial-manzanita']),
      { lastFrost: '2027-05-05' },
    )
    expect(three.warnings).toEqual([
      'Fall care for Apple tree, Iris (bearded) and Mock bearberry manzanita skipped because no first fall frost date is set.',
    ])
  })

  it('gives no warning when no chosen perennial has fall tasks', () => {
    const { events, warnings } = careEvents([perennial('perennial-lilac')], { lastFrost: '2027-05-05' })
    expect(events).toHaveLength(1)
    expect(warnings).toEqual([])
  })

  it('crosses into the next year after a late first frost', () => {
    const { events } = careEvents([perennial('perennial-apple-tree')], {
      lastFrost: '2027-05-05',
      firstFrost: '2027-12-20',
    })
    expect(events.find((e) => e.action === 'water')).toMatchObject({
      start: '2027-12-20',
      end: '2028-01-17',
    })
  })

  it('goes back into the previous year before an early last frost', () => {
    const { events } = careEvents([perennial('perennial-apple-tree')], { lastFrost: '2027-01-10' })
    // 8 to 4 weeks before Jan 10, 2027.
    expect(events).toEqual([
      expect.objectContaining({ action: 'prune', start: '2026-11-15', end: '2026-12-13' }),
    ])
  })

  it('counts across a leap day', () => {
    const { events } = careEvents([perennial('perennial-ice-plant')], { lastFrost: '2028-02-15' })
    // 1 to 4 weeks after Feb 15, 2028; February has 29 days.
    expect(events).toEqual([expect.objectContaining({ start: '2028-02-22', end: '2028-03-14' })])
  })

  it('sorts by start date across perennials', () => {
    const { events } = careEvents(chosenPerennials(['perennial-iris', 'perennial-lilac', 'perennial-apple-tree']), SETTINGS)
    const starts = events.map((e) => e.start)
    expect(starts).toEqual([...starts].sort(compareDates))
    expect(events[0]).toMatchObject({ perennialId: 'perennial-apple-tree', action: 'prune' })
  })

  it('gives every chosen perennial at least one task when both frost dates are set', () => {
    const all = chosenPerennials(['perennial-lilac', 'perennial-blue-grama', 'perennial-stonecrop'])
    const { events } = careEvents(all, SETTINGS)
    for (const p of all) {
      expect(events.some((e) => e.perennialId === p.id), p.id).toBe(true)
    }
  })

  it('returns nothing for no perennials, and rejects invalid frost dates', () => {
    expect(careEvents([], SETTINGS)).toEqual({ events: [], warnings: [] })
    expect(() => careEvents([perennial('perennial-lilac')], { lastFrost: '2027-02-30' })).toThrow()
    expect(() =>
      careEvents([perennial('perennial-lilac')], { lastFrost: '2027-05-05', firstFrost: 'soon' }),
    ).toThrow()
  })

  it('rejects a malformed week range', () => {
    const bad: Perennial = {
      id: 'perennial-bad',
      name: 'Bad',
      notes: 'x',
      care: [{ action: 'prune', relativeTo: 'lastFrost', weeks: { from: 2, to: 1 } }],
    }
    expect(() => careEvents([bad], SETTINGS)).toThrow(/from \(2\) > to \(1\)/)
    const fractional: Perennial = {
      ...bad,
      care: [{ action: 'prune', relativeTo: 'lastFrost', weeks: { from: 0.5, to: 1 } }],
    }
    expect(() => careEvents([fractional], SETTINGS)).toThrow(/integers/)
  })
})
