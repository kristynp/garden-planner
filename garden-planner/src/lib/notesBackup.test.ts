import { describe, expect, it } from 'vitest'
import { MAX_NOTE_LENGTH, type Notes } from './notes'
import type { HydroNotes } from './hydroponics'
import { BACKUP_ERRORS, parseNotesBackup } from './notesBackup'

const NOTES: Notes = {
  '2025': { general: 'Dry summer.', plants: { tomato: { worked: 'Mulch', change: '' } } },
  '2026': { general: '', plants: { pea: { worked: '', change: 'Sow earlier' } } },
}

function backupText(fields: Record<string, unknown>): string {
  return JSON.stringify({ app: 'garden-planner', kind: 'notes', version: 1, ...fields })
}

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

  it.each([3, 10])('says notes-only version %i was made by a newer version', (version) => {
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

const HYDRO: HydroNotes = {
  notes: 'Top off on Sundays.',
  plants: [
    { id: 'p1', name: 'Basil', notes: 'Grew fast.' },
    { id: 'p2', name: 'Lemon balm', notes: '' },
  ],
}

/** A version 2 file, as the notes-only backup used to write them. */
function v2Text(notes: Notes, hydroponics: unknown): string {
  return JSON.stringify(
    { app: 'garden-planner', kind: 'notes', version: 2, exportedOn: '2026-12-07', notes, hydroponics },
    null,
    2,
  )
}

describe('hydroponics notes in backups', () => {
  it('reads a version 2 file with hydroponics notes', () => {
    expect(parseNotesBackup(v2Text(NOTES, HYDRO))).toEqual({
      ok: true,
      notes: NOTES,
      hydroponics: HYDRO,
    })
  })

  it('keeps plants from a hand-edited file that have no ids', () => {
    const text = v2Text(NOTES, {
      notes: '',
      plants: [{ name: 'Thai basil', notes: 'Loved it.' }, { name: 'Mint' }],
    })
    const parsed = parseNotesBackup(text)
    expect(parsed.ok && parsed.hydroponics?.plants.map((p) => p.name)).toEqual(['Thai basil', 'Mint'])
  })

  it('leaves hydroponics out of the parsed backup when it has none', () => {
    const parsed = parseNotesBackup(v2Text(NOTES, { notes: ' ', plants: [] }))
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

