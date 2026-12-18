import { describe, expect, it } from 'vitest'
import {
  addEntry,
  catalogPlantForName,
  catalogPlantSummary,
  addHydroUnit,
  clearUnit,
  customEntries,
  defaultHydroponics,
  editHydroUnit,
  duplicateNameError,
  EMPTY_NAME_ERROR,
  hasHydroNotes,
  hydroNotesOf,
  hydroRestoreConflicts,
  hydroPlantById,
  MAX_PLANT_NAME_LENGTH,
  nextEntryId,
  normalizePlantName,
  removeEntry,
  removeHydroUnit,
  restoreHydroNotes,
  sanitizeHydroponics,
  setEntryNotes,
  setGeneralNotes,
  setSlot,
  slotFromValue,
  slotsHoldingEntry,
  slotValue,
  sortedEntries,
  type HydroponicsState,
  type HydroPlantEntry,
  type Slot,
} from './hydroponics'
import { emptySlots, plantedCount, unitMismatchNotes } from './hydroUnits'
import { MAX_NOTE_LENGTH } from './notes'

const catalog = (id: string): Slot => ({ kind: 'catalog', id })
const own = (id: string): Slot => ({ kind: 'entry', id })

/** The two 6×6 units every user had before units could be set up: u1 (low), u2 (high). */
const LOW = 'u1'
const HIGH = 'u2'
const SIZE = { levels: 6, slotsPerLevel: 6 }

/** A state with the two older units, both empty, as migrated from an older save. */
function twoUnits(): HydroponicsState {
  return sanitizeHydroponics({ units: { low: [], high: [] }, plants: [], notes: '' })
}

/** State with the two units after adding these names, failing the test if any add is refused. */
function withPlants(...names: string[]): HydroponicsState {
  let state = twoUnits()
  for (const name of names) {
    const result = addEntry(state, name)
    if (!result.ok) throw new Error(result.error)
    state = result.state
  }
  return state
}

describe('slotValue and slotFromValue', () => {
  it('round-trips each kind of slot', () => {
    for (const slot of [null, catalog('swiss-chard'), own('p12')]) {
      expect(slotFromValue(slotValue(slot))).toEqual(slot)
    }
    expect(slotValue(null)).toBe('')
    expect(slotValue(catalog('basil'))).toBe('catalog:basil')
    expect(slotValue(own('p3'))).toBe('entry:p3')
  })

  it('treats anything else as empty', () => {
    for (const value of ['', 'basil', 'catalog:', 'plant:basil', ':p1']) {
      expect(slotFromValue(value), value).toBeNull()
    }
  })
})

describe('catalog names', () => {
  it('matches catalog names ignoring case and extra spaces', () => {
    expect(catalogPlantForName('Basil')?.id).toBe('basil')
    expect(catalogPlantForName('  swiss   CHARD ')?.id).toBe('swiss-chard')
    expect(catalogPlantForName('Lemon balm')).toBeUndefined()
    expect(catalogPlantForName('')).toBeUndefined()
  })

  it('summarizes a catalog plant’s unit, EC and pH', () => {
    expect(catalogPlantSummary(hydroPlantById('lettuce')!)).toBe(
      'Low nutrient · EC 0.8–1.2 · pH 5.5–6.5',
    )
    expect(catalogPlantSummary(hydroPlantById('tomato')!)).toBe(
      'High nutrient · EC 2.0–3.5 · pH 5.5–6.5',
    )
  })

  it('normalizes typed names', () => {
    expect(normalizePlantName('  Thai   basil\t')).toBe('Thai basil')
  })
})

describe('addEntry', () => {
  it('adds a plant with empty notes and a new id', () => {
    const result = addEntry(defaultHydroponics(), 'Lemon balm')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.entry).toEqual({ id: 'p1', name: 'Lemon balm', notes: '' })
    expect(result.state.plants).toEqual([result.entry])
  })

  it('uses the catalog’s spelling for a catalog name', () => {
    const result = addEntry(defaultHydroponics(), '  bok   CHOY ')
    expect(result.ok && result.entry.name).toBe('Bok choy')
  })

  it('refuses an empty name', () => {
    expect(addEntry(defaultHydroponics(), '   ')).toEqual({ ok: false, error: EMPTY_NAME_ERROR })
    expect(EMPTY_NAME_ERROR).toBe('Enter a plant name.')
  })

  it('refuses a name already in the list, ignoring case and spaces', () => {
    const state = withPlants('Basil', 'Lemon balm')
    expect(addEntry(state, 'basil')).toEqual({ ok: false, error: duplicateNameError('Basil') })
    expect(addEntry(state, ' LEMON  balm ')).toEqual({
      ok: false,
      error: 'Lemon balm is already in your list.',
    })
  })

  it('cuts very long names', () => {
    const result = addEntry(defaultHydroponics(), 'x'.repeat(200))
    expect(result.ok && result.entry.name).toHaveLength(MAX_PLANT_NAME_LENGTH)
  })

  it('does not change the state passed in', () => {
    const state = defaultHydroponics()
    addEntry(state, 'Basil')
    expect(state.plants).toEqual([])
  })
})

describe('nextEntryId', () => {
  it('is one more than the highest id', () => {
    expect(nextEntryId([])).toBe('p1')
    const entries: HydroPlantEntry[] = [
      { id: 'p2', name: 'A', notes: '' },
      { id: 'p9', name: 'B', notes: '' },
    ]
    expect(nextEntryId(entries)).toBe('p10')
  })
})

describe('removeEntry', () => {
  it('keeps the general notes', () => {
    const state = setGeneralNotes(withPlants('Lemon balm'), 'Switched nutrient brand in May.')
    expect(removeEntry(state, 'p1').notes).toBe('Switched nutrient brand in May.')
  })

  it('removes the entry and empties the slots holding it', () => {
    let state = withPlants('Lemon balm', 'Thai basil')
    state = setSlot(state, LOW, 0, own('p1'))
    state = setSlot(state, HIGH, 35, own('p1'))
    state = setSlot(state, LOW, 1, own('p2'))
    state = setSlot(state, LOW, 2, catalog('basil'))
    const after = removeEntry(state, 'p1')
    expect(after.plants.map((e) => e.name)).toEqual(['Thai basil'])
    expect(after.units[0].slots[0]).toBeNull()
    expect(after.units[1].slots[35]).toBeNull()
    expect(after.units[0].slots[1]).toEqual(own('p2'))
    expect(after.units[0].slots[2]).toEqual(catalog('basil'))
  })

  it('leaves catalog slots alone when a catalog-linked entry is removed', () => {
    let state = withPlants('Basil')
    state = setSlot(state, LOW, 0, catalog('basil'))
    const after = removeEntry(state, 'p1')
    expect(after.plants).toEqual([])
    expect(after.units[0].slots[0]).toEqual(catalog('basil'))
  })

  it('reuses no stale slot when a later plant gets a removed plant’s id', () => {
    let state = withPlants('Lemon balm')
    state = setSlot(state, LOW, 0, own('p1'))
    state = removeEntry(state, 'p1')
    const result = addEntry(state, 'Shiso')
    expect(result.ok && result.entry.id).toBe('p1')
    expect(result.ok && result.state.units[0].slots[0]).toBeNull()
  })
})

describe('slotsHoldingEntry', () => {
  it('counts the slots in both units holding a plant', () => {
    let state = withPlants('Lemon balm', 'Shiso')
    expect(slotsHoldingEntry(state, 'p1')).toBe(0)
    state = setSlot(state, LOW, 0, own('p1'))
    state = setSlot(state, HIGH, 4, own('p1'))
    state = setSlot(state, HIGH, 5, own('p2'))
    state = setSlot(state, HIGH, 6, catalog('basil'))
    expect(slotsHoldingEntry(state, 'p1')).toBe(2)
    expect(slotsHoldingEntry(state, 'p2')).toBe(1)
    expect(slotsHoldingEntry(state, 'basil')).toBe(0)
  })
})

describe('setGeneralNotes', () => {
  it('keeps general notes as typed, cut at the maximum length', () => {
    const state = withPlants('Basil')
    const after = setGeneralNotes(state, ' Pump\nreplaced ')
    expect(after.notes).toBe(' Pump\nreplaced ')
    expect(after.plants).toEqual(state.plants)
    expect(setGeneralNotes(state, 'x'.repeat(MAX_NOTE_LENGTH + 1)).notes).toHaveLength(MAX_NOTE_LENGTH)
    expect(defaultHydroponics().notes).toBe('')
  })

  it('is kept when plants are added or removed', () => {
    let state = setGeneralNotes(withPlants('Basil'), 'Keep me')
    state = removeEntry(state, 'p1')
    const added = addEntry(state, 'Shiso')
    expect(state.notes).toBe('Keep me')
    expect(added.ok && added.state.notes).toBe('Keep me')
  })
})

describe('setEntryNotes', () => {
  it('keeps the notes as typed, including spaces and line breaks', () => {
    const state = setEntryNotes(withPlants('Basil'), 'p1', '  Loved\nthe light ')
    expect(state.plants[0].notes).toBe('  Loved\nthe light ')
  })

  it('cuts notes at the maximum length and ignores unknown ids', () => {
    const state = withPlants('Basil')
    expect(setEntryNotes(state, 'p1', 'x'.repeat(MAX_NOTE_LENGTH + 5)).plants[0].notes).toHaveLength(
      MAX_NOTE_LENGTH,
    )
    expect(setEntryNotes(state, 'p9', 'Hi').plants).toEqual(state.plants)
  })
})

describe('sortedEntries and customEntries', () => {
  it('sorts by name and keeps only non-catalog plants for customEntries', () => {
    const state = withPlants('thai basil', 'Basil', 'Anise hyssop')
    expect(sortedEntries(state.plants).map((e) => e.name)).toEqual([
      'Anise hyssop',
      'Basil',
      'thai basil',
    ])
    expect(customEntries(state.plants).map((e) => e.name)).toEqual(['Anise hyssop', 'thai basil'])
  })
})

describe('sanitizeHydroponics', () => {
  it('falls back to empty for missing or invalid data', () => {
    for (const raw of [undefined, null, 'x', 3, [], { units: 'x', plants: 'y' }]) {
      expect(sanitizeHydroponics(raw)).toEqual(defaultHydroponics())
    }
  })

  it('keeps valid data unchanged', () => {
    let state = setGeneralNotes(withPlants('Basil', 'Lemon balm'), 'Lights on 14 hours.')
    state = setEntryNotes(state, 'p2', 'Grew fast.')
    state = setSlot(state, LOW, 3, catalog('basil'))
    state = setSlot(state, HIGH, 20, own('p2'))
    expect(sanitizeHydroponics(JSON.parse(JSON.stringify(state)))).toEqual(state)
  })

  it('drops bad entries, duplicate ids and duplicate names (first wins)', () => {
    const result = sanitizeHydroponics({
      plants: [
        { id: 'p1', name: 'Lemon balm', notes: 'A' },
        { id: 'p1', name: 'Shiso', notes: '' },
        { id: 'p2', name: 'lemon BALM', notes: '' },
        { id: 'p3', name: '   ', notes: '' },
        { id: 'bad id', name: 'Mizuna', notes: '' },
        { id: 'p4', name: 42 },
        'nope',
        { id: 'p5', name: '  basil ', notes: 7 },
      ],
    })
    expect(result.plants).toEqual([
      { id: 'p1', name: 'Lemon balm', notes: 'A' },
      { id: 'p5', name: 'Basil', notes: '' },
    ])
  })

  it('cuts overlong names and notes', () => {
    const result = sanitizeHydroponics({
      notes: 'z'.repeat(MAX_NOTE_LENGTH + 3),
      plants: [{ id: 'p1', name: 'y'.repeat(100), notes: 'x'.repeat(MAX_NOTE_LENGTH + 1) }],
    })
    expect(result.plants[0].name).toHaveLength(MAX_PLANT_NAME_LENGTH)
    expect(result.plants[0].notes).toHaveLength(MAX_NOTE_LENGTH)
    expect(result.notes).toHaveLength(MAX_NOTE_LENGTH)
  })

  it('turns an older save’s two units into a list, 36 slots each, emptying bad ones', () => {
    const result = sanitizeHydroponics({
      plants: [
        { id: 'p1', name: 'Lemon balm', notes: '' },
        { id: 'p2', name: 'Basil', notes: '' },
      ],
      units: {
        low: [
          { kind: 'catalog', id: 'lettuce' },
          { kind: 'catalog', id: 'not-a-plant' },
          { kind: 'entry', id: 'p1' },
          // A missing entry, then a catalog-named entry (which becomes the catalog plant).
          { kind: 'entry', id: 'p9' },
          { kind: 'entry', id: 'p2' },
          'lettuce',
          { kind: 'other', id: 'lettuce' },
          null,
        ],
        high: Array.from({ length: 50 }, () => ({ kind: 'catalog', id: 'tomato' })),
      },
    })
    expect(result.units[0].slots).toHaveLength(36)
    expect(result.units[0].slots.slice(0, 8)).toEqual([
      catalog('lettuce'),
      null,
      own('p1'),
      null,
      catalog('basil'),
      null,
      null,
      null,
    ])
    expect(result.units[1].slots).toHaveLength(36)
    expect(plantedCount(result.units[1].slots)).toBe(36)
  })

  it('turns a slot holding a plant that has since joined the catalog into the catalog plant', () => {
    // Saved before Peas was in the catalog, as the user's own plant.
    const low = [null, { kind: 'entry', id: 'p1' }]
    const high = [{ kind: 'entry', id: 'p1' }, { kind: 'entry', id: 'p2' }]
    const result = sanitizeHydroponics({
      plants: [
        { id: 'p1', name: 'peas', notes: 'Sweet.' },
        { id: 'p2', name: 'Lemon balm', notes: '' },
      ],
      units: { low, high },
    })
    expect(result.plants[0]).toEqual({ id: 'p1', name: 'Peas', notes: 'Sweet.' })
    expect(result.units[0].slots[1]).toEqual(catalog('pea'))
    expect(result.units[1].slots.slice(0, 2)).toEqual([catalog('pea'), own('p2')])
    // Peas is a low-unit plant, so the one in the high unit now gets a note.
    expect(unitMismatchNotes(result.units[1]).map((n) => n.text)).toEqual([
      'Peas (level 1, slot 1) is usually grown in a low nutrient unit.',
    ])
  })

  it('keeps one unit when the other is invalid', () => {
    const result = sanitizeHydroponics({ units: { low: [{ kind: 'catalog', id: 'kale' }], high: 'x' } })
    expect(result.units[0].slots[0]).toEqual(catalog('kale'))
    expect(result.units[1].slots).toEqual(emptySlots(SIZE))
  })
})

describe('hydroponics notes in backups', () => {
  const entry = (id: string, name: string, notes = ''): HydroPlantEntry => ({ id, name, notes })

  it('picks the general notes and plants, and knows when there are any', () => {
    const state = setSlot(setGeneralNotes(withPlants('Basil'), 'Hi'), LOW, 0, catalog('basil'))
    expect(hydroNotesOf(state)).toEqual({ notes: 'Hi', plants: state.plants })
    expect(hasHydroNotes(hydroNotesOf(defaultHydroponics()))).toBe(false)
    expect(hasHydroNotes({ notes: '  \n', plants: [] })).toBe(false)
    expect(hasHydroNotes({ notes: 'x', plants: [] })).toBe(true)
    // A plant counts even without notes: the list itself is the user's record.
    expect(hasHydroNotes({ notes: '', plants: [entry('p1', 'Basil')] })).toBe(true)
  })

  it('finds conflicts only where different, non-blank text would be replaced', () => {
    let current = setGeneralNotes(withPlants('Basil', 'Lemon balm'), 'Mine')
    current = setEntryNotes(current, 'p1', 'Basil here')
    expect(hydroRestoreConflicts(current, { notes: 'Theirs', plants: [] })).toBe(true)
    expect(hydroRestoreConflicts(current, { notes: 'Mine', plants: [] })).toBe(false)
    expect(hydroRestoreConflicts(current, { notes: ' ', plants: [] })).toBe(false)
    expect(hydroRestoreConflicts(current, { notes: '', plants: [entry('p9', 'BASIL', 'Other')] })).toBe(true)
    expect(hydroRestoreConflicts(current, { notes: '', plants: [entry('p9', 'basil', 'Basil here')] })).toBe(false)
    // Lemon balm has no notes here, so filling them replaces nothing.
    expect(hydroRestoreConflicts(current, { notes: '', plants: [entry('p9', 'Lemon balm', 'New')] })).toBe(false)
    expect(hydroRestoreConflicts(current, { notes: '', plants: [entry('p9', 'Shiso', 'New')] })).toBe(false)
    expect(hydroRestoreConflicts(defaultHydroponics(), { notes: 'x', plants: [entry('p1', 'Basil', 'y')] })).toBe(false)
  })

  it('merges plants by name, keeping ids and slots, and replaces notes with non-blank backup text', () => {
    let current = setGeneralNotes(withPlants('Lemon balm', 'Basil', 'Mint'), 'Mine')
    current = setEntryNotes(current, 'p1', 'Balm here')
    current = setEntryNotes(current, 'p3', 'Mint here')
    current = setSlot(current, LOW, 0, own('p1'))
    current = setSlot(current, HIGH, 5, catalog('basil'))
    const result = restoreHydroNotes(current, {
      notes: 'Theirs',
      plants: [
        entry('p7', 'LEMON BALM', 'Balm there'),
        entry('p8', 'basil', 'Basil there'),
        entry('p9', 'Mint', '  '),
        entry('p1', 'Shiso', 'Shiso there'),
        entry('p2', 'peas', ''),
      ],
    })
    expect(result.notes).toBe('Theirs')
    expect(result.plants).toEqual([
      entry('p1', 'Lemon balm', 'Balm there'),
      entry('p2', 'Basil', 'Basil there'),
      // Blank backup notes don't erase notes here.
      entry('p3', 'Mint', 'Mint here'),
      // New plants get new ids here, whatever their ids in the backup.
      entry('p4', 'Shiso', 'Shiso there'),
      entry('p5', 'Peas', ''),
    ])
    expect(result.units).toEqual(current.units)
  })

  it('keeps the general notes when the backup’s are blank, and plants only here', () => {
    const current = setGeneralNotes(withPlants('Basil'), 'Mine')
    const result = restoreHydroNotes(current, { notes: '', plants: [] })
    expect(result).toEqual(current)
  })

  it('restores into an empty state', () => {
    const result = restoreHydroNotes(defaultHydroponics(), {
      notes: 'Theirs',
      plants: [entry('p3', 'Basil', 'B'), entry('p4', 'Shiso', '')],
    })
    expect(result.notes).toBe('Theirs')
    expect(result.plants).toEqual([entry('p1', 'Basil', 'B'), entry('p2', 'Shiso', '')])
    expect(result.units).toEqual([])
  })
})

describe('units in the hydroponics state', () => {
  const settings = { name: 'Kitchen tower', nutrient: 'any', levels: 3, slotsPerLevel: 4 } as const

  it('starts a new user with no units', () => {
    expect(defaultHydroponics().units).toEqual([])
    expect(sanitizeHydroponics(undefined).units).toEqual([])
  })

  it('migrates an older save to the same two units, every slot in place', () => {
    const low = Array.from({ length: 36 }, (_, i) => (i % 5 === 0 ? catalog('lettuce') : null))
    const high = Array.from({ length: 36 }, (_, i) => (i === 35 ? own('p1') : null))
    const result = sanitizeHydroponics({
      units: { low, high },
      plants: [{ id: 'p1', name: 'Lemon balm', notes: '' }],
      notes: '',
    })
    expect(result.units.map(({ slots: _slots, ...rest }) => rest)).toEqual([
      { id: 'u1', name: 'Low nutrient unit', nutrient: 'low', levels: 6, slotsPerLevel: 6 },
      { id: 'u2', name: 'High nutrient unit', nutrient: 'high', levels: 6, slotsPerLevel: 6 },
    ])
    expect(result.units[0].slots).toEqual(low)
    expect(result.units[1].slots).toEqual(high)
    // Saved again, it loads the same.
    expect(sanitizeHydroponics(JSON.parse(JSON.stringify(result)))).toEqual(result)
  })

  it('adds, edits and removes units, leaving plants and notes alone', () => {
    const start = setGeneralNotes(withPlants('Basil'), 'Keep me')
    const added = addHydroUnit(start, settings)
    expect(added.unit.id).toBe('u3')
    expect(added.state.units.map((u) => u.name)).toEqual([
      'Low nutrient unit',
      'High nutrient unit',
      'Kitchen tower',
    ])
    expect(added.state.units[2].slots).toEqual(emptySlots(settings))

    let state = setSlot(added.state, 'u3', 0, catalog('basil'))
    state = editHydroUnit(state, 'u3', { ...settings, name: 'Tower', levels: 4 })
    expect(state.units[2]).toMatchObject({ name: 'Tower', levels: 4 })
    expect(state.units[2].slots[0]).toEqual(catalog('basil'))

    state = removeHydroUnit(state, LOW)
    expect(state.units.map((u) => u.id)).toEqual([HIGH, 'u3'])
    expect(state.plants).toEqual(start.plants)
    expect(state.notes).toBe('Keep me')
  })
})

describe('setSlot and clearUnit', () => {
  it('sets one slot of one unit without changing the original', () => {
    const before = twoUnits()
    const after = setSlot(before, LOW, 7, catalog('lettuce'))
    expect(after.units[0].slots[7]).toEqual(catalog('lettuce'))
    expect(plantedCount(after.units[1].slots)).toBe(0)
    expect(before.units[0].slots[7]).toBeNull()
    expect(setSlot(before, 'u9', 0, catalog('basil'))).toEqual(before)
  })

  it('empties one unit, leaving the other unit, the plant list and notes alone', () => {
    let state = setGeneralNotes(withPlants('Lemon balm'), 'Keep me')
    state = setSlot(state, LOW, 0, catalog('basil'))
    state = setSlot(state, LOW, 35, own('p1'))
    state = setSlot(state, HIGH, 3, catalog('tomato'))
    const after = clearUnit(state, LOW)
    expect(after.units[0].slots).toEqual(emptySlots(SIZE))
    expect(after.units[1]).toEqual(state.units[1])
    expect(after.plants).toEqual(state.plants)
    expect(after.notes).toBe('Keep me')
    expect(plantedCount(state.units[0].slots)).toBe(2)
  })
})
