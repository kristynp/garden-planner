// App states the browser checks load before the page does (see openApp in ./app.ts). The
// seeded state is typed as the app's AppState, so it can't drift from the stored shape
// unnoticed; seed.spec.ts also checks the app keeps every part of it on load.

import type { Slot } from '../../src/lib/hydroUnits'
import type { AppState } from '../../src/lib/storage'

/** The date the browser's clock is fixed to, so the schedule and screenshots don't change. */
export const TODAY = '2027-03-15'

/** 36 empty slots (a 6 × 6 unit) with some filled in, by index (0 is level 1, slot 1). */
function slots(filled: Record<number, Slot>): Slot[] {
  return Array.from({ length: 36 }, (_, i) => filled[i] ?? null)
}

const catalog = (id: string): Slot => ({ kind: 'catalog', id })
const entry = (id: string): Slot => ({ kind: 'entry', id })

export const SEEDED_STATE: AppState = {
  settings: { lastFrost: '2027-05-10', firstFrost: '2027-10-05' },
  selectedPlantIds: [
    'tomato',
    'pepper',
    'bottle-gourd',
    'lettuce',
    'pea',
    'garlic',
    'custom-tomatillo',
  ],
  fallCropPlantIds: ['lettuce', 'pea'],
  perennialIds: [
    'perennial-daylily',
    'perennial-lilac',
    'perennial-yarrow',
    'perennial-custom-rhubarb',
  ],
  view: 'list',
  done: ['tomato-startIndoors-2027', 'pepper-startIndoors-2027', 'perennial-yarrow-cutBack-2027'],
  showCompleted: true,
  notes: {
    '2026': {
      general: 'Late frost in May. Cover the tomatoes next time.',
      plants: {
        tomato: { worked: 'Cherry tomatoes did well on the south fence.', change: 'Prune earlier.' },
        'bottle-gourd': { worked: 'Two gourds dried well.', change: 'Start a week earlier.' },
      },
    },
    '2027': {
      general: 'Trying a new bed by the shed this year.',
      plants: {
        pepper: { worked: '', change: 'Use bigger pots indoors.' },
        'perennial-lilac': { worked: 'Bloomed well after last year’s pruning.', change: '' },
      },
    },
  },
  fertilize: { enabled: true, everyWeeks: 2 },
  hydroponics: {
    units: [
      {
        id: 'u1',
        name: 'Kitchen tower',
        nutrient: 'low',
        levels: 6,
        slotsPerLevel: 6,
        slots: slots({ 0: catalog('lettuce'), 1: catalog('lettuce'), 2: catalog('basil'), 7: entry('p1') }),
      },
      {
        id: 'u2',
        name: 'Basement tower',
        nutrient: 'high',
        levels: 6,
        slotsPerLevel: 6,
        slots: slots({ 0: catalog('tomato'), 1: catalog('pepper'), 6: catalog('strawberry') }),
      },
    ],
    plants: [
      { id: 'p1', name: 'Red sails lettuce', notes: 'Bolts in the warm corner.' },
      { id: 'p2', name: 'Basil', notes: 'Pinch weekly.' },
    ],
    notes: 'Top up the reservoirs every Sunday.',
  },
  customPlants: [
    {
      id: 'custom-tomatillo',
      name: 'Tomatillo',
      feeding: 'moderate',
      startIndoors: { from: -8, to: -6 },
      transplant: { from: 1, to: 2 },
      notes: 'Plant two for pollination.',
    },
  ],
  customPerennials: [
    {
      id: 'perennial-custom-rhubarb',
      name: 'Rhubarb',
      notes: 'Don’t harvest in the first year.',
      care: [
        {
          action: 'mulch',
          relativeTo: 'firstFrost',
          weeks: { from: 0, to: 2 },
          detail: 'with compost',
        },
        {
          action: 'divide',
          relativeTo: 'lastFrost',
          weeks: { from: -4, to: -2 },
          everyYears: { from: 5, to: 6 },
        },
      ],
    },
  ],
}
