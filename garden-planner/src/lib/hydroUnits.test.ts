import { describe, expect, it } from 'vitest'
import {
  addUnit,
  checkUnitFields,
  clearedUnitMessage,
  clearUnitQuestion,
  clearUnitSlots,
  droppedByResize,
  droppedSlotsQuestion,
  duplicateUnitNameError,
  editUnit,
  EMPTY_UNIT_NAME_ERROR,
  emptySlots,
  LEVELS_ERROR,
  levelsTopDown,
  MAX_LEVELS,
  MAX_SLOTS_PER_LEVEL,
  MAX_UNIT_NAME_LENGTH,
  mismatchAnnouncement,
  nextUnitId,
  normalizeUnitName,
  plantedCount,
  plantedCountText,
  removeUnit,
  removeUnitQuestion,
  resizeSlots,
  sanitizeUnits,
  setUnitSlot,
  slotCount,
  slotIndex,
  slotNumbers,
  slotPosition,
  SLOTS_PER_LEVEL_ERROR,
  unitFieldsOf,
  unitMismatchNotes,
  unitToggleId,
  usesColumnLabels,
  type GrowUnit,
  type Slot,
  type UnitFields,
  type UnitNutrient,
} from './hydroUnits'

const catalog = (id: string): Slot => ({ kind: 'catalog', id })
const own = (id: string): Slot => ({ kind: 'entry', id })

function unit(
  id: string,
  name: string,
  nutrient: UnitNutrient = 'any',
  levels = 6,
  slotsPerLevel = 6,
): GrowUnit {
  return { id, name, nutrient, levels, slotsPerLevel, slots: emptySlots({ levels, slotsPerLevel }) }
}

/** A unit with these slots (index → slot) filled. */
function planted(base: GrowUnit, entries: [number, Slot][]): GrowUnit {
  const slots = [...base.slots]
  for (const [index, slot] of entries) slots[index] = slot
  return { ...base, slots }
}

const SIX = { levels: 6, slotsPerLevel: 6 }

describe('slot positions', () => {
  it('numbers a 6×6 unit from the bottom-left: level 1 slot 1 is 0, level 6 slot 6 is 35', () => {
    expect(slotCount(SIX)).toBe(36)
    expect(slotIndex(SIX, 1, 1)).toBe(0)
    expect(slotIndex(SIX, 1, 6)).toBe(5)
    expect(slotIndex(SIX, 2, 1)).toBe(6)
    expect(slotIndex(SIX, 6, 6)).toBe(35)
    expect(slotPosition(SIX, 14)).toEqual({ level: 3, slot: 3 })
  })

  it('round-trips every index of other sizes, including 1×1 and 12×12', () => {
    for (const size of [
      { levels: 1, slotsPerLevel: 1 },
      { levels: 3, slotsPerLevel: 8 },
      { levels: 12, slotsPerLevel: 12 },
      { levels: 5, slotsPerLevel: 2 },
    ]) {
      for (let i = 0; i < slotCount(size); i++) {
        const { level, slot } = slotPosition(size, i)
        expect(slotIndex(size, level, slot)).toBe(i)
        expect(level).toBeLessThanOrEqual(size.levels)
        expect(slot).toBeLessThanOrEqual(size.slotsPerLevel)
      }
    }
    expect(slotPosition({ levels: 3, slotsPerLevel: 8 }, 9)).toEqual({ level: 2, slot: 2 })
  })

  it('lists levels top to bottom and slots left to right', () => {
    expect(levelsTopDown(SIX)).toEqual([6, 5, 4, 3, 2, 1])
    expect(slotNumbers(SIX)).toEqual([1, 2, 3, 4, 5, 6])
    expect(levelsTopDown({ levels: 2, slotsPerLevel: 9 })).toEqual([2, 1])
    expect(slotNumbers({ levels: 2, slotsPerLevel: 9 })).toHaveLength(9)
  })

  it('uses column labels for up to 6 slots per level', () => {
    expect(usesColumnLabels({ levels: 12, slotsPerLevel: 1 })).toBe(true)
    expect(usesColumnLabels(SIX)).toBe(true)
    expect(usesColumnLabels({ levels: 1, slotsPerLevel: 7 })).toBe(false)
    expect(usesColumnLabels({ levels: 1, slotsPerLevel: 12 })).toBe(false)
  })

  it('names the toggle by the unit id', () => {
    expect(unitToggleId('u3')).toBe('hydro-unit-u3-toggle')
  })
})

describe('counts and questions', () => {
  const tower = planted(unit('u1', 'Kitchen tower', 'any', 3, 4), [
    [0, catalog('basil')],
    [5, own('p1')],
  ])

  it('counts planted slots out of the unit’s size', () => {
    expect(plantedCount(tower.slots)).toBe(2)
    expect(plantedCountText(tower)).toBe('2 of 12 slots planted')
    expect(plantedCountText(unit('u2', 'Low nutrient unit'))).toBe('0 of 36 slots planted')
  })

  it('asks before clearing or removing, naming the unit as typed', () => {
    expect(clearUnitQuestion(tower)).toBe('Clear all 2 planted slots in Kitchen tower?')
    expect(clearUnitQuestion(planted(tower, [[0, null]]))).toBe(
      'Clear the 1 planted slot in Kitchen tower?',
    )
    expect(clearedUnitMessage('Kitchen tower')).toBe('Cleared Kitchen tower.')
    expect(removeUnitQuestion(tower)).toBe('Remove Kitchen tower? Its 2 planted slots will be lost.')
    expect(removeUnitQuestion(planted(tower, [[0, null]]))).toBe(
      'Remove Kitchen tower? Its 1 planted slot will be lost.',
    )
    expect(removeUnitQuestion(unit('u2', 'Spare'))).toBe('Remove Spare?')
    expect(droppedSlotsQuestion(1)).toBe(
      '1 planted slot is outside the new size and will be emptied. Save anyway?',
    )
    expect(droppedSlotsQuestion(4)).toBe(
      '4 planted slots are outside the new size and will be emptied. Save anyway?',
    )
  })
})

describe('checkUnitFields', () => {
  const units = [unit('u1', 'Low nutrient unit', 'low'), unit('u2', 'Kitchen tower')]
  const fields = (change: Partial<UnitFields> = {}): UnitFields => ({
    name: 'Balcony',
    nutrient: 'high',
    levels: '4',
    slotsPerLevel: '5',
    ...change,
  })

  it('accepts a valid unit, tidying the name', () => {
    expect(checkUnitFields(units, fields({ name: '  Balcony   rack ' }))).toEqual({
      ok: true,
      settings: { name: 'Balcony rack', nutrient: 'high', levels: 4, slotsPerLevel: 5 },
    })
  })

  it('requires a name, unique ignoring case and spaces', () => {
    expect(checkUnitFields(units, fields({ name: '   ' }))).toEqual({
      ok: false,
      errors: { name: EMPTY_UNIT_NAME_ERROR },
    })
    expect(checkUnitFields(units, fields({ name: ' kitchen  TOWER' }))).toEqual({
      ok: false,
      errors: { name: duplicateUnitNameError('Kitchen tower') },
    })
    expect(duplicateUnitNameError('Kitchen tower')).toBe(
      'You already have a unit named Kitchen tower.',
    )
  })

  it('lets a unit being edited keep its own name', () => {
    const result = checkUnitFields(units, fields({ name: 'kitchen tower' }), 'u2')
    expect(result.ok && result.settings.name).toBe('kitchen tower')
    expect(checkUnitFields(units, fields({ name: 'Low nutrient unit' }), 'u2').ok).toBe(false)
  })

  it('cuts long names to the maximum', () => {
    const result = checkUnitFields(units, fields({ name: 'x'.repeat(60) }))
    expect(result.ok && result.settings.name).toHaveLength(MAX_UNIT_NAME_LENGTH)
    expect(normalizeUnitName(`${'a'.repeat(39)} b`)).toBe('a'.repeat(39))
  })

  it('needs whole numbers within the limits for levels and slots per level', () => {
    for (const levels of ['', '0', '13', '2.5', '-1', 'six', '1e1']) {
      expect(checkUnitFields(units, fields({ levels })), levels).toEqual({
        ok: false,
        errors: { levels: LEVELS_ERROR },
      })
    }
    for (const slotsPerLevel of ['', '0', '13']) {
      expect(checkUnitFields(units, fields({ slotsPerLevel }))).toEqual({
        ok: false,
        errors: { slotsPerLevel: SLOTS_PER_LEVEL_ERROR },
      })
    }
    expect(checkUnitFields(units, fields({ levels: ' 12 ', slotsPerLevel: '1' })).ok).toBe(true)
    expect(checkUnitFields(units, fields({ levels: '1', slotsPerLevel: '12' })).ok).toBe(true)
    expect(LEVELS_ERROR).toBe(`Enter a number of levels from 1 to ${MAX_LEVELS}.`)
    expect(SLOTS_PER_LEVEL_ERROR).toBe(`Enter a number of slots per level from 1 to ${MAX_SLOTS_PER_LEVEL}.`)
  })

  it('reports every error at once', () => {
    expect(checkUnitFields(units, fields({ name: '', levels: '', slotsPerLevel: '99' }))).toEqual({
      ok: false,
      errors: {
        name: EMPTY_UNIT_NAME_ERROR,
        levels: LEVELS_ERROR,
        slotsPerLevel: SLOTS_PER_LEVEL_ERROR,
      },
    })
  })

  it('prefills the edit form from a unit', () => {
    expect(unitFieldsOf(unit('u1', 'Tower', 'low', 3, 4))).toEqual({
      name: 'Tower',
      nutrient: 'low',
      levels: '3',
      slotsPerLevel: '4',
    })
  })
})

describe('adding, editing and removing units', () => {
  it('adds an empty unit at the end with a new id', () => {
    const units = [unit('u1', 'A'), unit('u4', 'B')]
    expect(nextUnitId([])).toBe('u1')
    expect(nextUnitId(units)).toBe('u5')
    const result = addUnit(units, { name: 'C', nutrient: 'low', levels: 2, slotsPerLevel: 3 })
    expect(result.unit).toEqual({
      id: 'u5',
      name: 'C',
      nutrient: 'low',
      levels: 2,
      slotsPerLevel: 3,
      slots: [null, null, null, null, null, null],
    })
    expect(result.units.map((u) => u.id)).toEqual(['u1', 'u4', 'u5'])
    expect(units).toHaveLength(2)
  })

  it('resizes keeping each planted slot’s level and slot number', () => {
    // Level 1 slot 2, level 2 slot 6, level 6 slot 1, level 3 slot 3 in a 6×6 unit.
    const before = planted(unit('u1', 'A'), [
      [slotIndex(SIX, 1, 2), catalog('basil')],
      [slotIndex(SIX, 2, 6), catalog('mint')],
      [slotIndex(SIX, 6, 1), own('p1')],
      [slotIndex(SIX, 3, 3), catalog('kale')],
    ])
    const smaller = { levels: 4, slotsPerLevel: 4 }
    const { slots, dropped } = resizeSlots(before, smaller)
    expect(slots).toHaveLength(16)
    expect(dropped).toBe(2)
    expect(slots[slotIndex(smaller, 1, 2)]).toEqual(catalog('basil'))
    expect(slots[slotIndex(smaller, 3, 3)]).toEqual(catalog('kale'))
    expect(plantedCount(slots)).toBe(2)
    expect(droppedByResize(before, smaller)).toBe(2)

    const bigger = { levels: 8, slotsPerLevel: 9 }
    const grown = resizeSlots(before, bigger)
    expect(grown.dropped).toBe(0)
    expect(grown.slots).toHaveLength(72)
    expect(grown.slots[slotIndex(bigger, 2, 6)]).toEqual(catalog('mint'))
    expect(grown.slots[slotIndex(bigger, 6, 1)]).toEqual(own('p1'))
    expect(plantedCount(grown.slots)).toBe(4)
    // Empty slots outside the new size don't count as dropped.
    expect(droppedByResize(unit('u2', 'B'), { levels: 1, slotsPerLevel: 1 })).toBe(0)
  })

  it('edits one unit’s settings, resizing its slots', () => {
    const units = [planted(unit('u1', 'A', 'low'), [[35, catalog('basil')], [0, catalog('mint')]]), unit('u2', 'B')]
    const after = editUnit(units, 'u1', { name: 'A2', nutrient: 'high', levels: 2, slotsPerLevel: 6 })
    expect(after[0]).toMatchObject({ id: 'u1', name: 'A2', nutrient: 'high', levels: 2, slotsPerLevel: 6 })
    expect(after[0].slots).toEqual([catalog('mint'), ...Array.from({ length: 11 }, () => null)])
    expect(after[1]).toBe(units[1])
    expect(editUnit(units, 'u9', { name: 'X', nutrient: 'any', levels: 1, slotsPerLevel: 1 })).toEqual(units)
  })

  it('removes a unit, sets and clears slots of one unit only', () => {
    const units = [unit('u1', 'A', 'any', 2, 2), unit('u2', 'B', 'any', 2, 2)]
    expect(removeUnit(units, 'u1').map((u) => u.id)).toEqual(['u2'])
    expect(removeUnit(units, 'u9')).toEqual(units)

    const set = setUnitSlot(units, 'u2', 3, catalog('basil'))
    expect(set[1].slots).toEqual([null, null, null, catalog('basil')])
    expect(set[0]).toBe(units[0])
    expect(units[1].slots[3]).toBeNull()
    for (const index of [-1, 4, 1.5]) {
      expect(setUnitSlot(units, 'u2', index, catalog('basil'))[1]).toBe(units[1])
    }
    expect(clearUnitSlots(set, 'u2')[1].slots).toEqual(emptySlots({ levels: 2, slotsPerLevel: 2 }))
  })
})

describe('mismatch notes by nutrient strength', () => {
  const withTomatoes = (nutrient: UnitNutrient) =>
    planted(unit('u1', 'Any name', nutrient), [
      [slotIndex(SIX, 1, 4), catalog('tomato')],
      [slotIndex(SIX, 5, 2), catalog('tomato')],
      [slotIndex(SIX, 5, 1), catalog('tomato')],
      [slotIndex(SIX, 3, 3), catalog('cucumber')],
      [slotIndex(SIX, 4, 4), catalog('lettuce')],
      [slotIndex(SIX, 4, 5), own('p1')],
      [slotIndex(SIX, 4, 6), catalog('not-a-plant')],
    ])

  it('notes high-nutrient plants in a low unit, one per plant, top level first', () => {
    expect(unitMismatchNotes(withTomatoes('low'))).toEqual([
      {
        plantId: 'cucumber',
        text: 'Cucumber (level 3, slot 3) is usually grown in a high nutrient unit.',
      },
      {
        plantId: 'tomato',
        text: 'Tomato (level 5, slot 1; level 5, slot 2; level 1, slot 4) is usually grown in a high nutrient unit.',
      },
    ])
  })

  it('notes low-nutrient plants in a high unit', () => {
    expect(unitMismatchNotes(withTomatoes('high')).map((n) => n.text)).toEqual([
      'Lettuce (level 4, slot 4) is usually grown in a low nutrient unit.',
    ])
  })

  it('gives no notes for a unit set to Mixed or not sure', () => {
    expect(unitMismatchNotes(withTomatoes('any'))).toEqual([])
  })

  it('uses positions in the unit’s own size', () => {
    const small = planted(unit('u1', 'S', 'low', 2, 3), [[4, catalog('pepper')]])
    expect(unitMismatchNotes(small).map((n) => n.text)).toEqual([
      'Pepper (level 2, slot 2) is usually grown in a high nutrient unit.',
    ])
  })

  it('announces a plant only when it first goes into a unit of the other strength', () => {
    const low = unit('u1', 'L', 'low')
    expect(mismatchAnnouncement(low, 3, catalog('tomato'))).toBe(
      'Tomato is usually grown in a high nutrient unit.',
    )
    expect(mismatchAnnouncement(unit('u2', 'H', 'high'), 0, catalog('pea'))).toBe(
      'Peas is usually grown in a low nutrient unit.',
    )
    const withOne = planted(low, [[0, catalog('tomato')]])
    expect(mismatchAnnouncement(withOne, 5, catalog('tomato'))).toBeUndefined()
    // Re-choosing the plant in its only slot announces it again.
    expect(mismatchAnnouncement(withOne, 0, catalog('tomato'))).toBe(
      'Tomato is usually grown in a high nutrient unit.',
    )
    expect(mismatchAnnouncement(low, 0, catalog('lettuce'))).toBeUndefined()
    expect(mismatchAnnouncement(low, 0, own('p1'))).toBeUndefined()
    expect(mismatchAnnouncement(withOne, 0, null)).toBeUndefined()
    expect(mismatchAnnouncement(unit('u3', 'M', 'any'), 0, catalog('tomato'))).toBeUndefined()
  })
})

describe('sanitizeUnits', () => {
  // Keeps catalog slots as they are; anything else is empty.
  const keepCatalog = (raw: unknown): Slot =>
    typeof raw === 'object' && raw !== null && 'kind' in raw && raw.kind === 'catalog' && 'id' in raw
      ? catalog(String(raw.id))
      : null

  it('is no units for missing or odd data', () => {
    for (const raw of [undefined, null, 'x', 3, true]) {
      expect(sanitizeUnits(raw, keepCatalog)).toEqual([])
    }
    expect(sanitizeUnits([], keepCatalog)).toEqual([])
  })

  it('migrates the older { low, high } shape to two 6×6 units, keeping every slot', () => {
    const low = Array.from({ length: 36 }, (_, i) => (i % 2 === 0 ? catalog('basil') : null))
    const result = sanitizeUnits({ low, high: 'broken' }, keepCatalog)
    expect(result).toEqual([
      { id: 'u1', name: 'Low nutrient unit', nutrient: 'low', levels: 6, slotsPerLevel: 6, slots: low },
      {
        id: 'u2',
        name: 'High nutrient unit',
        nutrient: 'high',
        levels: 6,
        slotsPerLevel: 6,
        slots: emptySlots(SIX),
      },
    ])
  })

  it('keeps valid units unchanged', () => {
    const units = [
      planted(unit('u1', 'Tower', 'low', 3, 4), [[11, catalog('kale')]]),
      unit('u7', 'Shelf', 'any', 1, 12),
    ]
    expect(sanitizeUnits(JSON.parse(JSON.stringify(units)), keepCatalog)).toEqual(units)
  })

  it('drops units without a usable id, name or size, and duplicates (first wins)', () => {
    const base = { nutrient: 'low', levels: 2, slotsPerLevel: 2, slots: [] }
    const result = sanitizeUnits(
      [
        { ...base, id: 'u1', name: 'Tower' },
        { ...base, id: 'u1', name: 'Other' },
        { ...base, id: 'u2', name: 'TOWER ' },
        { ...base, id: 'u3', name: '  ' },
        { ...base, id: 'x9', name: 'Bad id' },
        { ...base, id: 'u4', name: 5 },
        { ...base, id: 'u5', name: 'No levels', levels: 'six' },
        { ...base, id: 'u6', name: 'No slots', slotsPerLevel: Number.NaN },
        'nope',
        null,
        { ...base, id: 'u8', name: 'Kept' },
      ],
      keepCatalog,
    )
    expect(result.map((u) => `${u.id} ${u.name}`)).toEqual(['u1 Tower', 'u8 Kept'])
  })

  it('clamps sizes, defaults an unknown nutrient and fits slots to the size', () => {
    const [big, small] = sanitizeUnits(
      [
        {
          id: 'u1',
          name: ` ${'n'.repeat(50)} `,
          nutrient: 'medium',
          levels: 40,
          slotsPerLevel: 2.6,
          slots: [catalog('basil'), 'junk', ...Array.from({ length: 100 }, () => catalog('mint'))],
        },
        { id: 'u2', name: 'Small', nutrient: 'high', levels: 0, slotsPerLevel: -3, slots: 'x' },
      ],
      keepCatalog,
    )
    expect(big).toMatchObject({ nutrient: 'any', levels: 12, slotsPerLevel: 3 })
    expect(big.name).toHaveLength(MAX_UNIT_NAME_LENGTH)
    expect(big.slots).toHaveLength(36)
    expect(big.slots.slice(0, 3)).toEqual([catalog('basil'), null, catalog('mint')])
    expect(small).toEqual({
      id: 'u2',
      name: 'Small',
      nutrient: 'high',
      levels: 1,
      slotsPerLevel: 1,
      slots: [null],
    })
  })
})
