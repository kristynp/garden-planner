import { describe, expect, it } from 'vitest'
import {
  currentSeasonYear,
  earlierGeneralNotes,
  earlierPlantNotes,
  isSeasonYear,
  MAX_NOTE_LENGTH,
  movePlantNotes,
  noteSnippet,
  plantNoteStatus,
  plantsForYear,
  pruneNotes,
  sanitizeNotes,
  setGeneralNote,
  setPlantNote,
  SNIPPET_LENGTH,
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

  it('lists perennials in the garden with the plants, alphabetically, tagged', () => {
    expect(
      plantsForYear({}, '2027', ['tomato', 'basil'], undefined, ['perennial-lilac', 'perennial-iris']),
    ).toEqual([
      { id: 'basil', name: 'Basil' },
      { id: 'perennial-iris', name: 'Iris (bearded)', perennial: true },
      { id: 'perennial-lilac', name: 'Lilac', perennial: true },
      { id: 'tomato', name: 'Tomato' },
    ])
  })

  it('keeps a perennial with notes that year, even once it is out of the garden', () => {
    const notes: Notes = {
      '2027': { general: '', plants: { 'perennial-lilac': { worked: 'Pruned late', change: '' } } },
    }
    expect(plantsForYear(notes, '2027', [])).toEqual([
      { id: 'perennial-lilac', name: 'Lilac', perennial: true },
    ])
    // Unknown perennial ids from notes are still shown, by id.
    const gone: Notes = { '2027': { general: '', plants: { 'perennial-gone': { worked: 'x', change: '' } } } }
    expect(plantsForYear(gone, '2027', [], undefined, ['perennial-gone'])).toEqual([
      { id: 'perennial-gone', name: 'perennial-gone' },
    ])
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

describe('movePlantNotes', () => {
  const note = (worked: string, change: string) => ({ worked, change })

  it('moves the notes to the new id in every year, keeping everything else', () => {
    const notes: Notes = {
      '2025': { general: 'Dry', plants: { old: note('a', 'b'), tomato: note('t', '') } },
      '2026': { general: '', plants: { tomato: note('', 'x') } },
      '2027': { general: '', plants: { old: note('', 'c') } },
    }
    expect(movePlantNotes(notes, 'old', 'new')).toEqual({
      '2025': { general: 'Dry', plants: { tomato: note('t', ''), new: note('a', 'b') } },
      '2026': { general: '', plants: { tomato: note('', 'x') } },
      '2027': { general: '', plants: { new: note('', 'c') } },
    })
  })

  it('joins notes when a year has both ids, the new id’s text first, skipping blanks', () => {
    const notes: Notes = {
      '2026': { general: '', plants: { old: note('old worked', ' '), new: note('new worked', 'new change') } },
      '2027': { general: '', plants: { old: note('', 'old change'), new: note('', '') } },
    }
    expect(movePlantNotes(notes, 'old', 'new')).toEqual({
      '2026': { general: '', plants: { new: note('new worked\n\nold worked', 'new change') } },
      '2027': { general: '', plants: { new: note('', 'old change') } },
    })
  })

  it('does not change the input, and returns it as is for the same id', () => {
    const notes: Notes = { '2026': { general: '', plants: { old: note('a', '') } } }
    const copy = structuredClone(notes)
    movePlantNotes(notes, 'old', 'new')
    expect(notes).toEqual(copy)
    expect(movePlantNotes(notes, 'old', 'old')).toBe(notes)
  })

  it('keeps a "__proto__" id as plain data', () => {
    const notes = sanitizeNotes({ '2026': { general: '', plants: { old: note('a', '') } } })
    const moved = movePlantNotes(notes, 'old', '__proto__')
    expect(Object.hasOwn(moved['2026'].plants, '__proto__')).toBe(true)
    expect(Object.getPrototypeOf(moved['2026'].plants)).toBe(Object.prototype)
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

describe('noteSnippet', () => {
  it('is empty without a note or with only blank fields', () => {
    expect(noteSnippet(undefined)).toBe('')
    expect(noteSnippet(empty)).toBe('')
    expect(noteSnippet({ worked: ' \n\t', change: '  ' })).toBe('')
  })

  it('uses what worked first, else what to change', () => {
    expect(noteSnippet({ worked: 'Cages', change: 'Fewer' })).toBe('Cages')
    expect(noteSnippet({ worked: '  \n', change: 'Fewer' })).toBe('Fewer')
  })

  it('joins lines and whitespace runs into single spaces and trims', () => {
    expect(noteSnippet({ worked: '  Cages\nheld   up\r\n\tall summer \n', change: '' })).toBe(
      'Cages held up all summer',
    )
  })

  it('keeps text exactly at the limit, and cuts longer text with an ellipsis', () => {
    const exact = 'a'.repeat(SNIPPET_LENGTH)
    expect(noteSnippet({ worked: exact, change: '' })).toBe(exact)
    const long = noteSnippet({ worked: 'a'.repeat(SNIPPET_LENGTH + 1), change: '' })
    expect(long).toBe(`${'a'.repeat(SNIPPET_LENGTH - 1)}…`)
    expect(Array.from(long)).toHaveLength(SNIPPET_LENGTH)
  })

  it('drops a trailing space before the ellipsis', () => {
    expect(noteSnippet({ worked: 'abc def ghi', change: '' }, 5)).toBe('abc…')
  })

  it('counts code points, so it never splits an emoji', () => {
    expect(noteSnippet({ worked: '🍅🍅🍅🍅', change: '' }, 3)).toBe('🍅🍅…')
    expect(noteSnippet({ worked: '🍅🍅🍅', change: '' }, 3)).toBe('🍅🍅🍅')
  })
})

describe('plantNoteStatus', () => {
  it('says there are no notes yet', () => {
    expect(plantNoteStatus(undefined, 0)).toBe('No notes yet')
    expect(plantNoteStatus(empty, 0)).toBe('No notes yet')
  })

  it('shows a snippet of the note', () => {
    expect(plantNoteStatus({ worked: 'Cages\nheld up', change: '' }, 0)).toBe(
      'Notes: Cages held up',
    )
  })

  it('counts earlier years, singular and plural', () => {
    expect(plantNoteStatus(undefined, 1)).toBe('No notes yet, 1 earlier year')
    expect(plantNoteStatus({ worked: '', change: 'Later' }, 2)).toBe(
      'Notes: Later, 2 earlier years',
    )
  })
})
