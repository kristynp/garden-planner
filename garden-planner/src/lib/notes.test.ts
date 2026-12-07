import { describe, expect, it } from 'vitest'
import {
  currentSeasonYear,
  earlierGeneralNotes,
  earlierPlantNotes,
  isSeasonYear,
  MAX_NOTE_LENGTH,
  plantsForYear,
  pruneNotes,
  sanitizeNotes,
  setGeneralNote,
  setPlantNote,
  yearOptions,
  type Notes,
} from './notes'

const empty = { worked: '', change: '' }

describe('currentSeasonYear', () => {
  it('is the year of the last spring frost when one is entered', () => {
    expect(currentSeasonYear('2027-05-05', '2026-12-07')).toBe('2027')
  })

  it("is today's year when there is no last frost", () => {
    expect(currentSeasonYear(undefined, '2026-12-07')).toBe('2026')
  })

  it('uses the date as written across a year boundary and on a leap day', () => {
    expect(currentSeasonYear('2028-02-29', '2027-12-31')).toBe('2028')
    expect(currentSeasonYear(undefined, '2027-01-01')).toBe('2027')
    expect(currentSeasonYear(undefined, '2026-12-31')).toBe('2026')
  })

  it("falls back to today's year for an invalid last frost", () => {
    expect(currentSeasonYear('2027-02-30', '2026-12-07')).toBe('2026')
  })
})

describe('isSeasonYear', () => {
  it.each(['2026', '1999', '0001'])('accepts %j', (y) => expect(isSeasonYear(y)).toBe(true))
  it.each(['26', '20266', '2026 ', 'abcd', '', 2026, null])('rejects %j', (y) =>
    expect(isSeasonYear(y)).toBe(false),
  )
})

describe('yearOptions', () => {
  it('is just the current year when there are no notes', () => {
    expect(yearOptions({}, '2027')).toEqual(['2027'])
  })

  it('adds the current year to the noted years, newest first, without duplicates', () => {
    const notes: Notes = {
      '2024': { general: 'a', plants: {} },
      '2026': { general: 'b', plants: {} },
      '2027': { general: 'c', plants: {} },
    }
    expect(yearOptions(notes, '2027')).toEqual(['2027', '2026', '2024'])
    expect(yearOptions(notes, '2025')).toEqual(['2027', '2026', '2025', '2024'])
    expect(yearOptions(notes, '2030')).toEqual(['2030', '2027', '2026', '2024'])
  })
})

describe('plantsForYear', () => {
  it('shows nothing with no selection and no notes', () => {
    expect(plantsForYear({}, '2027', [])).toEqual([])
  })

  it('shows selected plants in catalog order, whatever the selection order', () => {
    expect(plantsForYear({}, '2027', ['tomato', 'basil', 'garlic']).map((p) => p.name)).toEqual([
      'Basil',
      'Garlic',
      'Tomato',
    ])
  })

  it("adds plants with notes that year even if they aren't selected, without duplicates", () => {
    const notes: Notes = {
      '2027': { general: '', plants: { pea: { worked: 'yes', change: '' }, tomato: empty } },
      '2026': { general: '', plants: { carrot: { worked: 'old', change: '' } } },
    }
    expect(plantsForYear(notes, '2027', ['tomato', 'basil'])).toEqual([
      { id: 'basil', name: 'Basil' },
      { id: 'pea', name: 'Pea' },
      { id: 'tomato', name: 'Tomato' },
    ])
  })

  it('keeps a plant being edited, even once its fields are blank', () => {
    const notes: Notes = { '2027': { general: '', plants: { pea: empty } } }
    expect(plantsForYear(notes, '2027', [])).toEqual([{ id: 'pea', name: 'Pea' }])
  })

  it('lists noted plants no longer in the catalog last, named by id', () => {
    const notes: Notes = {
      '2027': {
        general: '',
        plants: { zz: { worked: 'x', change: '' }, kudzu: { worked: 'x', change: '' } },
      },
    }
    expect(plantsForYear(notes, '2027', ['tomato'])).toEqual([
      { id: 'tomato', name: 'Tomato' },
      { id: 'kudzu', name: 'kudzu' },
      { id: 'zz', name: 'zz' },
    ])
  })
})

describe('earlierPlantNotes', () => {
  const notes: Notes = {
    '2023': { general: '', plants: { tomato: { worked: 'Oldest', change: '' } } },
    '2024': { general: '', plants: { tomato: { worked: '  ', change: '\n' } } },
    '2025': { general: '', plants: { pepper: { worked: 'Other plant', change: '' } } },
    '2026': { general: '', plants: { tomato: { worked: '', change: 'Later' } } },
    '2027': { general: '', plants: { tomato: { worked: 'This year', change: '' } } },
    '2028': { general: '', plants: { tomato: { worked: 'Next year', change: '' } } },
  }

  it('lists only earlier years, newest first, skipping blank and missing entries', () => {
    expect(earlierPlantNotes(notes, '2027', 'tomato')).toEqual([
      { year: '2026', worked: '', change: 'Later' },
      { year: '2023', worked: 'Oldest', change: '' },
    ])
  })

  it('is empty for the earliest year and for plants without notes', () => {
    expect(earlierPlantNotes(notes, '2023', 'tomato')).toEqual([])
    expect(earlierPlantNotes(notes, '2027', 'garlic')).toEqual([])
  })

  it('does not read inherited properties as notes', () => {
    expect(earlierPlantNotes(notes, '2027', 'toString')).toEqual([])
  })
})

describe('earlierGeneralNotes', () => {
  it('lists only earlier, non-blank general notes, newest first', () => {
    const notes: Notes = {
      '2024': { general: 'Dry', plants: {} },
      '2025': { general: ' ', plants: { pea: { worked: 'x', change: '' } } },
      '2026': { general: 'Wet\nand cold', plants: {} },
      '2027': { general: 'Now', plants: {} },
    }
    expect(earlierGeneralNotes(notes, '2027')).toEqual([
      { year: '2026', general: 'Wet\nand cold' },
      { year: '2024', general: 'Dry' },
    ])
    expect(earlierGeneralNotes(notes, '2024')).toEqual([])
  })
})

describe('setGeneralNote and setPlantNote', () => {
  it('create the year and plant as needed, without changing the input', () => {
    const before: Notes = {}
    const withGeneral = setGeneralNote(before, '2027', 'Hi')
    expect(before).toEqual({})
    expect(withGeneral).toEqual({ '2027': { general: 'Hi', plants: {} } })

    const withPlant = setPlantNote(withGeneral, '2027', 'tomato', 'change', 'More space')
    expect(withGeneral).toEqual({ '2027': { general: 'Hi', plants: {} } })
    expect(withPlant).toEqual({
      '2027': { general: 'Hi', plants: { tomato: { worked: '', change: 'More space' } } },
    })
  })

  it('change one field, keeping the other and other years', () => {
    const notes: Notes = {
      '2026': { general: 'Old', plants: {} },
      '2027': { general: '', plants: { tomato: { worked: 'Yes', change: 'No' } } },
    }
    expect(setPlantNote(notes, '2027', 'tomato', 'worked', 'Yes!')).toEqual({
      '2026': { general: 'Old', plants: {} },
      '2027': { general: '', plants: { tomato: { worked: 'Yes!', change: 'No' } } },
    })
  })
})

describe('pruneNotes', () => {
  it('drops blank plants, then years left with nothing', () => {
    const notes: Notes = {
      '2025': { general: '', plants: { pea: empty } },
      '2026': { general: ' \n ', plants: {} },
      '2027': { general: '', plants: { pea: empty, tomato: { worked: '', change: 'x' } } },
      '2028': { general: 'Plan', plants: { pea: { worked: ' ', change: '' } } },
    }
    expect(pruneNotes(notes)).toEqual({
      '2027': { general: '', plants: { tomato: { worked: '', change: 'x' } } },
      '2028': { general: 'Plan', plants: {} },
    })
  })

  it('keeps text exactly, including surrounding whitespace', () => {
    const notes: Notes = { '2027': { general: '  a\n', plants: {} } }
    expect(pruneNotes(notes)).toEqual(notes)
  })
})

describe('sanitizeNotes', () => {
  it('returns no notes for anything but an object', () => {
    for (const raw of [undefined, null, 'x', 1, [], [{}]]) expect(sanitizeNotes(raw)).toEqual({})
  })

  it('keeps valid notes, unknown plant ids included', () => {
    const raw = { '2026': { general: 'g', plants: { kudzu: { worked: 'w', change: 'c' } } } }
    expect(sanitizeNotes(raw)).toEqual(raw)
  })

  it('drops bad years, empty plant ids and wrong types; caps length; prunes', () => {
    const raw = {
      '26': { general: 'short year', plants: {} },
      '2025': { general: 'a'.repeat(MAX_NOTE_LENGTH + 1) },
      '2026': {
        general: null,
        plants: { '': { worked: 'no id', change: '' }, pea: { worked: 'ok' }, bean: 5 },
      },
      '2027': { general: '', plants: { pea: { worked: '', change: '' } } },
    }
    expect(sanitizeNotes(raw)).toEqual({
      '2025': { general: 'a'.repeat(MAX_NOTE_LENGTH), plants: {} },
      '2026': { general: '', plants: { pea: { worked: 'ok', change: '' } } },
    })
  })
})
