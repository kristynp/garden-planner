import { describe, expect, it } from 'vitest'
import { MAX_NOTE_LENGTH, type Notes } from './notes'
import { defaultHydroponics, sanitizeHydroponics, type HydroNotes, type HydroponicsState } from './hydroponics'
import {
  BACKUP_ERRORS,
  BACKUP_VERSION,
  hasConflicts,
  isEmptyPlan,
  planFullRestore,
  restoredItems,
  buildNotesBackup,
  conflictMessage,
  conflictsChangedMessage,
  formatYearList,
  notesBackupFileName,
  parseNotesBackup,
  planRestore,
  replaceButtonLabel,
  restoredMessage,
  restoreYears,
  sameConflicts,
} from './notesBackup'

const NOTES: Notes = {
  '2025': { general: 'Dry summer.', plants: { tomato: { worked: 'Mulch', change: '' } } },
  '2026': { general: '', plants: { pea: { worked: '', change: 'Sow earlier' } } },
}

function backupText(fields: Record<string, unknown>): string {
  return JSON.stringify({ app: 'garden-planner', kind: 'notes', version: 1, ...fields })
}

describe('notesBackupFileName', () => {
  it("names the file for the day it's saved", () => {
    expect(notesBackupFileName('2026-12-07')).toBe('garden-planner-notes-2026-12-07.json')
  })

  it('keeps the date as written at year boundaries and on a leap day', () => {
    expect(notesBackupFileName('2026-12-31')).toBe('garden-planner-notes-2026-12-31.json')
    expect(notesBackupFileName('2027-01-01')).toBe('garden-planner-notes-2027-01-01.json')
    expect(notesBackupFileName('2028-02-29')).toBe('garden-planner-notes-2028-02-29.json')
  })
})

describe('buildNotesBackup', () => {
  it('is pretty-printed JSON with the header fields and the notes', () => {
    const text = buildNotesBackup(NOTES, '2026-12-07')
    expect(JSON.parse(text)).toEqual({
      app: 'garden-planner',
      kind: 'notes',
      version: 2,
      exportedOn: '2026-12-07',
      notes: NOTES,
      hydroponics: { notes: '', plants: [] },
    })
    expect(text).toContain('\n  "app": "garden-planner",\n')
    expect(text.endsWith('}\n')).toBe(true)
  })

  it('leaves out empty entries', () => {
    const notes: Notes = {
      ...NOTES,
      '2027': { general: ' ', plants: { kale: { worked: '', change: '' } } },
    }
    expect(JSON.parse(buildNotesBackup(notes, '2026-12-07')).notes).toEqual(NOTES)
  })

  it('works with no notes', () => {
    expect(JSON.parse(buildNotesBackup({}, '2026-12-07')).notes).toEqual({})
  })

  it('round-trips through parseNotesBackup', () => {
    expect(parseNotesBackup(buildNotesBackup(NOTES, '2026-12-07'))).toEqual({
      ok: true,
      notes: NOTES,
    })
  })
})

describe('parseNotesBackup', () => {
  it('accepts a good file', () => {
    expect(parseNotesBackup(backupText({ exportedOn: '2026-12-07', notes: NOTES }))).toEqual({
      ok: true,
      notes: NOTES,
    })
  })

  it("doesn't need exportedOn", () => {
    expect(parseNotesBackup(backupText({ notes: NOTES }))).toEqual({ ok: true, notes: NOTES })
  })

  it.each(['', 'not json', '{"app":', '\u0000'])("says text that isn't JSON couldn't be read: %j", (text) => {
    expect(parseNotesBackup(text)).toEqual({ ok: false, error: BACKUP_ERRORS.unreadable })
  })

  it.each([
    ['null', 'null'],
    ['an array', '[]'],
    ['a number', '3'],
    ['a string', '"notes"'],
    ['no app', JSON.stringify({ kind: 'notes', version: 1, notes: {} })],
    ['another app', backupText({ app: 'other-app', notes: {} })],
    ['another kind', backupText({ kind: 'settings', notes: {} })],
    ['no version', JSON.stringify({ app: 'garden-planner', kind: 'notes', notes: {} })],
    ['version as a string', backupText({ version: '1', notes: {} })],
    ['version 0', backupText({ version: 0, notes: {} })],
    ['a fractional version', backupText({ version: 1.5, notes: {} })],
  ])('rejects %s as not a backup', (_, text) => {
    expect(parseNotesBackup(text)).toEqual({ ok: false, error: BACKUP_ERRORS.notBackup })
  })

  it.each([3, 10])('says version %i was made by a newer version', (version) => {
    expect(parseNotesBackup(backupText({ version, notes: NOTES }))).toEqual({
      ok: false,
      error: BACKUP_ERRORS.newerVersion,
    })
  })

  it.each([
    ['missing', undefined],
    ['null', null],
    ['an array', [NOTES]],
    ['a string', 'Dry summer'],
    ['a number', 2025],
  ])('rejects notes that are %s', (_, notes) => {
    expect(parseNotesBackup(backupText({ notes }))).toEqual({
      ok: false,
      error: BACKUP_ERRORS.notBackup,
    })
  })

  it('drops bad entries and keeps the rest, as on load', () => {
    const raw = {
      '2025': NOTES['2025'],
      '25': { general: 'Not a 4-digit year', plants: {} },
      '2024': 'not an object',
      '2026': {
        general: 42,
        plants: {
          pea: { worked: 'Trellis', change: ['x'] },
          '': { worked: 'No id', change: '' },
          bean: 'not an object',
          kale: { worked: 'x'.repeat(MAX_NOTE_LENGTH + 5), change: '' },
        },
      },
    }
    expect(parseNotesBackup(backupText({ notes: raw }))).toEqual({
      ok: true,
      notes: {
        '2025': NOTES['2025'],
        '2026': {
          general: '',
          plants: {
            pea: { worked: 'Trellis', change: '' },
            kale: { worked: 'x'.repeat(MAX_NOTE_LENGTH), change: '' },
          },
        },
      },
    })
  })

  it('keeps a "__proto__" plant id as a plain key, drops a "__proto__" year, and leaves Object.prototype alone', () => {
    // Written as text, since JSON.parse makes "__proto__" an own key, as in a real file.
    const text =
      '{"app":"garden-planner","kind":"notes","version":1,"notes":{' +
      '"__proto__":{"general":"Polluted","plants":{}},' +
      '"2026":{"general":"","plants":{"__proto__":{"worked":"Odd id","change":""}}}}}'
    const parsed = parseNotesBackup(text)
    if (!parsed.ok) throw new Error('expected a good parse')
    expect(Object.keys(parsed.notes)).toEqual(['2026'])
    const plants = parsed.notes['2026'].plants
    expect(Object.hasOwn(plants, '__proto__')).toBe(true)
    expect(Object.getPrototypeOf(plants)).toBe(Object.prototype)
    expect(Object.keys(plants)).toEqual(['__proto__'])
    expect(Object.getOwnPropertyDescriptor(plants, '__proto__')?.value).toEqual({
      worked: 'Odd id',
      change: '',
    })
    expect(Object.hasOwn(Object.prototype, 'worked')).toBe(false)
    expect(Object.hasOwn(Object.prototype, 'general')).toBe(false)
  })

  it('gives empty notes for a backup with none, or with only empty ones', () => {
    expect(parseNotesBackup(backupText({ notes: {} }))).toEqual({ ok: true, notes: {} })
    expect(
      parseNotesBackup(backupText({ notes: { '2026': { general: '  ', plants: {} } } })),
    ).toEqual({ ok: true, notes: {} })
  })
})

describe('planRestore', () => {
  const backup: Notes = {
    '2026': { general: 'Backup 2026', plants: {} },
    '2024': { general: 'Backup 2024', plants: {} },
  }

  it('lists every year as new when none have notes here', () => {
    expect(planRestore({}, backup)).toEqual({ newYears: ['2024', '2026'], conflictYears: [] })
    expect(planRestore({ '2025': NOTES['2025'] }, backup)).toEqual({
      newYears: ['2024', '2026'],
      conflictYears: [],
    })
  })

  it('lists every year as conflicting when all have notes here', () => {
    const current: Notes = {
      '2024': { general: 'Mine', plants: {} },
      '2026': { general: '', plants: { pea: { worked: 'Mine', change: '' } } },
    }
    expect(planRestore(current, backup)).toEqual({
      newYears: [],
      conflictYears: ['2024', '2026'],
    })
  })

  it('splits a mix of new and conflicting years, oldest first', () => {
    const current: Notes = { '2026': { general: 'Mine', plants: {} } }
    expect(planRestore(current, backup)).toEqual({
      newYears: ['2024'],
      conflictYears: ['2026'],
    })
  })

  it('counts a year that is here but empty as new', () => {
    const current: Notes = {
      '2024': { general: ' ', plants: {} },
      '2026': { general: '', plants: { pea: { worked: '', change: '' } } },
    }
    expect(planRestore(current, backup)).toEqual({ newYears: ['2024', '2026'], conflictYears: [] })
  })

  it('has nothing to do for an empty backup', () => {
    expect(planRestore(NOTES, {})).toEqual({ newYears: [], conflictYears: [] })
  })
})

describe('restoreYears', () => {
  const current: Notes = {
    '2025': { general: 'Mine 2025', plants: { tomato: { worked: 'Cages', change: '' } } },
    '2026': { general: 'Mine 2026', plants: { pea: { worked: 'Trellis', change: '' } } },
  }
  const backup: Notes = {
    '2024': { general: 'Backup 2024', plants: {} },
    '2026': { general: '', plants: { kale: { worked: 'Backup kale', change: '' } } },
  }

  it('adds only the given new years, leaving conflicting ones alone', () => {
    const result = restoreYears(current, backup, ['2024'])
    expect(result).toEqual({ ...current, '2024': backup['2024'] })
  })

  it('on Replace, swaps whole conflicting years and adds the new ones', () => {
    const plan = planRestore(current, backup)
    const result = restoreYears(current, backup, [...plan.newYears, ...plan.conflictYears])
    expect(result).toEqual({
      '2024': backup['2024'],
      '2025': current['2025'],
      // The whole year is replaced: the pea note and the general note are gone.
      '2026': backup['2026'],
    })
  })

  it("doesn't change the notes it was given", () => {
    const copy = structuredClone(current)
    restoreYears(current, backup, ['2024', '2026'])
    expect(current).toEqual(copy)
  })

  it('ignores years the backup does not have', () => {
    expect(restoreYears(current, backup, ['2030'])).toEqual(current)
  })
})

describe('messages', () => {
  it('lists years in plain English', () => {
    expect(formatYearList([])).toBe('')
    expect(formatYearList(['2026'])).toBe('2026')
    expect(formatYearList(['2025', '2026'])).toBe('2025 and 2026')
    expect(formatYearList(['2024', '2025', '2026'])).toBe('2024, 2025 and 2026')
  })

  it('says which years were restored', () => {
    expect(restoredMessage(['2025', '2026'])).toBe('Restored notes for 2025 and 2026.')
  })

  it('describes a conflict and the Replace button', () => {
    const plan = { newYears: ['2025'], conflictYears: ['2026'] }
    expect(conflictMessage(plan)).toBe(
      'This backup has notes for 2025 and 2026. You already have notes for 2026 here.',
    )
    expect(replaceButtonLabel(plan)).toBe('Replace notes for 2026 with the backup')
  })

  it('sorts all the years in the conflict message', () => {
    const plan = { newYears: ['2027'], conflictYears: ['2024', '2026'] }
    expect(conflictMessage(plan)).toBe(
      'This backup has notes for 2024, 2026 and 2027. You already have notes for 2024 and 2026 here.',
    )
  })
})

describe('sameConflicts', () => {
  it('compares only the years that would be replaced', () => {
    const a = { newYears: ['2024'], conflictYears: ['2025', '2026'] }
    expect(sameConflicts(a, { newYears: [], conflictYears: ['2025', '2026'] })).toBe(true)
    expect(sameConflicts(a, { newYears: [], conflictYears: ['2024', '2025', '2026'] })).toBe(false)
    expect(sameConflicts(a, { newYears: ['2025'], conflictYears: ['2026'] })).toBe(false)
    expect(sameConflicts(a, { newYears: [], conflictYears: ['2024', '2026'] })).toBe(false)
  })
})

describe('conflictsChangedMessage', () => {
  const before = { newYears: ['2025'], conflictYears: ['2026'] }

  it('names years that now have notes here', () => {
    expect(conflictsChangedMessage(before, { newYears: [], conflictYears: ['2025', '2026'] })).toBe(
      'Your notes changed while this was open: you now also have notes for 2025.',
    )
  })

  it('names years that no longer have notes here', () => {
    const wider = { newYears: [], conflictYears: ['2025', '2026'] }
    expect(conflictsChangedMessage(wider, before)).toBe(
      'Your notes changed while this was open: you no longer have notes for 2025.',
    )
  })

  it('names both kinds of change', () => {
    expect(conflictsChangedMessage(before, { newYears: ['2026'], conflictYears: ['2025'] })).toBe(
      'Your notes changed while this was open: you now also have notes for 2025, and you no longer have notes for 2026.',
    )
  })
})

const HYDRO: HydroNotes = {
  notes: 'Top off on Sundays.',
  plants: [
    { id: 'p1', name: 'Basil', notes: 'Grew fast.' },
    { id: 'p2', name: 'Lemon balm', notes: '' },
  ],
}

function hydroState(fields: Partial<HydroponicsState>): HydroponicsState {
  return { ...defaultHydroponics(), ...fields }
}

describe('hydroponics notes in backups', () => {
  it('writes version 2 with the hydroponics notes and plants, but not the slots', () => {
    const text = buildNotesBackup(NOTES, '2026-12-07', HYDRO)
    const data = JSON.parse(text)
    expect(BACKUP_VERSION).toBe(2)
    expect(data.version).toBe(2)
    expect(data.hydroponics).toEqual(HYDRO)
    expect(JSON.stringify(data)).not.toContain('units')
  })

  it('round-trips hydroponics notes through parseNotesBackup', () => {
    expect(parseNotesBackup(buildNotesBackup(NOTES, '2026-12-07', HYDRO))).toEqual({
      ok: true,
      notes: NOTES,
      hydroponics: HYDRO,
    })
  })

  it('keeps plants from a hand-edited file that have no ids', () => {
    const text = JSON.stringify({
      ...JSON.parse(buildNotesBackup(NOTES, '2026-12-07', HYDRO)),
      hydroponics: { notes: '', plants: [{ name: 'Thai basil', notes: 'Loved it.' }, { name: 'Mint' }] },
    })
    const parsed = parseNotesBackup(text)
    expect(parsed.ok && parsed.hydroponics?.plants.map((p) => p.name)).toEqual(['Thai basil', 'Mint'])
  })

  it('leaves hydroponics out of the parsed backup when it has none', () => {
    const parsed = parseNotesBackup(buildNotesBackup(NOTES, '2026-12-07', { notes: ' ', plants: [] }))
    expect(parsed).toEqual({ ok: true, notes: NOTES })
    expect(parsed.ok && 'hydroponics' in parsed).toBe(false)
  })

  it('reads a version 1 file exactly as before, ignoring any hydroponics field', () => {
    expect(parseNotesBackup(backupText({ notes: NOTES, hydroponics: HYDRO }))).toEqual({
      ok: true,
      notes: NOTES,
    })
  })

  it('sanitizes version 2 hydroponics data like a saved state, keeping the year notes', () => {
    const text = backupText({
      version: 2,
      notes: NOTES,
      hydroponics: {
        notes: 42,
        plants: [
          { id: 'p1', name: 'basil', notes: 'B' },
          { id: 'p2', name: 'BASIL', notes: 'duplicate' },
          // Backup ids are replaced, so a bad id doesn't drop the plant.
          { id: 'nope', name: 'Shiso', notes: 'x'.repeat(MAX_NOTE_LENGTH + 1) },
          { id: 'p3', name: '', notes: '' },
          { id: 'p4', name: 'shiso', notes: 'duplicate' },
        ],
        units: { low: [{ kind: 'catalog', id: 'basil' }] },
      },
    })
    const parsed = parseNotesBackup(text)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.notes).toEqual(NOTES)
    expect(parsed.hydroponics?.notes).toBe('')
    expect(parsed.hydroponics?.plants.map((p) => [p.id, p.name])).toEqual([
      ['p1', 'Basil'],
      ['p3', 'Shiso'],
    ])
    expect(parsed.hydroponics?.plants[1].notes).toHaveLength(MAX_NOTE_LENGTH)
  })

  it.each([null, 'x', [1], 3])('ignores version 2 hydroponics data that is %j', (hydroponics) => {
    expect(parseNotesBackup(backupText({ version: 2, notes: NOTES, hydroponics }))).toEqual({
      ok: true,
      notes: NOTES,
    })
  })
})

describe('planFullRestore', () => {
  const empty = { notes: {}, hydroponics: defaultHydroponics() }

  it('matches planRestore for a backup without hydroponics notes', () => {
    const plan = planFullRestore({ notes: { '2025': NOTES['2025'] }, hydroponics: defaultHydroponics() }, { notes: NOTES })
    expect(plan).toEqual({ newYears: ['2026'], conflictYears: ['2025'] })
    expect('hydroponics' in plan).toBe(false)
    expect(restoredItems(plan)).toEqual(['2025', '2026'])
  })

  it('adds hydroponics notes without asking when they replace nothing here', () => {
    const plan = planFullRestore(empty, { notes: {}, hydroponics: HYDRO })
    expect(plan).toEqual({ newYears: [], conflictYears: [], hydroponics: 'new' })
    expect(hasConflicts(plan)).toBe(false)
    expect(isEmptyPlan(plan)).toBe(false)
    expect(restoredItems(plan)).toEqual(['hydroponics'])
    expect(restoredMessage(restoredItems(plan))).toBe('Restored notes for hydroponics.')
  })

  it('asks first when hydroponics notes would replace text here', () => {
    const current = { notes: {}, hydroponics: hydroState({ notes: 'Mine' }) }
    const plan = planFullRestore(current, { notes: NOTES, hydroponics: HYDRO })
    expect(plan.hydroponics).toBe('conflict')
    expect(hasConflicts(plan)).toBe(true)
    expect(conflictMessage(plan)).toBe(
      'This backup has notes for 2025, 2026 and hydroponics. You already have notes for hydroponics here.',
    )
    expect(replaceButtonLabel(plan)).toBe('Replace notes for hydroponics with the backup')
  })

  it('names years first, then hydroponics, in messages', () => {
    const plan = { newYears: ['2025'], conflictYears: ['2026'], hydroponics: 'conflict' as const }
    expect(conflictMessage(plan)).toBe(
      'This backup has notes for 2025, 2026 and hydroponics. You already have notes for 2026 and hydroponics here.',
    )
    expect(replaceButtonLabel(plan)).toBe('Replace notes for 2026 and hydroponics with the backup')
    expect(restoredMessage(restoredItems(plan))).toBe('Restored notes for 2025, 2026 and hydroponics.')
  })

  it('is empty when the backup has nothing at all', () => {
    expect(isEmptyPlan(planFullRestore(empty, { notes: {} }))).toBe(true)
  })

  it('counts a hydroponics conflict appearing or going away as a change', () => {
    const before = { newYears: [], conflictYears: ['2026'] }
    const after = { newYears: [], conflictYears: ['2026'], hydroponics: 'conflict' as const }
    expect(sameConflicts(before, after)).toBe(false)
    expect(sameConflicts(after, { ...after })).toBe(true)
    // A new (not conflicting) hydroponics restore doesn't change what is replaced.
    expect(sameConflicts(before, { ...before, hydroponics: 'new' })).toBe(true)
    expect(conflictsChangedMessage(before, after)).toBe(
      'Your notes changed while this was open: you now also have notes for hydroponics.',
    )
    expect(conflictsChangedMessage(after, before)).toBe(
      'Your notes changed while this was open: you no longer have notes for hydroponics.',
    )
  })

  it('ignores the slots here when planning', () => {
    const { units } = sanitizeHydroponics({ units: { low: [{ kind: 'catalog', id: 'basil' }], high: [] } })
    const current = { notes: {}, hydroponics: hydroState({ units }) }
    expect(planFullRestore(current, { notes: {}, hydroponics: HYDRO }).hydroponics).toBe('new')
  })
})
