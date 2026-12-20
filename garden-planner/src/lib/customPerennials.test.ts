import { describe, expect, it } from 'vitest'
import { buildAgenda, eventLabel, eventSubject, eventTips, perennialName } from './agenda'
import {
  BUILT_IN_CATALOG,
  buildCatalog,
  chosenPerennials,
  findPerennial,
  isCustomPerennial,
} from './catalog'
import {
  addCustomPerennial,
  checkCustomPerennialFields,
  CUSTOM_PERENNIAL_ID_PREFIX,
  customPerennialFieldsOf,
  deleteCustomPerennial,
  deletePerennialQuestion,
  duplicatePerennialNameError,
  editCustomPerennial,
  emptyCustomPerennialFields,
  EMPTY_PERENNIAL_NAME_ERROR,
  MAX_CARE_DETAIL_LENGTH,
  newCareTaskFields,
  newCustomPerennialId,
  NO_CARE_TASKS_ERROR,
  parseEveryYears,
  sanitizeCustomPerennials,
  sameCustomPerennial,
  type CareTaskFields,
  type CustomPerennialFields,
} from './customPerennials'
import { CUSTOM_PLANT_ID_PREFIX, newCustomPlantId } from './customPlants'
import { buildIcs } from './ics'
import { plantsForYear } from './notes'
import { hasPlanInputs } from './pages'
import { careEvents } from './perennialCare'
import { PERENNIAL_ID_PREFIX, PERENNIALS, type Perennial } from './perennials'
import { PLANTS } from './plants'
import type { CareEvent } from './schedule'
import { defaultState, type AppState } from './storage'
import { doneAnnouncement, isTaskForPerennial, isTaskKey, taskKey } from './tasks'

const ROSE: Perennial = {
  id: 'perennial-custom-rose',
  name: 'Rose',
  notes: 'Feed in spring.',
  care: [
    { action: 'prune', relativeTo: 'lastFrost', weeks: { from: -4, to: -2 }, detail: 'above an outward bud' },
    {
      action: 'mulch',
      relativeTo: 'firstFrost',
      weeks: { from: 0, to: 2 },
      everyYears: { from: 2, to: 3 },
      detail: 'over the graft',
    },
  ],
}

const ASTER: Perennial = {
  id: 'perennial-custom-aster',
  name: 'aster',
  notes: '',
  care: [{ action: 'cutBack', relativeTo: 'lastFrost', weeks: { from: -1, to: 1 } }],
}

const CATALOG = buildCatalog([], [ROSE, ASTER])

describe('sanitizeCustomPerennials', () => {
  it('keeps good perennials as they are', () => {
    expect(sanitizeCustomPerennials([ROSE, ASTER])).toEqual([ROSE, ASTER])
  })

  it('gives none for missing or non-array data', () => {
    expect(sanitizeCustomPerennials(undefined)).toEqual([])
    expect(sanitizeCustomPerennials(null)).toEqual([])
    expect(sanitizeCustomPerennials({ 0: ROSE })).toEqual([])
    expect(sanitizeCustomPerennials('rose')).toEqual([])
  })

  it('trims the name and notes, and drops blank details and unknown fields', () => {
    const [rose] = sanitizeCustomPerennials([
      {
        ...ROSE,
        name: '  Climbing   rose ',
        notes: '  Feed.  ',
        colour: 'red',
        care: [{ ...ROSE.care[0], detail: '   ', extra: 1 }],
      },
    ])
    expect(rose).toEqual({
      id: ROSE.id,
      name: 'Climbing rose',
      notes: 'Feed.',
      care: [{ action: 'prune', relativeTo: 'lastFrost', weeks: { from: -4, to: -2 } }],
    })
  })

  it('reads missing notes as none, and caps long notes', () => {
    const { notes: _, ...noNotes } = ROSE
    expect(sanitizeCustomPerennials([noNotes])[0].notes).toBe('')
    expect(sanitizeCustomPerennials([{ ...ROSE, notes: 'x'.repeat(5000) }])[0].notes).toHaveLength(1000)
  })

  const task = ROSE.care[0]
  it.each<[string, unknown]>([
    ['not an object', 'rose'],
    ['a built-in id', { ...ROSE, id: 'perennial-lilac' }],
    ['a plant-style id', { ...ROSE, id: 'custom-rose' }],
    ['an id with capitals', { ...ROSE, id: 'perennial-custom-Rose' }],
    ['a blank name', { ...ROSE, name: '   ' }],
    ['a name that is not text', { ...ROSE, name: 7 }],
    ['no care', { ...ROSE, care: undefined }],
    ['no care tasks', { ...ROSE, care: [] }],
    ['an unknown action', { ...ROSE, care: [{ ...task, action: 'weed' }] }],
    ['an unknown frost', { ...ROSE, care: [{ ...task, relativeTo: 'midsummer' }] }],
    ['weeks past 26', { ...ROSE, care: [{ ...task, weeks: { from: -27, to: -2 } }] }],
    ['weeks the wrong way round', { ...ROSE, care: [{ ...task, weeks: { from: 3, to: 1 } }] }],
    ['fractional weeks', { ...ROSE, care: [{ ...task, weeks: { from: 0.5, to: 1 } }] }],
    ['every 1 year', { ...ROSE, care: [{ ...task, everyYears: { from: 1, to: 3 } }] }],
    ['every 5 to 3 years', { ...ROSE, care: [{ ...task, everyYears: { from: 5, to: 3 } }] }],
    ['every 30 years', { ...ROSE, care: [{ ...task, everyYears: { from: 30, to: 30 } }] }],
    ['a detail that is not text', { ...ROSE, care: [{ ...task, detail: 5 }] }],
    [
      'a detail over the limit',
      { ...ROSE, care: [{ ...task, detail: 'x'.repeat(MAX_CARE_DETAIL_LENGTH + 1) }] },
    ],
    ['a repeated action', { ...ROSE, care: [task, { ...task, weeks: { from: 1, to: 2 } }] }],
  ])('drops a perennial with %s, keeping the rest', (_, bad) => {
    expect(sanitizeCustomPerennials([bad, ASTER])).toEqual([ASTER])
  })

  it('keeps a detail right at the limit', () => {
    const detail = 'x'.repeat(MAX_CARE_DETAIL_LENGTH)
    const [rose] = sanitizeCustomPerennials([{ ...ROSE, care: [{ ...task, detail }] }])
    expect(rose.care[0].detail).toBe(detail)
  })

  it('keeps the first of a repeated id', () => {
    expect(sanitizeCustomPerennials([ROSE, { ...ROSE, name: 'Other' }])).toEqual([ROSE])
  })

  it('makes clashing names unique, against built-ins and each other', () => {
    const lilac = { ...ASTER, id: 'perennial-custom-lilac', name: 'LILAC' }
    const rose2 = { ...ASTER, id: 'perennial-custom-rose-2', name: 'rose' }
    expect(sanitizeCustomPerennials([ROSE, lilac, rose2]).map((p) => p.name)).toEqual([
      'Rose',
      'LILAC (2)',
      'rose (2)',
    ])
  })
})

describe('newCustomPerennialId', () => {
  it('is the prefix plus the name, made unique with -2, -3', () => {
    expect(newCustomPerennialId('Rosa ‘Peace’ (climbing)', [])).toBe('perennial-custom-rosa-peace-climbing')
    expect(newCustomPerennialId('Rose', ['perennial-custom-rose'])).toBe('perennial-custom-rose-2')
    expect(newCustomPerennialId('Rose', ['perennial-custom-rose', 'perennial-custom-rose-2'])).toBe(
      'perennial-custom-rose-3',
    )
    expect(newCustomPerennialId('???', [])).toBe('perennial-custom-plant')
  })

  it('never clashes with a built-in perennial, a vegetable or a custom plant id', () => {
    expect(CUSTOM_PERENNIAL_ID_PREFIX.startsWith(PERENNIAL_ID_PREFIX)).toBe(true)
    for (const perennial of PERENNIALS) {
      expect(perennial.id.startsWith(CUSTOM_PERENNIAL_ID_PREFIX), perennial.id).toBe(false)
      const id = newCustomPerennialId(perennial.name, [])
      expect(id.startsWith(CUSTOM_PERENNIAL_ID_PREFIX)).toBe(true)
      expect(PERENNIALS.some((p) => p.id === id)).toBe(false)
    }
    for (const plant of PLANTS) {
      expect(newCustomPerennialId(plant.name, [])).not.toBe(plant.id)
    }
    expect(newCustomPlantId('Rose', [])).toBe(`${CUSTOM_PLANT_ID_PREFIX}rose`)
    expect(newCustomPerennialId('Rose', [])).not.toBe(newCustomPlantId('Rose', []))
  })
})

describe('the combined perennial lookup', () => {
  it('is the built-in list with no custom perennials', () => {
    expect(BUILT_IN_CATALOG.perennials).toEqual(PERENNIALS)
    expect(BUILT_IN_CATALOG.customPerennialIds.size).toBe(0)
  })

  it('sorts custom perennials among the built-ins, ignoring case', () => {
    const names = CATALOG.perennials.map((p) => p.name)
    expect(names.length).toBe(PERENNIALS.length + 2)
    expect(names.slice(0, 2)).toEqual(['Apple tree', 'aster'])
    expect(names.indexOf('Rose')).toBe(names.indexOf('Potentilla (shrubby cinquefoil)') + 1)
    const sorted = [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
    expect(names).toEqual(sorted)
  })

  it('finds both kinds by id, knows which are custom, and lists chosen ones in order', () => {
    expect(findPerennial(CATALOG, ROSE.id)).toBe(ROSE)
    expect(findPerennial(CATALOG, 'perennial-lilac')?.name).toBe('Lilac')
    expect(findPerennial(BUILT_IN_CATALOG, ROSE.id)).toBeUndefined()
    expect(isCustomPerennial(CATALOG, ROSE.id)).toBe(true)
    expect(isCustomPerennial(CATALOG, 'perennial-lilac')).toBe(false)
    expect(
      chosenPerennials(CATALOG, [ROSE.id, 'perennial-lilac', 'tomato', ASTER.id, ROSE.id]).map((p) => p.id),
    ).toEqual([ASTER.id, 'perennial-lilac', ROSE.id])
  })

  it('never lets a custom perennial replace a built-in one', () => {
    const catalog = buildCatalog([], [{ ...ROSE, id: 'perennial-lilac', name: 'Fake' }])
    expect(findPerennial(catalog, 'perennial-lilac')?.name).toBe('Lilac')
    expect(catalog.perennials).toEqual(PERENNIALS)
  })

  it('counts as a plan input, and lists on the Notes page tagged as a perennial', () => {
    const selection = { selectedPlantIds: [], fallCropPlantIds: [], perennialIds: [ROSE.id] }
    expect(hasPlanInputs({ lastFrost: '2027-05-05' }, selection, CATALOG)).toBe(true)
    expect(hasPlanInputs({ lastFrost: '2027-05-05' }, selection)).toBe(false)
    expect(plantsForYear({}, '2027', ['tomato'], CATALOG, [ROSE.id])).toEqual([
      { id: ROSE.id, name: 'Rose', perennial: true },
      { id: 'tomato', name: 'Tomato' },
    ])
  })
})

describe('care for a custom perennial', () => {
  const SETTINGS = { lastFrost: '2027-05-05', firstFrost: '2027-10-07' }

  it('counts spring tasks from the last frost and fall tasks from the first, as entered', () => {
    expect(careEvents([ROSE], SETTINGS)).toEqual({
      events: [
        {
          kind: 'perennialCare',
          perennialId: ROSE.id,
          action: 'prune',
          title: 'Prune',
          detail: 'Above an outward bud.',
          // 4 to 2 weeks before May 5.
          start: '2027-04-07',
          end: '2027-04-21',
        },
        {
          kind: 'perennialCare',
          perennialId: ROSE.id,
          action: 'mulch',
          title: 'Mulch (over the graft, every 2–3 years)',
          start: '2027-10-07',
          end: '2027-10-21',
        },
      ],
      warnings: [],
    })
  })

  it('crosses month and year boundaries, and a leap day, without shifting', () => {
    const winter: Perennial = {
      ...ASTER,
      care: [
        { action: 'prune', relativeTo: 'lastFrost', weeks: { from: -2, to: 0 } },
        { action: 'water', relativeTo: 'firstFrost', weeks: { from: 1, to: 2 } },
      ],
    }
    const { events } = careEvents([winter], { lastFrost: '2028-03-14', firstFrost: '2028-12-20' })
    expect(events.map((e) => [e.action, e.start, e.end])).toEqual([
      ['prune', '2028-02-29', '2028-03-14'],
      ['water', '2028-12-27', '2029-01-03'],
    ])
  })

  it('skips fall tasks without a first fall frost, naming the perennial', () => {
    const { events, warnings } = careEvents([ROSE], { lastFrost: '2027-05-05' })
    expect(events.map((e) => e.action)).toEqual(['prune'])
    expect(warnings).toEqual([
      'Fall care for Rose skipped because no first fall frost date is set.',
    ])
  })

  it('joins the agenda, labelled and described from the catalog, and in the calendar file', () => {
    const agenda = buildAgenda(SETTINGS, {
      selectedPlantIds: [],
      perennialIds: [ROSE.id],
      fertilize: { enabled: false, everyWeeks: 2 },
      catalog: CATALOG,
    })
    if (agenda.status !== 'ready') throw new Error(`expected a schedule, got ${agenda.status}`)
    expect(agenda.perennialCount).toBe(1)
    const events = agenda.groups.flatMap((g) => g.events)
    const [prune, mulch] = events as CareEvent[]
    expect(eventLabel(prune, CATALOG)).toBe('Rose: Prune')
    expect(eventLabel(mulch, CATALOG)).toBe('Rose: Mulch (over the graft, every 2–3 years)')
    expect(eventSubject(prune, CATALOG)).toBe('Rose')
    expect(eventTips(prune, CATALOG)).toBe('Above an outward bud. Feed in spring.')
    expect(perennialName(ROSE.id, CATALOG)).toBe('Rose')
    // Without the catalog it's unknown, like a perennial that was deleted.
    expect(perennialName(ROSE.id, BUILT_IN_CATALOG)).toBe(ROSE.id)

    expect(taskKey(prune)).toBe('perennial-custom-rose-prune-2027')
    expect(isTaskKey(taskKey(mulch))).toBe(true)
    expect(doneAnnouncement(prune, true, CATALOG)).toBe('Rose: Prune marked done.')

    const ics = buildIcs(events, CATALOG, { now: new Date(Date.UTC(2026, 11, 19)) })
    expect(ics).toContain('SUMMARY:Rose: Prune – perennial care')
    expect(ics).toContain('DESCRIPTION:Window: Apr 7 – Apr 21\\, 2027\\nAbove an outward bud. Feed in \r\n spring.')
    expect(ics).toContain('UID:perennial-custom-rose-mulch-2027@garden-planner')
    expect(ics).toContain('DTSTART;VALUE=DATE:20270407')
  })

  it('leaves the agenda incomplete when the only perennial chosen is unknown', () => {
    const agenda = buildAgenda(SETTINGS, { selectedPlantIds: [], perennialIds: [ROSE.id] })
    expect(agenda).toEqual({ status: 'incomplete', missingLastFrost: false, missingPlants: true })
  })
})

function row(fields: Partial<CareTaskFields> & { key: string }): CareTaskFields {
  return {
    action: 'prune',
    relativeTo: 'lastFrost',
    from: '-4',
    to: '-2',
    everyYears: '',
    detail: '',
    ...fields,
  }
}

function form(fields: Partial<CustomPerennialFields> = {}): CustomPerennialFields {
  return { name: 'Peony', notes: '', tasks: [row({ key: 't1' })], ...fields }
}

describe('the form fields', () => {
  it('starts with a name, no notes and one task row', () => {
    expect(emptyCustomPerennialFields()).toEqual({
      name: '',
      notes: '',
      tasks: [row({ key: 't1', action: 'cutBack', from: '', to: '' })],
    })
  })

  it('adds a row with the next unused action and a new key', () => {
    const tasks = [row({ key: 't1', action: 'cutBack' }), row({ key: 't3', action: 'prune' })]
    expect(newCareTaskFields(tasks)).toMatchObject({ key: 't4', action: 'divide', from: '', to: '' })
    expect(newCareTaskFields([])).toMatchObject({ key: 't1', action: 'cutBack' })
  })

  it('fills in an existing perennial, and reads back the same', () => {
    const fields = customPerennialFieldsOf(ROSE)
    expect(fields).toEqual({
      name: 'Rose',
      notes: 'Feed in spring.',
      tasks: [
        row({ key: 't1', detail: 'above an outward bud' }),
        row({ key: 't2', action: 'mulch', relativeTo: 'firstFrost', from: '0', to: '2', everyYears: '2–3', detail: 'over the graft' }),
      ],
    })
    const result = checkCustomPerennialFields(fields, CATALOG, ROSE.id)
    if (!result.ok) throw new Error('expected the form to pass')
    expect(sameCustomPerennial(result.settings, ROSE)).toBe(true)
  })
})

describe('parseEveryYears', () => {
  it.each<[string, { from: number; to: number } | undefined]>([
    ['3', { from: 3, to: 3 }],
    [' 3–5 ', { from: 3, to: 5 }],
    ['3-5', { from: 3, to: 5 }],
    ['3 to 5', { from: 3, to: 5 }],
    ['2', { from: 2, to: 2 }],
    ['20', { from: 20, to: 20 }],
  ])('reads %j', (text, range) => {
    expect(parseEveryYears(text)).toEqual({ range })
  })

  it('reads blank as every year', () => {
    expect(parseEveryYears('  ')).toEqual({})
  })

  it.each(['1', '21', '5-3', 'often', '3.5', '-3', '3 or 4'])('refuses %j', (text) => {
    expect(parseEveryYears(text)).toBeUndefined()
  })
})

describe('checkCustomPerennialFields', () => {
  it('turns good fields into settings: trimmed, a minus sign read, optional parts left out', () => {
    const result = checkCustomPerennialFields(
      form({
        name: '  Climbing  rose ',
        notes: ' Feed. ',
        tasks: [
          row({ key: 't1', from: '−4', to: '-2', detail: '  above a bud ' }),
          row({ key: 't2', action: 'divide', relativeTo: 'firstFrost', from: '-6', to: '-4', everyYears: '4' }),
        ],
      }),
      CATALOG,
    )
    expect(result).toEqual({
      ok: true,
      settings: {
        name: 'Climbing rose',
        notes: 'Feed.',
        care: [
          { action: 'prune', relativeTo: 'lastFrost', weeks: { from: -4, to: -2 }, detail: 'above a bud' },
          { action: 'divide', relativeTo: 'firstFrost', weeks: { from: -6, to: -4 }, everyYears: { from: 4, to: 4 } },
        ],
      },
    })
  })

  it('needs a name, unique among built-in and custom perennials', () => {
    const errors = (name: string, editingId?: string) => {
      const result = checkCustomPerennialFields(form({ name }), CATALOG, editingId)
      return result.ok ? undefined : result.errors.name
    }
    expect(errors('  ')).toBe(EMPTY_PERENNIAL_NAME_ERROR)
    expect(errors('lilac')).toBe(duplicatePerennialNameError('Lilac'))
    expect(errors(' ROSE ')).toBe(duplicatePerennialNameError('Rose'))
    expect(errors('Rose', ROSE.id)).toBeUndefined()
    // A vegetable's name is fine: perennials are a separate list.
    expect(errors('Tomato')).toBeUndefined()
  })

  it('needs at least one task', () => {
    expect(checkCustomPerennialFields(form({ tasks: [] }), CATALOG)).toEqual({
      ok: false,
      errors: { tasks: NO_CARE_TASKS_ERROR },
    })
  })

  it.each<[string, Partial<CareTaskFields>, string]>([
    ['a blank week', { to: '' }, 'Prune: enter both the earliest and the latest week.'],
    ['letters', { from: 'four' }, 'Prune: enter whole numbers of weeks from -26 to 26.'],
    ['a week past 26', { from: '-27' }, 'Prune: enter whole numbers of weeks from -26 to 26.'],
    ['a fraction', { to: '1.5' }, 'Prune: enter whole numbers of weeks from -26 to 26.'],
    ['weeks the wrong way round', { from: '2', to: '1' }, 'Prune: the earliest week has to be on or before the latest.'],
  ])('reports %s on the row’s weeks', (_, fields, message) => {
    const result = checkCustomPerennialFields(form({ tasks: [row({ key: 't1', ...fields })] }), CATALOG)
    expect(result).toEqual({ ok: false, errors: { rows: { t1: { weeks: message } } } })
  })

  it('reports a bad how-often and an over-long detail on their own fields', () => {
    const result = checkCustomPerennialFields(
      form({ tasks: [row({ key: 't1', everyYears: '1', detail: 'x'.repeat(46) })] }),
      CATALOG,
    )
    expect(result).toEqual({
      ok: false,
      errors: {
        rows: {
          t1: {
            everyYears: 'Prune: enter how many years, such as 3 or 3–5, from 2 to 20. Leave it blank for every year.',
            detail: 'Prune: keep the detail to 45 characters or fewer.',
          },
        },
      },
    })
  })

  it('reports a repeated action on the later row only', () => {
    const result = checkCustomPerennialFields(
      form({ tasks: [row({ key: 't1' }), row({ key: 't2', action: 'water' }), row({ key: 't5' })] }),
      CATALOG,
    )
    expect(result).toEqual({
      ok: false,
      errors: {
        rows: {
          t5: { action: 'Prune is already used by another task. Choose a different action, or remove this task.' },
        },
      },
    })
  })
})

describe('adding, editing and deleting', () => {
  const settings = { name: ROSE.name, notes: ROSE.notes, care: ROSE.care }

  it('adds a perennial that isn’t in the garden yet, with a new id each time', () => {
    const { state, id } = addCustomPerennial(defaultState(), settings)
    expect(id).toBe(ROSE.id)
    expect(state.customPerennials).toEqual([ROSE])
    expect(state.perennialIds).toEqual([])
    const second = addCustomPerennial(state, { ...settings, name: 'Rose!' })
    expect(second.id).toBe('perennial-custom-rose-2')
  })

  it('edits a perennial in place, keeping its id', () => {
    const start = { ...defaultState(), customPerennials: [ROSE, ASTER] }
    const next = editCustomPerennial(start, ROSE.id, { ...settings, name: 'Climbing rose' })
    expect(next.customPerennials).toEqual([{ ...ROSE, name: 'Climbing rose' }, ASTER])
  })

  it('deletes a perennial with its choice, done tasks and notes, matching whole ids only', () => {
    const rose2: Perennial = { ...ROSE, id: 'perennial-custom-rose-2', name: 'Rose (2)' }
    const start: AppState = {
      ...defaultState(),
      customPerennials: [ROSE, rose2],
      perennialIds: ['perennial-lilac', ROSE.id, rose2.id],
      done: [
        'perennial-custom-rose-prune-2027',
        'perennial-custom-rose-mulch-2028',
        'perennial-custom-rose-2-prune-2027',
        'perennial-lilac-prune-2027',
        'tomato-startIndoors-2027',
      ],
      notes: {
        '2027': {
          general: 'Dry.',
          plants: {
            [ROSE.id]: { worked: 'Yes', change: '' },
            [rose2.id]: { worked: 'Fine', change: '' },
          },
        },
      },
    }
    const next = deleteCustomPerennial(start, ROSE.id)
    expect(next.customPerennials).toEqual([rose2])
    expect(next.perennialIds).toEqual(['perennial-lilac', rose2.id])
    expect(next.done).toEqual([
      'perennial-custom-rose-2-prune-2027',
      'perennial-lilac-prune-2027',
      'tomato-startIndoors-2027',
    ])
    expect(next.notes).toEqual({
      '2027': { general: 'Dry.', plants: { [rose2.id]: { worked: 'Fine', change: '' } } },
    })
  })

  it('matches done keys to a perennial by its whole id', () => {
    expect(isTaskForPerennial('perennial-custom-rose-prune-2027', ROSE.id)).toBe(true)
    expect(isTaskForPerennial('perennial-custom-rose-2-prune-2027', ROSE.id)).toBe(false)
    expect(isTaskForPerennial('perennial-custom-rose-prune-prune-2027', ROSE.id)).toBe(false)
    expect(isTaskForPerennial('perennial-custom-rose-prune-2027', 'perennial-custom-rose-prune')).toBe(false)
    expect(isTaskForPerennial('perennial-custom-rose-weed-2027', ROSE.id)).toBe(false)
  })

  it('says what deleting removes', () => {
    expect(deletePerennialQuestion('Rose')).toBe(
      'Delete Rose? This also removes it from your plan, along with its done tasks and its notes from every year.',
    )
  })
})
