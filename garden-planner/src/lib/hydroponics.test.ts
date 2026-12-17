import { describe, expect, it } from 'vitest'
import {
  addEntry,
  catalogPlantForName,
  catalogPlantSummary,
  clearedUnitMessage,
  clearUnit,
  clearUnitQuestion,
  customEntries,
  defaultHydroponics,
  duplicateNameError,
  EMPTY_NAME_ERROR,
  emptyUnit,
  hasHydroNotes,
  hydroNotesOf,
  hydroRestoreConflicts,
  hydroPlantById,
  levelsTopDown,
  MAX_PLANT_NAME_LENGTH,
  nextEntryId,
  normalizePlantName,
  plantedCount,
  plantedCountText,
  removeEntry,
  restoreHydroNotes,
  sanitizeHydroponics,
  setEntryNotes,
  setGeneralNotes,
  setSlot,
  SLOT_COUNT,
  slotFromValue,
  slotIndex,
  slotNumbers,
  slotPosition,
  slotsHoldingEntry,
  slotValue,
  sortedEntries,
  mismatchAnnouncement,
  unitMismatchNotes,
  type HydroponicsState,
  type HydroPlantEntry,
  type Slot,
} from './hydroponics'
import { MAX_NOTE_LENGTH } from './notes'

const catalog = (id: string): Slot => ({ kind: 'catalog', id })
const noteTexts = (unit: 'low' | 'high', slots: readonly Slot[]) =>
  unitMismatchNotes(unit, slots).map((n) => n.text)
const own = (id: string): Slot => ({ kind: 'entry', id })

/** State after adding these names, failing the test if any add is refused. */
function withPlants(...names: string[]): HydroponicsState {
  let state = defaultHydroponics()
  for (const name of names) {
    const result = addEntry(state, name)
    if (!result.ok) throw new Error(result.error)
    state = result.state
  }
  return state
}

describe('slot positions', () => {
  it('numbers slots from the bottom-left: level 1 slot 1 is 0, level 6 slot 6 is 35', () => {
    expect(SLOT_COUNT).toBe(36)
    expect(slotIndex(1, 1)).toBe(0)
    expect(slotIndex(1, 6)).toBe(5)
    expect(slotIndex(2, 1)).toBe(6)
    expect(slotIndex(6, 6)).toBe(35)
  })

  it('round-trips every index through slotPosition', () => {
    for (let i = 0; i < SLOT_COUNT; i++) {
      const { level, slot } = slotPosition(i)
      expect(slotIndex(level, slot)).toBe(i)
    }
    expect(slotPosition(14)).toEqual({ level: 3, slot: 3 })
  })

  it('lists levels top to bottom and slots left to right', () => {
    expect(levelsTopDown()).toEqual([6, 5, 4, 3, 2, 1])
    expect(slotNumbers()).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('starts with two empty units and no plants', () => {
    const state = defaultHydroponics()
    expect(state.units.low).toEqual(emptyUnit())
    expect(state.units.high).toHaveLength(SLOT_COUNT)
    expect(state.units.high.every((s) => s === null)).toBe(true)
    expect(state.plants).toEqual([])
  })
})

describe('setSlot and plantedCount', () => {
  it('sets one slot of one unit without changing the original', () => {
    const before = defaultHydroponics()
    const after = setSlot(before, 'low', 7, catalog('lettuce'))
    expect(after.units.low[7]).toEqual(catalog('lettuce'))
    expect(plantedCount(after.units.low)).toBe(1)
    expect(plantedCount(after.units.high)).toBe(0)
    expect(before.units.low[7]).toBeNull()
  })

  it('empties a slot', () => {
    const state = setSlot(setSlot(defaultHydroponics(), 'high', 0, catalog('tomato')), 'high', 0, null)
    expect(plantedCount(state.units.high)).toBe(0)
  })

  it('ignores indexes out of range', () => {
    const state = defaultHydroponics()
    expect(setSlot(state, 'low', -1, catalog('basil'))).toBe(state)
    expect(setSlot(state, 'low', SLOT_COUNT, catalog('basil'))).toBe(state)
    expect(setSlot(state, 'low', 1.5, catalog('basil'))).toBe(state)
  })

  it('describes the count', () => {
    expect(plantedCountText(12)).toBe('12 of 36 slots planted')
    expect(plantedCountText(0)).toBe('0 of 36 slots planted')
    expect(plantedCountText(36)).toBe('36 of 36 slots planted')
  })
})

describe('clearUnit', () => {
  it('empties one unit, leaving the other unit, the plant list and notes alone', () => {
    let state = setGeneralNotes(withPlants('Lemon balm'), 'Keep me')
    state = setEntryNotes(state, 'p1', 'Mine too')
    state = setSlot(state, 'low', 0, catalog('basil'))
    state = setSlot(state, 'low', 35, own('p1'))
    state = setSlot(state, 'high', 3, catalog('tomato'))
    const after = clearUnit(state, 'low')
    expect(after.units.low).toEqual(emptyUnit())
    expect(after.units.high).toEqual(state.units.high)
    expect(after.plants).toEqual(state.plants)
    expect(after.notes).toBe('Keep me')
    // The state passed in is unchanged.
    expect(plantedCount(state.units.low)).toBe(2)
  })

  it('leaves an empty unit empty', () => {
    expect(clearUnit(defaultHydroponics(), 'high')).toEqual(defaultHydroponics())
  })

  it('asks and confirms in words', () => {
    expect(clearUnitQuestion('low', 12)).toBe('Clear all 12 planted slots in the low nutrient unit?')
    expect(clearUnitQuestion('high', 36)).toBe('Clear all 36 planted slots in the high nutrient unit?')
    expect(clearUnitQuestion('high', 1)).toBe('Clear the 1 planted slot in the high nutrient unit?')
    expect(clearedUnitMessage('low')).toBe('Cleared the low nutrient unit.')
    expect(clearedUnitMessage('high')).toBe('Cleared the high nutrient unit.')
  })
})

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

describe('unitMismatchNotes', () => {
  it('is empty when every plant is in its guide unit, or the unit is empty', () => {
    const low = setSlot(defaultHydroponics(), 'low', 0, catalog('lettuce')).units.low
    expect(noteTexts('low', low)).toEqual([])
    expect(noteTexts('high', emptyUnit())).toEqual([])
  })

  it('notes a catalog plant in the other unit, with its position', () => {
    const low = setSlot(defaultHydroponics(), 'low', slotIndex(2, 3), catalog('tomato')).units.low
    expect(noteTexts('low', low)).toEqual([
      'Tomato (level 2, slot 3) is usually grown in the high nutrient unit.',
    ])
    const high = setSlot(defaultHydroponics(), 'high', slotIndex(6, 1), catalog('basil')).units.high
    expect(noteTexts('high', high)).toEqual([
      'Basil (level 6, slot 1) is usually grown in the low nutrient unit.',
    ])
  })

  it('gives one note per plant, positions top level first, plants by name', () => {
    let state = defaultHydroponics()
    state = setSlot(state, 'low', slotIndex(1, 4), catalog('tomato'))
    state = setSlot(state, 'low', slotIndex(5, 2), catalog('tomato'))
    state = setSlot(state, 'low', slotIndex(5, 1), catalog('tomato'))
    state = setSlot(state, 'low', slotIndex(3, 3), catalog('cucumber'))
    state = setSlot(state, 'low', slotIndex(4, 4), catalog('lettuce'))
    expect(noteTexts('low', state.units.low)).toEqual([
      'Cucumber (level 3, slot 3) is usually grown in the high nutrient unit.',
      'Tomato (level 5, slot 1; level 5, slot 2; level 1, slot 4) is usually grown in the high nutrient unit.',
    ])
  })

  it('ignores the user’s own plants and unknown ids', () => {
    let state = withPlants('Lemon balm')
    state = setSlot(state, 'high', 0, own('p1'))
    state = setSlot(state, 'high', 1, catalog('not-a-plant'))
    expect(noteTexts('high', state.units.high)).toEqual([])
  })
})

describe('unitMismatchNotes keys', () => {
  it('keys each note by its plant id', () => {
    let state = setSlot(defaultHydroponics(), 'low', 0, catalog('tomato'))
    state = setSlot(state, 'low', 1, catalog('tomato'))
    state = setSlot(state, 'low', 2, catalog('pepper'))
    expect(unitMismatchNotes('low', state.units.low).map((n) => n.plantId)).toEqual([
      'pepper',
      'tomato',
    ])
  })
})

describe('mismatchAnnouncement', () => {
  const lowWith = (...entries: [number, Slot][]) => {
    let state = defaultHydroponics()
    for (const [index, slot] of entries) state = setSlot(state, 'low', index, slot)
    return state.units.low
  }

  it('announces a plant going into the other unit for the first time', () => {
    expect(mismatchAnnouncement('low', emptyUnit(), 3, catalog('tomato'))).toBe(
      'Tomato is usually grown in the high nutrient unit.',
    )
    expect(mismatchAnnouncement('high', emptyUnit(), 0, catalog('pea'))).toBe(
      'Peas is usually grown in the low nutrient unit.',
    )
  })

  it('stays quiet when the plant is already elsewhere in this unit', () => {
    expect(mismatchAnnouncement('low', lowWith([0, catalog('tomato')]), 5, catalog('tomato'))).toBeUndefined()
  })

  it('announces again when the plant replaces itself in its only slot (re-chosen)', () => {
    // The slot being set doesn't count as "already there".
    expect(mismatchAnnouncement('low', lowWith([5, catalog('tomato')]), 5, catalog('tomato'))).toBe(
      'Tomato is usually grown in the high nutrient unit.',
    )
  })

  it('stays quiet for plants in their own unit, own plants and emptying a slot', () => {
    expect(mismatchAnnouncement('low', emptyUnit(), 0, catalog('lettuce'))).toBeUndefined()
    expect(mismatchAnnouncement('low', emptyUnit(), 0, own('p1'))).toBeUndefined()
    expect(mismatchAnnouncement('low', lowWith([0, catalog('tomato')]), 0, null)).toBeUndefined()
    expect(mismatchAnnouncement('low', emptyUnit(), 0, catalog('not-a-plant'))).toBeUndefined()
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
      'Low nutrient unit · EC 0.8–1.2 · pH 5.5–6.5',
    )
    expect(catalogPlantSummary(hydroPlantById('tomato')!)).toBe(
      'High nutrient unit · EC 2.0–3.5 · pH 5.5–6.5',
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
    state = setSlot(state, 'low', 0, own('p1'))
    state = setSlot(state, 'high', 35, own('p1'))
    state = setSlot(state, 'low', 1, own('p2'))
    state = setSlot(state, 'low', 2, catalog('basil'))
    const after = removeEntry(state, 'p1')
    expect(after.plants.map((e) => e.name)).toEqual(['Thai basil'])
    expect(after.units.low[0]).toBeNull()
    expect(after.units.high[35]).toBeNull()
    expect(after.units.low[1]).toEqual(own('p2'))
    expect(after.units.low[2]).toEqual(catalog('basil'))
  })

  it('leaves catalog slots alone when a catalog-linked entry is removed', () => {
    let state = withPlants('Basil')
    state = setSlot(state, 'low', 0, catalog('basil'))
    const after = removeEntry(state, 'p1')
    expect(after.plants).toEqual([])
    expect(after.units.low[0]).toEqual(catalog('basil'))
  })

  it('reuses no stale slot when a later plant gets a removed plant’s id', () => {
    let state = withPlants('Lemon balm')
    state = setSlot(state, 'low', 0, own('p1'))
    state = removeEntry(state, 'p1')
    const result = addEntry(state, 'Shiso')
    expect(result.ok && result.entry.id).toBe('p1')
    expect(result.ok && result.state.units.low[0]).toBeNull()
  })
})

describe('slotsHoldingEntry', () => {
  it('counts the slots in both units holding a plant', () => {
    let state = withPlants('Lemon balm', 'Shiso')
    expect(slotsHoldingEntry(state, 'p1')).toBe(0)
    state = setSlot(state, 'low', 0, own('p1'))
    state = setSlot(state, 'high', 4, own('p1'))
    state = setSlot(state, 'high', 5, own('p2'))
    state = setSlot(state, 'high', 6, catalog('basil'))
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
    state = setSlot(state, 'low', 3, catalog('basil'))
    state = setSlot(state, 'high', 20, own('p2'))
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

  it('always gives 36 slots per unit, emptying bad ones', () => {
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
    expect(result.units.low).toHaveLength(SLOT_COUNT)
    expect(result.units.low.slice(0, 8)).toEqual([
      catalog('lettuce'),
      null,
      own('p1'),
      null,
      catalog('basil'),
      null,
      null,
      null,
    ])
    expect(result.units.high).toHaveLength(SLOT_COUNT)
    expect(plantedCount(result.units.high)).toBe(SLOT_COUNT)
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
    expect(result.units.low[1]).toEqual(catalog('pea'))
    expect(result.units.high.slice(0, 2)).toEqual([catalog('pea'), own('p2')])
    // Peas is a low-unit plant, so the one in the high unit now gets a note.
    expect(noteTexts('high', result.units.high)).toEqual([
      'Peas (level 1, slot 1) is usually grown in the low nutrient unit.',
    ])
  })

  it('keeps one unit when the other is invalid', () => {
    const result = sanitizeHydroponics({ units: { low: [{ kind: 'catalog', id: 'kale' }], high: 'x' } })
    expect(result.units.low[0]).toEqual(catalog('kale'))
    expect(result.units.high).toEqual(emptyUnit())
  })
})

describe('hydroponics notes in backups', () => {
  const entry = (id: string, name: string, notes = ''): HydroPlantEntry => ({ id, name, notes })

  it('picks the general notes and plants, and knows when there are any', () => {
    const state = setSlot(setGeneralNotes(withPlants('Basil'), 'Hi'), 'low', 0, catalog('basil'))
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
    current = setSlot(current, 'low', 0, own('p1'))
    current = setSlot(current, 'high', 5, catalog('basil'))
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
    expect(plantedCount(result.units.low) + plantedCount(result.units.high)).toBe(0)
  })
})
