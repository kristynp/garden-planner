import { describe, expect, it } from 'vitest'
import {
  BACKUP_ERRORS,
  BACKUP_VERSION,
  backupFileName,
  buildBackup,
  emptyBackupData,
  parseBackup,
  type BackupData,
} from './backup'
import { sanitizeHydroponics } from './hydroponics'
import { emptySlots } from './hydroUnits'
import { MAX_NOTE_LENGTH, type Notes } from './notes'
import type { Perennial } from './perennials'
import type { Plant } from './plants'
import { defaultState, type AppState } from './storage'

const NOTES: Notes = {
  '2025': { general: 'Dry summer.', plants: { tomato: { worked: 'Mulch', change: '' } } },
  '2026': { general: '', plants: { pea: { worked: '', change: 'Sow earlier' } } },
}

const TOMATILLO: Plant = {
  id: 'custom-tomatillo',
  name: 'Tomatillo',
  feeding: 'heavy',
  startIndoors: { from: -8, to: -6 },
  transplant: { from: 1, to: 2 },
  notes: 'Needs two plants to fruit.',
}

const ROSE: Perennial = {
  id: 'perennial-custom-rose',
  name: 'Rose',
  notes: 'Feed in spring.',
  care: [
    { action: 'prune', relativeTo: 'lastFrost', weeks: { from: -4, to: -2 } },
    {
      action: 'mulch',
      relativeTo: 'firstFrost',
      weeks: { from: 0, to: 2 },
      everyYears: { from: 2, to: 3 },
      detail: 'over the graft',
    },
  ],
}

/** A state with something in every part. */
function fullState(): AppState {
  const slots = emptySlots({ levels: 2, slotsPerLevel: 2 })
  slots[0] = { kind: 'catalog', id: 'basil' }
  slots[3] = { kind: 'entry', id: 'p2' }
  return {
    settings: { lastFrost: '2027-05-05', firstFrost: '2027-10-07' },
    selectedPlantIds: ['tomato', 'garlic', 'custom-tomatillo'],
    fallCropPlantIds: ['lettuce'],
    perennialIds: ['perennial-lilac', 'perennial-iris', 'perennial-custom-rose'],
    view: 'month',
    done: [
      'tomato-startIndoors-2027',
      'custom-tomatillo-transplant-2027',
      'perennial-lilac-prune-2027',
      'perennial-custom-rose-mulch-2027',
    ],
    showCompleted: true,
    notes: NOTES,
    fertilize: { enabled: false, everyWeeks: 3 },
    hydroponics: {
      units: [{ id: 'u1', name: 'Tower', nutrient: 'low', levels: 2, slotsPerLevel: 2, slots }],
      plants: [
        { id: 'p1', name: 'Basil', notes: 'Grew fast.' },
        { id: 'p2', name: 'Lemon balm', notes: '' },
      ],
      notes: 'Top off on Sundays.',
    },
    customPlants: [TOMATILLO],
    customPerennials: [ROSE],
  }
}

/** The data a parsed backup of `state` should hold. */
function dataOf(state: AppState): BackupData {
  return {
    settings: state.settings,
    selectedPlantIds: state.selectedPlantIds,
    fallCropPlantIds: state.fallCropPlantIds,
    perennialIds: state.perennialIds,
    done: state.done,
    fertilize: state.fertilize,
    notes: state.notes,
    hydroponics: state.hydroponics,
    customPlants: state.customPlants,
    customPerennials: state.customPerennials,
  }
}

function v3Text(data: unknown, fields: Record<string, unknown> = {}): string {
  return JSON.stringify({ app: 'garden-planner', kind: 'backup', version: 3, data, ...fields })
}

describe('backupFileName', () => {
  it('names the file for the day, as written, at year boundaries and on a leap day', () => {
    expect(backupFileName('2026-12-07')).toBe('garden-planner-backup-2026-12-07.json')
    expect(backupFileName('2026-12-31')).toBe('garden-planner-backup-2026-12-31.json')
    expect(backupFileName('2027-01-01')).toBe('garden-planner-backup-2027-01-01.json')
    expect(backupFileName('2028-02-29')).toBe('garden-planner-backup-2028-02-29.json')
  })
})

describe('buildBackup', () => {
  it('is pretty-printed JSON with the header and every part of the state', () => {
    const state = fullState()
    const text = buildBackup(state, '2026-12-07')
    expect(JSON.parse(text)).toEqual({
      app: 'garden-planner',
      kind: 'backup',
      version: BACKUP_VERSION,
      exportedOn: '2026-12-07',
      data: state,
    })
    expect(BACKUP_VERSION).toBe(6)
    expect(text).toContain('\n  "app": "garden-planner",\n')
    expect(text.endsWith('}\n')).toBe(true)
  })

  it('works with nothing entered', () => {
    const data = JSON.parse(buildBackup(defaultState(), '2026-12-07')).data
    expect(data.settings).toEqual({})
    expect(data.hydroponics).toEqual({ units: [], plants: [], notes: '' })
  })

  it('leaves out anything that isn’t app state', () => {
    const state = { ...fullState(), extra: 'x' } as AppState
    expect(JSON.parse(buildBackup(state, '2026-12-07')).data).not.toHaveProperty('extra')
  })

  it('round-trips through parseBackup', () => {
    expect(parseBackup(buildBackup(fullState(), '2026-12-07'))).toEqual({
      ok: true,
      data: dataOf(fullState()),
    })
    expect(parseBackup(buildBackup(defaultState(), '2026-12-07'))).toEqual({
      ok: true,
      data: { ...emptyBackupData(), fertilize: { enabled: true, everyWeeks: 2 } },
    })
  })
})

describe('parseBackup', () => {
  it.each(['', 'not json', '{"app":'])("says text that isn't JSON couldn't be read: %j", (text) => {
    expect(parseBackup(text)).toEqual({ ok: false, error: BACKUP_ERRORS.unreadable })
  })

  it.each([
    ['null', 'null'],
    ['an array', '[]'],
    ['another app', JSON.stringify({ app: 'other', kind: 'backup', version: 3, data: {} })],
    ['another kind', JSON.stringify({ app: 'garden-planner', kind: 'settings', version: 3, data: {} })],
    ['no version', JSON.stringify({ app: 'garden-planner', kind: 'backup', data: {} })],
    ['version 2 of a full backup', v3Text({}, { version: 2 })],
    ['a string version', v3Text({}, { version: '3' })],
    ['no data', v3Text(undefined)],
    ['data as an array', v3Text([])],
  ])('rejects %s as not a backup', (_, text) => {
    expect(parseBackup(text)).toEqual({ ok: false, error: BACKUP_ERRORS.notBackup })
  })

  it('says a newer version can’t be restored', () => {
    expect(parseBackup(v3Text({}, { version: 7 }))).toEqual({
      ok: false,
      error: BACKUP_ERRORS.newerVersion,
    })
    expect(BACKUP_ERRORS.notBackup).toBe("This file isn't a Garden planner backup.")
  })

  it('reads an empty or partial file without bringing in defaults', () => {
    expect(parseBackup(v3Text({}))).toEqual({ ok: true, data: emptyBackupData() })
    const parsed = parseBackup(v3Text({ settings: { lastFrost: '2027-05-01' }, fertilize: { everyWeeks: 4 } }))
    expect(parsed.ok && parsed.data.settings).toEqual({ lastFrost: '2027-05-01' })
    expect(parsed.ok && parsed.data.fertilize).toEqual({ everyWeeks: 4 })
  })

  it('sanitizes every part as on load, keeping what’s good', () => {
    const parsed = parseBackup(
      v3Text({
        settings: { lastFrost: '2027-02-30', firstFrost: '2027-10-07', safetyBufferDays: 14 },
        selectedPlantIds: ['tomato', 'not-a-plant', 'tomato', 7],
        fallCropPlantIds: ['tomato', 'lettuce'],
        done: ['tomato-startIndoors-2027', 'junk'],
        fertilize: { enabled: 'yes', everyWeeks: 99 },
        notes: { '2026': { general: 42, plants: { pea: { worked: 'x'.repeat(MAX_NOTE_LENGTH + 1) } } }, '26': {} },
        hydroponics: { notes: 5, plants: 'x', units: [{ id: 'u1', name: '', levels: 2, slotsPerLevel: 2 }] },
        view: 'month',
      }),
    )
    if (!parsed.ok) throw new Error('expected a good parse')
    expect(parsed.data).toEqual({
      settings: { firstFrost: '2027-10-07' },
      selectedPlantIds: ['tomato'],
      // Tomato has no fall crop.
      fallCropPlantIds: ['lettuce'],
      perennialIds: [],
      done: ['tomato-startIndoors-2027'],
      fertilize: {},
      notes: { '2026': { general: '', plants: { pea: { worked: 'x'.repeat(MAX_NOTE_LENGTH), change: '' } } } },
      hydroponics: { units: [], plants: [], notes: '' },
      customPlants: [],
      customPerennials: [],
    })
  })

  it('reads a version 3 file (no custom plants), dropping choices of plants it doesn’t have', () => {
    const parsed = parseBackup(
      v3Text({
        settings: { lastFrost: '2027-05-05' },
        selectedPlantIds: ['tomato', 'custom-tomatillo'],
        done: ['tomato-startIndoors-2027'],
      }),
    )
    expect(parsed).toEqual({
      ok: true,
      data: {
        ...emptyBackupData(),
        settings: { lastFrost: '2027-05-05' },
        selectedPlantIds: ['tomato'],
        done: ['tomato-startIndoors-2027'],
      },
    })
  })

  it('reads a version 4 file’s custom plants, checked as on load', () => {
    const parsed = parseBackup(
      v3Text(
        {
          selectedPlantIds: ['custom-tomatillo', 'custom-bad'],
          customPlants: [
            TOMATILLO,
            { id: 'custom-bad', name: 'Bad', feeding: 'light', directSow: { from: 3, to: 1 } },
            { id: 'tomato', name: 'Not custom', feeding: 'light', directSow: { from: 1, to: 2 } },
          ],
        },
        { version: 4 },
      ),
    )
    if (!parsed.ok) throw new Error('expected a good parse')
    expect(parsed.data.customPlants).toEqual([TOMATILLO])
    expect(parsed.data.selectedPlantIds).toEqual(['custom-tomatillo'])
  })

  it('reads a version 4 file (no perennials) as one with none', () => {
    const parsed = parseBackup(
      v3Text(
        { selectedPlantIds: ['custom-tomatillo'], customPlants: [TOMATILLO] },
        { version: 4 },
      ),
    )
    if (!parsed.ok) throw new Error('expected a good parse')
    expect(parsed.data.perennialIds).toEqual([])
    expect(parsed.data.customPlants).toEqual([TOMATILLO])
  })

  it('reads a version 5 file’s perennials and their done tasks, dropping unknown ones', () => {
    const parsed = parseBackup(
      v3Text(
        {
          perennialIds: ['perennial-lilac', 'perennial-kudzu', 'perennial-lilac', 'tomato', 3],
          done: ['perennial-lilac-prune-2027', 'perennial-lilac-weed-2027'],
        },
        { version: 5 },
      ),
    )
    if (!parsed.ok) throw new Error('expected a good parse')
    expect(parsed.data.perennialIds).toEqual(['perennial-lilac'])
    expect(parsed.data.done).toEqual(['perennial-lilac-prune-2027'])
  })

  it('reads a version 5 file (no custom perennials) as none, dropping choices of them', () => {
    const parsed = parseBackup(
      v3Text(
        { perennialIds: ['perennial-lilac', 'perennial-custom-rose'], customPerennials: [ROSE] },
        { version: 5 },
      ),
    )
    if (!parsed.ok) throw new Error('expected a good parse')
    // A version 5 file can't have them; one that does is hand-edited, and read the same way.
    expect(parsed.data.customPerennials).toEqual([ROSE])
    const plain = parseBackup(
      v3Text({ perennialIds: ['perennial-lilac', 'perennial-custom-rose'] }, { version: 5 }),
    )
    if (!plain.ok) throw new Error('expected a good parse')
    expect(plain.data.customPerennials).toEqual([])
    expect(plain.data.perennialIds).toEqual(['perennial-lilac'])
  })

  it('reads a version 6 file’s own perennials, checked as on load, with choices and done tasks', () => {
    const parsed = parseBackup(
      v3Text(
        {
          perennialIds: ['perennial-custom-rose', 'perennial-custom-bad'],
          done: ['perennial-custom-rose-prune-2027'],
          customPerennials: [
            ROSE,
            {
              ...ROSE,
              id: 'perennial-custom-bad',
              care: [{ action: 'weed', relativeTo: 'lastFrost', weeks: { from: 0, to: 1 } }],
            },
            { ...ROSE, id: 'perennial-lilac', name: 'Not custom' },
          ],
        },
        { version: 6 },
      ),
    )
    if (!parsed.ok) throw new Error('expected a good parse')
    expect(parsed.data.customPerennials).toEqual([ROSE])
    expect(parsed.data.perennialIds).toEqual(['perennial-custom-rose'])
    expect(parsed.data.done).toEqual(['perennial-custom-rose-prune-2027'])
  })

  it('renumbers hand-edited plant ids, keeping the slots that point at them', () => {
    const parsed = parseBackup(
      v3Text({
        hydroponics: {
          plants: [
            { id: 'shiso', name: 'Shiso', notes: '' },
            { name: 'No id' },
            { id: 'p1', name: 'Lemon balm' },
          ],
          units: [
            {
              id: 'u1',
              name: 'Tower',
              nutrient: 'any',
              levels: 1,
              slotsPerLevel: 4,
              slots: [
                { kind: 'entry', id: 'shiso' },
                { kind: 'entry', id: 'p1' },
                { kind: 'entry', id: 'missing' },
                { kind: 'catalog', id: 'basil' },
              ],
            },
          ],
        },
      }),
    )
    if (!parsed.ok) throw new Error('expected a good parse')
    const { plants, units } = parsed.data.hydroponics
    expect(plants.map((p) => [p.id, p.name])).toEqual([
      ['p1', 'Shiso'],
      ['p2', 'No id'],
      ['p3', 'Lemon balm'],
    ])
    expect(units[0].slots).toEqual([
      { kind: 'entry', id: 'p1' },
      { kind: 'entry', id: 'p3' },
      null,
      { kind: 'catalog', id: 'basil' },
    ])
  })

  it('reads the older two-unit shape inside a full backup too', () => {
    const parsed = parseBackup(
      v3Text({ hydroponics: { units: { low: [{ kind: 'catalog', id: 'mint' }], high: [] } } }),
    )
    expect(parsed.ok && parsed.data.hydroponics.units.map((u) => u.name)).toEqual([
      'Low nutrient unit',
      'High nutrient unit',
    ])
    expect(parsed.ok && parsed.data.hydroponics).toEqual(
      sanitizeHydroponics({ units: { low: [{ kind: 'catalog', id: 'mint' }], high: [] } }),
    )
  })

  describe('with Jerusalem artichoke chosen as a plant (now a perennial)', () => {
    const NOTE = { worked: 'Huge crop', change: 'Dig more in fall' }
    const data = {
      selectedPlantIds: ['tomato', 'jerusalem-artichoke'],
      notes: { '2026': { general: '', plants: { 'jerusalem-artichoke': NOTE } } },
    }

    it.each([3, 4])('moves it to the perennials in a version %i file (no perennials)', (version) => {
      const parsed = parseBackup(v3Text(data, { version }))
      if (!parsed.ok) throw new Error('expected a good parse')
      expect(parsed.data.selectedPlantIds).toEqual(['tomato'])
      expect(parsed.data.perennialIds).toEqual(['perennial-jerusalem-artichoke'])
      expect(parsed.data.notes).toEqual({
        '2026': { general: '', plants: { 'perennial-jerusalem-artichoke': NOTE } },
      })
    })

    it.each([5, 6])('moves it to the perennials in a version %i file', (version) => {
      const parsed = parseBackup(
        v3Text({ ...data, perennialIds: ['perennial-lilac'] }, { version }),
      )
      if (!parsed.ok) throw new Error('expected a good parse')
      expect(parsed.data.selectedPlantIds).toEqual(['tomato'])
      expect(parsed.data.perennialIds).toEqual(['perennial-lilac', 'perennial-jerusalem-artichoke'])
      expect(parsed.data.notes).toEqual({
        '2026': { general: '', plants: { 'perennial-jerusalem-artichoke': NOTE } },
      })
    })
  })
})

describe('parseBackup with older notes-only files', () => {
  const notesFile = (fields: Record<string, unknown>) =>
    JSON.stringify({ app: 'garden-planner', kind: 'notes', ...fields })

  it('reads a version 1 file as a backup with only year notes', () => {
    expect(parseBackup(notesFile({ version: 1, notes: NOTES }))).toEqual({
      ok: true,
      data: { ...emptyBackupData(), notes: NOTES },
    })
  })

  it('reads a version 2 file with its hydroponics notes and plants, and no units', () => {
    const hydroponics = { notes: 'Hi', plants: [{ id: 'p1', name: 'basil', notes: 'B' }] }
    expect(parseBackup(notesFile({ version: 2, notes: NOTES, hydroponics }))).toEqual({
      ok: true,
      data: {
        ...emptyBackupData(),
        notes: NOTES,
        hydroponics: { units: [], notes: 'Hi', plants: [{ id: 'p1', name: 'Basil', notes: 'B' }] },
      },
    })
  })

  it('passes on the notes parser’s errors', () => {
    expect(parseBackup(notesFile({ version: 3, notes: {} }))).toEqual({
      ok: false,
      error: BACKUP_ERRORS.newerVersion,
    })
    expect(parseBackup(notesFile({ version: 1 }))).toEqual({ ok: false, error: BACKUP_ERRORS.notBackup })
  })
})
