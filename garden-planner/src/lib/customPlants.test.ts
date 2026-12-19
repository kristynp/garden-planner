import { describe, expect, it } from 'vitest'
import { BUILT_IN_CATALOG, buildCatalog } from './catalog'
import {
  addCustomPlant,
  checkCustomPlantFields,
  customPlantFieldsOf,
  deleteCustomPlant,
  deletePlantQuestion,
  editCustomPlant,
  emptyCustomPlantFields,
  MAX_CUSTOM_PLANT_NAME_LENGTH,
  MAX_CUSTOM_PLANT_NOTES_LENGTH,
  newCustomPlantId,
  sameCustomPlant,
  sanitizeCustomPlants,
  timingProblems,
  type CustomPlantFields,
} from './customPlants'
import { PLANTS, type Plant } from './plants'
import { defaultState, type AppState } from './storage'

const TOMATILLO: Plant = {
  id: 'custom-tomatillo',
  name: 'Tomatillo',
  feeding: 'heavy',
  startIndoors: { from: -8, to: -6 },
  transplant: { from: 1, to: 2 },
  notes: 'Needs two plants to fruit.',
}

const CROCUS: Plant = { id: 'custom-crocus', name: 'Crocus', feeding: 'light', fallPlant: { from: -4, to: 0 } }

describe('sanitizeCustomPlants', () => {
  it('keeps good plants as they are', () => {
    expect(sanitizeCustomPlants([TOMATILLO, CROCUS])).toEqual([TOMATILLO, CROCUS])
  })

  it.each([undefined, null, 'x', 42, {}, { 0: TOMATILLO }])('gives none for %j', (raw) => {
    expect(sanitizeCustomPlants(raw)).toEqual([])
  })

  it.each<[string, unknown]>([
    ['not an object', 'Tomatillo'],
    ['no id', { ...TOMATILLO, id: undefined }],
    ['a built-in id', { ...TOMATILLO, id: 'tomato' }],
    ['an id without the prefix', { ...TOMATILLO, id: 'tomatillo' }],
    ['an id with capitals', { ...TOMATILLO, id: 'custom-Tomatillo' }],
    ['an id that is too long', { ...TOMATILLO, id: `custom-${'a'.repeat(60)}` }],
    ['a blank name', { ...TOMATILLO, name: '   ' }],
    ['a name that is not a string', { ...TOMATILLO, name: 7 }],
    ['no feeding', { ...TOMATILLO, feeding: undefined }],
    ['an unknown feeding', { ...TOMATILLO, feeding: 'lots' }],
    ['no timings', { id: 'custom-x', name: 'X', feeding: 'light' }],
    ['a range with from after to', { ...TOMATILLO, transplant: { from: 3, to: 1 } }],
    ['a range that is not whole weeks', { ...TOMATILLO, transplant: { from: 1.5, to: 2 } }],
    ['a range past 26 weeks', { ...TOMATILLO, startIndoors: { from: -27, to: -6 } }],
    ['a range as strings', { ...TOMATILLO, transplant: { from: '1', to: '2' } }],
    ['a range that is null', { ...TOMATILLO, transplant: null }],
    ['start indoors without transplant', { ...TOMATILLO, transplant: undefined }],
    ['transplant overlapping start indoors', { ...TOMATILLO, transplant: { from: -6, to: 2 } }],
    ['fall planting with spring timings', { ...TOMATILLO, fallPlant: { from: 0, to: 2 } }],
  ])('drops a plant with %s, keeping the rest', (_, bad) => {
    expect(sanitizeCustomPlants([bad, CROCUS])).toEqual([CROCUS])
  })

  it('accepts the bounds, -26 and 26 weeks', () => {
    const edge: Plant = { id: 'custom-edge', name: 'Edge', feeding: 'light', directSow: { from: -26, to: 26 } }
    expect(sanitizeCustomPlants([edge])).toEqual([edge])
  })

  it('makes clashing names unique with " (2)", " (3)", keeping the first as it is', () => {
    const plants = sanitizeCustomPlants([
      TOMATILLO,
      { ...CROCUS, id: 'custom-a', name: '  TOMATILLO ' },
      { ...CROCUS, id: 'custom-b', name: 'Tomatillo' },
      { ...CROCUS, id: 'custom-c', name: 'tomato' },
    ])
    expect(plants.map((p) => p.name)).toEqual(['Tomatillo', 'TOMATILLO (2)', 'Tomatillo (3)', 'tomato (2)'])
    expect(plants[0]).toEqual(TOMATILLO)
  })

  it('keeps a renamed long name within the length cap', () => {
    const long = 'L'.repeat(MAX_CUSTOM_PLANT_NAME_LENGTH)
    const [, second] = sanitizeCustomPlants([
      { ...CROCUS, id: 'custom-a', name: long },
      { ...CROCUS, id: 'custom-b', name: long },
    ])
    expect(second.name).toBe(`${'L'.repeat(MAX_CUSTOM_PLANT_NAME_LENGTH - 4)} (2)`)
  })

  it('keeps the first of two plants with the same id', () => {
    expect(sanitizeCustomPlants([TOMATILLO, { ...TOMATILLO, name: 'Other' }])).toEqual([TOMATILLO])
  })

  it('tidies the name and notes, caps their length, and drops fields it doesn’t know', () => {
    const [plant] = sanitizeCustomPlants([
      {
        ...CROCUS,
        name: `  Spring   ${'c'.repeat(100)}`,
        notes: `  ${'n'.repeat(MAX_CUSTOM_PLANT_NOTES_LENGTH + 10)}  `,
        fallCrop: { directSow: { from: -8, to: -6 } },
        hardenOffDays: 3,
        extra: true,
      },
    ])
    expect(plant.name).toBe(`Spring ${'c'.repeat(MAX_CUSTOM_PLANT_NAME_LENGTH - 7)}`)
    expect(plant.notes).toBe('n'.repeat(MAX_CUSTOM_PLANT_NOTES_LENGTH))
    expect(Object.keys(plant).sort()).toEqual(['fallPlant', 'feeding', 'id', 'name', 'notes'])
  })

  it('leaves out blank or non-string notes', () => {
    const [crocus, tomatillo] = sanitizeCustomPlants([
      { ...CROCUS, notes: '  ' },
      { ...TOMATILLO, notes: 5 },
    ])
    expect(crocus).toEqual(CROCUS)
    expect(crocus).not.toHaveProperty('notes')
    expect(tomatillo).not.toHaveProperty('notes')
  })
})

describe('newCustomPlantId', () => {
  it('is "custom-" plus the name as lowercase letters, digits and dashes', () => {
    expect(newCustomPlantId('Tomatillo', [])).toBe('custom-tomatillo')
    expect(newCustomPlantId('  Cherry tomato (Sungold) ', [])).toBe('custom-cherry-tomato-sungold')
    expect(newCustomPlantId('Jalapeño #2', [])).toBe('custom-jalapeno-2')
  })

  it('falls back to "plant" when the name has no letters or digits it can use', () => {
    expect(newCustomPlantId('紫蘇', [])).toBe('custom-plant')
    expect(newCustomPlantId('!!!', ['custom-plant'])).toBe('custom-plant-2')
  })

  it('adds a number until the id is free', () => {
    const taken = ['custom-tomatillo', 'custom-tomatillo-2']
    expect(newCustomPlantId('Tomatillo', taken)).toBe('custom-tomatillo-3')
  })

  it('never clashes with a built-in id, which never starts with the prefix', () => {
    for (const plant of PLANTS) {
      expect(plant.id.startsWith('custom-')).toBe(false)
      expect(newCustomPlantId(plant.name, [])).not.toBe(plant.id)
    }
  })

  it('makes ids that pass sanitizing, even from a very long name', () => {
    const name = `${'Very long name '.repeat(10)}-`
    const id = newCustomPlantId(name, [])
    expect(id.length).toBeLessThanOrEqual(60)
    const plant: Plant = { id, name: 'x', feeding: 'light', directSow: { from: 0, to: 1 } }
    expect(sanitizeCustomPlants([plant])).toEqual([plant])
  })

  it('gives unique ids for many plants with the same name', () => {
    let state: Pick<AppState, 'customPlants'> = { customPlants: [] }
    for (let i = 0; i < 5; i++) {
      state = addCustomPlant(state, { name: 'Pea', feeding: 'light', directSow: { from: 0, to: 1 } }).state
    }
    const ids = state.customPlants.map((p) => p.id)
    expect(ids).toEqual(['custom-pea', 'custom-pea-2', 'custom-pea-3', 'custom-pea-4', 'custom-pea-5'])
  })
})

function fields(change: Partial<CustomPlantFields>): CustomPlantFields {
  return { ...emptyCustomPlantFields(), name: 'Tomatillo', ...change }
}

describe('checkCustomPlantFields', () => {
  it('turns good fields into settings, with only the timings filled in', () => {
    const result = checkCustomPlantFields(
      fields({
        name: '  Tomatillo  ',
        feeding: 'heavy',
        startIndoors: { from: '-8', to: '-6' },
        transplant: { from: '1', to: ' 2 ' },
        notes: ' Needs two plants to fruit. ',
      }),
      BUILT_IN_CATALOG,
    )
    expect(result).toEqual({
      ok: true,
      settings: {
        name: 'Tomatillo',
        feeding: 'heavy',
        startIndoors: { from: -8, to: -6 },
        transplant: { from: 1, to: 2 },
        notes: 'Needs two plants to fruit.',
      },
    })
  })

  it('defaults to moderate feeding and leaves out blank notes', () => {
    const result = checkCustomPlantFields(fields({ directSow: { from: '0', to: '0' } }), BUILT_IN_CATALOG)
    expect(result).toEqual({
      ok: true,
      settings: { name: 'Tomatillo', feeding: 'moderate', directSow: { from: 0, to: 0 } },
    })
  })

  it('accepts a typographic minus and a plus sign, and stores -0 as 0', () => {
    const result = checkCustomPlantFields(
      fields({ directSow: { from: '−2', to: '+1' }, notes: '' }),
      BUILT_IN_CATALOG,
    )
    expect(result.ok && result.settings.directSow).toEqual({ from: -2, to: 1 })
    const zero = checkCustomPlantFields(fields({ directSow: { from: '-0', to: '0' } }), BUILT_IN_CATALOG)
    expect(zero.ok && Object.is(zero.settings.directSow?.from, 0)).toBe(true)
  })

  it('needs a name', () => {
    const result = checkCustomPlantFields(fields({ name: '  ', directSow: { from: '0', to: '1' } }), BUILT_IN_CATALOG)
    expect(result).toEqual({ ok: false, errors: { name: 'Enter a name for the plant.' } })
  })

  it('needs a name no other plant has, ignoring case and spaces', () => {
    const catalog = buildCatalog([TOMATILLO])
    const builtIn = checkCustomPlantFields(fields({ name: ' tomato ', directSow: { from: '0', to: '1' } }), catalog)
    expect(builtIn).toEqual({ ok: false, errors: { name: 'There’s already a plant named Tomato.' } })
    const custom = checkCustomPlantFields(fields({ name: 'TOMATILLO', directSow: { from: '0', to: '1' } }), catalog)
    expect(custom).toEqual({ ok: false, errors: { name: 'There’s already a plant named Tomatillo.' } })
    // The plant being edited may keep its own name.
    const own = checkCustomPlantFields(fields({ directSow: { from: '0', to: '1' } }), catalog, TOMATILLO.id)
    expect(own.ok).toBe(true)
  })

  it('needs at least one timing', () => {
    expect(checkCustomPlantFields(fields({}), BUILT_IN_CATALOG)).toEqual({
      ok: false,
      errors: { timings: 'Fill in at least one timing.' },
    })
  })

  it.each<[string, { from: string; to: string }, string]>([
    ['only one week', { from: '-2', to: '' }, 'Direct sow: enter both weeks, or leave both empty.'],
    ['a decimal', { from: '1.5', to: '2' }, 'Direct sow: enter whole numbers of weeks from -26 to 26.'],
    ['words', { from: 'early', to: '2' }, 'Direct sow: enter whole numbers of weeks from -26 to 26.'],
    ['too many weeks', { from: '-27', to: '2' }, 'Direct sow: enter whole numbers of weeks from -26 to 26.'],
    ['from after to', { from: '3', to: '1' }, 'Direct sow: the earliest week has to be on or before the latest.'],
  ])('explains %s', (_, weeks, error) => {
    expect(checkCustomPlantFields(fields({ directSow: weeks }), BUILT_IN_CATALOG)).toEqual({
      ok: false,
      errors: { directSow: error },
    })
  })

  it('needs transplant weeks after starting indoors, like the built-in plants', () => {
    const missing = checkCustomPlantFields(fields({ startIndoors: { from: '-8', to: '-6' } }), BUILT_IN_CATALOG)
    expect(missing.ok === false && missing.errors.transplant).toMatch(/^Add Transplant weeks/)
    const overlap = checkCustomPlantFields(
      fields({ startIndoors: { from: '-8', to: '-6' }, transplant: { from: '-6', to: '-4' } }),
      BUILT_IN_CATALOG,
    )
    expect(overlap.ok === false && overlap.errors.transplant).toBe(
      'Transplant has to start after the last Start indoors week.',
    )
  })

  it('keeps a fall planting apart from spring timings', () => {
    const result = checkCustomPlantFields(
      fields({ directSow: { from: '0', to: '1' }, fallPlant: { from: '0', to: '2' } }),
      BUILT_IN_CATALOG,
    )
    expect(result.ok === false && Object.keys(result.errors)).toEqual(['fallPlant'])
  })

  it('reports the name and each timing’s own errors together', () => {
    const result = checkCustomPlantFields(
      fields({ name: '', startIndoors: { from: '1', to: '' }, transplant: { from: 'x', to: '1' } }),
      BUILT_IN_CATALOG,
    )
    expect(result.ok === false && Object.keys(result.errors).sort()).toEqual([
      'name',
      'startIndoors',
      'transplant',
    ])
  })
})

describe('timingProblems', () => {
  it('finds nothing wrong with each kind of built-in plant', () => {
    for (const plant of PLANTS) expect(timingProblems(plant), plant.id).toEqual({})
  })
})

describe('customPlantFieldsOf', () => {
  it('fills the form from a plant, and checks back to the same plant', () => {
    const form = customPlantFieldsOf(TOMATILLO)
    expect(form.startIndoors).toEqual({ from: '-8', to: '-6' })
    expect(form.directSow).toEqual({ from: '', to: '' })
    const result = checkCustomPlantFields(form, buildCatalog([TOMATILLO]), TOMATILLO.id)
    expect(result.ok && sameCustomPlant(result.settings, TOMATILLO)).toBe(true)
  })
})

describe('adding, editing and deleting', () => {
  const settings = { name: 'Tomatillo', feeding: 'heavy' as const, directSow: { from: 1, to: 2 } }

  it('adds a plant at the end with a new id, chosen for nothing yet', () => {
    const { state, id } = addCustomPlant(defaultState(), settings)
    expect(id).toBe('custom-tomatillo')
    expect(state.customPlants).toEqual([{ id, ...settings }])
    expect(state.selectedPlantIds).toEqual([])
  })

  it('edits a plant in place, keeping its id', () => {
    const start = { ...defaultState(), customPlants: [TOMATILLO, CROCUS] }
    const next = editCustomPlant(start, TOMATILLO.id, { ...settings, name: 'Husk tomato' })
    expect(next.customPlants).toEqual([{ id: TOMATILLO.id, ...settings, name: 'Husk tomato' }, CROCUS])
  })

  it('deletes a plant with its choices, done tasks and notes, and nothing else', () => {
    const pea2: Plant = { id: 'custom-pea-2', name: 'Pea two', feeding: 'light', directSow: { from: 0, to: 1 } }
    const pea: Plant = { ...pea2, id: 'custom-pea', name: 'Pea one' }
    const start: AppState = {
      ...defaultState(),
      customPlants: [pea, pea2],
      selectedPlantIds: ['tomato', 'custom-pea', 'custom-pea-2'],
      fallCropPlantIds: ['lettuce', 'custom-pea'],
      done: [
        'custom-pea-directSow-2027',
        'custom-pea-directSow-2028',
        'custom-pea-2-directSow-2027',
        'tomato-startIndoors-2027',
        'garden-fertilize-2027-05-19',
      ],
      notes: {
        '2026': { general: 'Dry.', plants: { 'custom-pea': { worked: 'Yes', change: '' } } },
        '2027': {
          general: '',
          plants: {
            'custom-pea': { worked: '', change: 'Sow later' },
            'custom-pea-2': { worked: 'Fine', change: '' },
          },
        },
      },
    }
    const next = deleteCustomPlant(start, 'custom-pea')
    expect(next.customPlants).toEqual([pea2])
    expect(next.selectedPlantIds).toEqual(['tomato', 'custom-pea-2'])
    expect(next.fallCropPlantIds).toEqual(['lettuce'])
    expect(next.done).toEqual([
      'custom-pea-2-directSow-2027',
      'tomato-startIndoors-2027',
      'garden-fertilize-2027-05-19',
    ])
    expect(next.notes).toEqual({
      '2026': { general: 'Dry.', plants: {} },
      '2027': { general: '', plants: { 'custom-pea-2': { worked: 'Fine', change: '' } } },
    })
  })

  it('says what deleting removes', () => {
    expect(deletePlantQuestion('Tomatillo')).toBe(
      'Delete Tomatillo? This also removes it from your plan, along with its done tasks and its notes from every year.',
    )
  })
})
