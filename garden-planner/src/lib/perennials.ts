// Perennials: plants that come back every year, with yearly care tasks (cutting back,
// pruning, dividing and so on) instead of planting steps. Each task's timing is a week
// range counted from the last spring frost or the first fall frost, used exactly as
// entered, and repeats every year. See lib/perennialCare for the schedule.
//
// Perennials are separate from the vegetable plants (lib/plants): they aren't in the
// Spring/Fall plant picker, plant health or hydroponics. The user can add their own (see
// lib/customPerennials); lib/catalog combines both, so look perennials up there.

import type { WeekRange } from './plants'

/**
 * What a care task asks for. Only the actions the catalog needs:
 * - cutBack: remove old or dead leaves and stems (grasses, perennials, bulbs' foliage).
 * - prune: shape or thin woody plants (trees and shrubs).
 * - divide: lift and split a crowded clump.
 * - deadhead: remove spent flowers.
 * - mulch: cover the crowns for winter.
 * - water: a deep watering before the ground freezes (trees and evergreens in dry winters).
 */
export type CareAction = 'cutBack' | 'prune' | 'divide' | 'deadhead' | 'mulch' | 'water'

/** Which frost date a care task is counted from. */
export type FrostAnchor = 'lastFrost' | 'firstFrost'

/** A span of years, `from <= to`, e.g. every 3 to 5 years. */
export type YearRange = { from: number; to: number }

export type CareTask = {
  action: CareAction
  relativeTo: FrostAnchor
  /** Weeks from the frost date: negative = before, positive = after. */
  weeks: WeekRange
  /**
   * For tasks that aren't needed every year (such as dividing). The task still appears
   * every year, labelled with how often it is needed, so the user decides.
   */
  everyYears?: YearRange
  /** A few words shown with the action, e.g. "right after flowering". */
  detail?: string
}

export type Perennial = {
  /** Starts with PERENNIAL_ID_PREFIX, so it never clashes with a plant id. */
  id: string
  name: string
  notes: string
  /** At most one task per action, so each task's done key is unique (see taskKey). */
  care: readonly CareTask[]
}

/** Every perennial id starts with this; no vegetable or custom plant id does (tests check). */
export const PERENNIAL_ID_PREFIX = 'perennial-'

/** Every care action, in form order. */
export const CARE_ACTIONS: readonly CareAction[] = [
  'cutBack',
  'prune',
  'divide',
  'deadhead',
  'mulch',
  'water',
]

export const CARE_ACTION_LABELS: Record<CareAction, string> = {
  cutBack: 'Cut back',
  prune: 'Prune',
  divide: 'Divide',
  deadhead: 'Deadhead',
  mulch: 'Mulch',
  water: 'Water',
}

// General gardening guidelines; adjust for local conditions.
// Keep entries in alphabetical order by name (a test checks this).
export const PERENNIALS: readonly Perennial[] = [
  {
    id: 'perennial-apple-tree',
    name: 'Apple tree',
    notes:
      'Prune while dormant: take out dead, crossing and inward-growing branches and upright water sprouts. Thin young fruit to one per cluster in early summer for bigger apples. Water deeply in dry spells.',
    care: [
      {
        action: 'prune',
        relativeTo: 'lastFrost',
        weeks: { from: -8, to: -4 },
        detail: 'while dormant, before buds open',
      },
      {
        action: 'water',
        relativeTo: 'firstFrost',
        weeks: { from: 0, to: 4 },
        detail: 'deeply, before the ground freezes',
      },
    ],
  },
  {
    id: 'perennial-blue-grama',
    name: 'Blue grama grass',
    notes:
      'Warm-season native grass: it greens up late in spring, so don’t mistake it for dead. Very drought tolerant; needs little water and no feeding once established.',
    care: [
      {
        action: 'cutBack',
        relativeTo: 'lastFrost',
        weeks: { from: -4, to: -1 },
        detail: 'to about 2 inches, before new growth',
      },
    ],
  },
  {
    id: 'perennial-chicago-hardy-fig',
    name: 'Chicago Hardy fig',
    notes:
      'In cold winters the top often dies back, but the roots survive under a thick mulch and it fruits on new growth the same summer. Wait for new shoots before judging what died. In a pot, move it to an unheated garage or shed once the leaves drop.',
    care: [
      {
        action: 'prune',
        relativeTo: 'lastFrost',
        weeks: { from: 2, to: 6 },
        detail: 'winter-killed wood, once buds show',
      },
      {
        action: 'mulch',
        relativeTo: 'firstFrost',
        weeks: { from: 0, to: 3 },
        detail: 'pile thick over the roots and base',
      },
    ],
  },
  {
    id: 'perennial-coral-bells',
    name: 'Coral bells (Heuchera)',
    notes:
      'Grown for its leaves; the flower stalks are a bonus. Frost can heave the shallow crowns out of the ground, so press them back in spring. When a clump gets woody and bare in the middle, divide it and replant the pieces a little deeper.',
    care: [
      {
        action: 'cutBack',
        relativeTo: 'lastFrost',
        weeks: { from: -2, to: 2 },
        detail: 'only tattered winter leaves',
      },
      {
        action: 'divide',
        relativeTo: 'lastFrost',
        weeks: { from: 0, to: 4 },
        everyYears: { from: 3, to: 4 },
        detail: 'when the center turns woody',
      },
      {
        action: 'mulch',
        relativeTo: 'firstFrost',
        weeks: { from: 0, to: 4 },
        detail: 'around the crowns, against heaving',
      },
    ],
  },
  {
    id: 'perennial-daylily',
    name: 'Daylily',
    notes:
      'Each flower lasts a day, and a stalk opens many over a few weeks. Tough and drought tolerant once settled; it blooms best in full sun. Pulling off spent stalks keeps the clump tidy and stops seed pods forming.',
    care: [
      {
        action: 'deadhead',
        relativeTo: 'lastFrost',
        weeks: { from: 10, to: 16 },
        detail: 'cut spent flower stalks at the base',
      },
      {
        action: 'divide',
        relativeTo: 'lastFrost',
        weeks: { from: -2, to: 2 },
        everyYears: { from: 3, to: 5 },
        detail: 'only if crowded or blooming less',
      },
      {
        action: 'cutBack',
        relativeTo: 'firstFrost',
        weeks: { from: 0, to: 3 },
        detail: 'yellowed leaves, to a few inches',
      },
    ],
  },
  {
    id: 'perennial-mugo-pine',
    name: 'Dwarf mugo pine',
    notes:
      'Needs little care. To keep it compact, snap the soft new shoots ("candles") back by about half while they are still growing; never cut into old bare wood, which won’t sprout again. Evergreens lose water all winter, so water deeply in dry spells when the ground isn’t frozen.',
    care: [
      {
        action: 'prune',
        relativeTo: 'lastFrost',
        weeks: { from: 2, to: 5 },
        detail: 'optional: pinch new candles by half',
      },
      {
        action: 'water',
        relativeTo: 'firstFrost',
        weeks: { from: 0, to: 4 },
        detail: 'deeply, before the ground freezes',
      },
    ],
  },
  {
    id: 'perennial-foxtail-lily',
    name: 'Foxtail lily (Eremurus)',
    notes:
      'Leaves die back after it flowers in early summer; leave them until they yellow. Young shoots can be hurt by late spring frosts, so cover them on frosty nights. The roots are brittle: don’t dig close by.',
    care: [
      {
        action: 'cutBack',
        relativeTo: 'lastFrost',
        weeks: { from: 10, to: 14 },
        detail: 'only after the leaves turn yellow',
      },
      {
        action: 'mulch',
        relativeTo: 'firstFrost',
        weeks: { from: 0, to: 3 },
        detail: 'lightly, over the crowns',
      },
    ],
  },
  {
    id: 'perennial-giant-allium',
    name: 'Giant allium (ornamental onion)',
    notes:
      'The leaves often yellow around flowering time; leave them until they wither, since they feed next year’s bulb. The dry seed heads can stay for show. Bulbs rot in soggy soil.',
    care: [
      {
        action: 'cutBack',
        relativeTo: 'lastFrost',
        weeks: { from: 6, to: 10 },
        detail: 'only after the leaves turn yellow',
      },
    ],
  },
  {
    id: 'perennial-hosta',
    name: 'Hosta',
    notes:
      'Shade lover. Slugs and deer are its main pests. New shoots come up late in spring, so mark where clumps are to avoid digging into them. Divide as the shoots poke up, before the leaves unfurl.',
    care: [
      {
        action: 'divide',
        relativeTo: 'lastFrost',
        weeks: { from: -2, to: 2 },
        everyYears: { from: 3, to: 5 },
        detail: 'as shoots appear, before leaves open',
      },
      {
        action: 'cutBack',
        relativeTo: 'firstFrost',
        weeks: { from: 0, to: 3 },
        detail: 'leaves, once frost turns them soft',
      },
    ],
  },
  {
    id: 'perennial-ice-plant',
    name: 'Ice plant (hardy, Delosperma)',
    notes:
      'Evergreen succulent groundcover. Wet winter soil kills it more often than cold does, so give it sharp drainage and a gravel mulch, not bark or compost. Water sparingly.',
    care: [
      {
        action: 'cutBack',
        relativeTo: 'lastFrost',
        weeks: { from: 1, to: 4 },
        detail: 'only winter-damaged stems',
      },
    ],
  },
  {
    id: 'perennial-iris',
    name: 'Iris (bearded)',
    notes:
      'Plant rhizomes with their tops just showing, and don’t mulch over them. Leave green leaves until they yellow: they feed next year’s flowers. Clearing dead leaves in fall removes iris borer eggs.',
    care: [
      {
        action: 'deadhead',
        relativeTo: 'lastFrost',
        weeks: { from: 4, to: 8 },
        detail: 'cut spent stalks low; keep the leaves',
      },
      {
        action: 'divide',
        relativeTo: 'firstFrost',
        weeks: { from: -10, to: -6 },
        everyYears: { from: 3, to: 5 },
        detail: 'only if crowded',
      },
      {
        action: 'cutBack',
        relativeTo: 'firstFrost',
        weeks: { from: 0, to: 3 },
        detail: 'only yellow or brown leaves',
      },
    ],
  },
  {
    id: 'perennial-jerusalem-artichoke',
    name: 'Jerusalem artichoke (sunchoke)',
    notes:
      'Grows 6 to 10 feet tall, so keep the patch on the north side where it won’t shade other plants. Spreads hard and any tuber left in the ground comes back, so give it a bed of its own. Dig tubers once the first fall frosts sweeten them, and on through winter, leaving a few to grow next year.',
    care: [
      {
        // Yearly (no everyYears): a patch left alone gets crowded within a season or two.
        action: 'divide',
        relativeTo: 'lastFrost',
        weeks: { from: -4, to: -1 },
        detail: 'thin crowded tubers; eat or replant',
      },
      {
        action: 'cutBack',
        relativeTo: 'firstFrost',
        weeks: { from: 0, to: 3 },
        detail: 'frost-killed stalks; start digging tubers',
      },
    ],
  },
  {
    id: 'perennial-jupiters-beard',
    name: 'Jupiter’s beard (Centranthus)',
    notes:
      'Seeds itself freely; deadheading keeps seedlings down and brings more flowers. Likes poor, dry, well-drained soil; rich soil makes it floppy.',
    care: [
      {
        action: 'cutBack',
        relativeTo: 'lastFrost',
        weeks: { from: -2, to: 1 },
        detail: 'old stems, as new growth starts',
      },
      {
        action: 'deadhead',
        relativeTo: 'lastFrost',
        weeks: { from: 6, to: 10 },
        detail: 'after the first flush of flowers',
      },
    ],
  },
  {
    id: 'perennial-lilac',
    name: 'Lilac',
    notes:
      'Blooms on last year’s wood: pruning in fall, winter or early spring cuts off the flower buds. Each year, take a few of the oldest stems out at ground level to keep it vigorous, and remove unwanted suckers.',
    care: [
      {
        action: 'prune',
        relativeTo: 'lastFrost',
        weeks: { from: 3, to: 6 },
        detail: 'right after flowering',
      },
    ],
  },
  {
    id: 'perennial-mexican-feather-grass',
    name: 'Mexican feather grass',
    notes:
      'Cool-season grass. Seeds itself readily and is invasive in some regions: pull unwanted seedlings, and cut seed heads before they ripen if it spreads. Very drought tolerant.',
    care: [
      {
        action: 'cutBack',
        relativeTo: 'lastFrost',
        weeks: { from: -4, to: -1 },
        detail: 'comb out dead blades; don’t shear low',
      },
    ],
  },
  {
    id: 'perennial-manzanita',
    name: 'Mock bearberry manzanita',
    notes:
      'Evergreen groundcover that needs sharp drainage. Don’t fertilize it or overwater it in summer. Winter sun and wind can brown the leaves; a deep watering before the ground freezes helps.',
    care: [
      {
        action: 'prune',
        relativeTo: 'lastFrost',
        weeks: { from: 2, to: 6 },
        detail: 'only dead or winter-burned tips',
      },
      {
        action: 'water',
        relativeTo: 'firstFrost',
        weeks: { from: 0, to: 4 },
        detail: 'deeply, before the ground freezes',
      },
    ],
  },
  {
    id: 'perennial-sunflower',
    name: 'Perennial sunflower',
    notes:
      'Spreads by its roots; divide or edge it to keep it in bounds. Cutting stems back by a third in early summer gives shorter, sturdier plants. Stalks can stand over winter for birds.',
    care: [
      {
        action: 'cutBack',
        relativeTo: 'lastFrost',
        weeks: { from: -4, to: -1 },
        detail: 'last year’s stalks, to the ground',
      },
      {
        action: 'divide',
        relativeTo: 'lastFrost',
        weeks: { from: -2, to: 2 },
        everyYears: { from: 3, to: 4 },
        detail: 'only if crowded',
      },
    ],
  },
  {
    id: 'perennial-potentilla',
    name: 'Potentilla (shrubby cinquefoil)',
    notes:
      'Flowers on new wood, so spring pruning costs no flowers. Every few years, cut about a third of the oldest stems to the ground to renew it. Drought tolerant once established.',
    care: [
      {
        action: 'prune',
        relativeTo: 'lastFrost',
        weeks: { from: -4, to: 0 },
        detail: 'before new growth; oldest stems first',
      },
    ],
  },
  {
    id: 'perennial-sand-cherry',
    name: 'Sand cherry',
    notes:
      'Blooms in early spring on last year’s wood, so prune just after flowering. Remove suckers from the base to keep it tidy. Drought tolerant once established.',
    care: [
      {
        action: 'prune',
        relativeTo: 'lastFrost',
        weeks: { from: 1, to: 4 },
        detail: 'right after flowering',
      },
    ],
  },
  {
    id: 'perennial-stonecrop',
    name: 'Stonecrop (sedum)',
    notes:
      'Leave the dry flower heads standing over winter. If tall kinds flop, pinch the stems back by half in late spring. Needs well-drained soil and no feeding.',
    care: [
      {
        action: 'cutBack',
        relativeTo: 'lastFrost',
        weeks: { from: -4, to: -1 },
        detail: 'old stems, before new growth',
      },
      {
        action: 'divide',
        relativeTo: 'lastFrost',
        weeks: { from: -2, to: 2 },
        everyYears: { from: 3, to: 4 },
        detail: 'only if the center flops open',
      },
    ],
  },
  {
    id: 'perennial-torch-lily',
    name: 'Torch lily (Kniphofia)',
    notes:
      'Leave the leaves on over winter to protect the crown; tying them together over it helps shed water. Needs well-drained soil, especially in winter.',
    care: [
      {
        action: 'cutBack',
        relativeTo: 'lastFrost',
        weeks: { from: 0, to: 3 },
        detail: 'only dead leaves, once new growth shows',
      },
      {
        action: 'deadhead',
        relativeTo: 'lastFrost',
        weeks: { from: 8, to: 14 },
        detail: 'cut spent spikes at the base',
      },
    ],
  },
  {
    id: 'perennial-yarrow',
    name: 'Yarrow',
    notes:
      'Thrives in poor, dry soil; rich soil or feeding makes it floppy. Cutting faded flowers back to side buds brings a second round of bloom. Spreads, so divide it when the center dies out.',
    care: [
      {
        action: 'cutBack',
        relativeTo: 'lastFrost',
        weeks: { from: -4, to: -1 },
        detail: 'last year’s stems, before new growth',
      },
      {
        action: 'deadhead',
        relativeTo: 'lastFrost',
        weeks: { from: 6, to: 10 },
        detail: 'after the first flush, for more flowers',
      },
      {
        action: 'divide',
        relativeTo: 'lastFrost',
        weeks: { from: -2, to: 2 },
        everyYears: { from: 3, to: 4 },
        detail: 'only if the center dies out',
      },
    ],
  },
]

/** "every 3–5 years", or "every 3 years" when both ends are the same. */
function everyYearsText({ from, to }: YearRange): string {
  return from === to ? `every ${from} years` : `every ${from}–${to} years`
}

/**
 * The action with its detail and how often it's needed: "Prune (right after flowering)",
 * "Divide (only if crowded, every 3–5 years)", or just "Water".
 */
export function careTaskTitle(task: CareTask): string {
  const extras = [task.detail?.trim(), task.everyYears && everyYearsText(task.everyYears)].filter(
    (part): part is string => Boolean(part),
  )
  const action = CARE_ACTION_LABELS[task.action]
  return extras.length === 0 ? action : `${action} (${extras.join(', ')})`
}

const FROST_NAMES: Record<FrostAnchor, string> = {
  lastFrost: 'last spring frost',
  firstFrost: 'first fall frost',
}

function weeks(n: number): string {
  return `${n} ${n === 1 ? 'week' : 'weeks'}`
}

/** "2 weeks before" or "1 week after": a range end other than 0, before the frost's name. */
function weekPoint(n: number): string {
  return n < 0 ? `${weeks(-n)} before` : `${weeks(n)} after`
}

/**
 * When a task is due, in words: "2 to 4 weeks before last spring frost", "1 to 3 weeks
 * after first fall frost", "2 weeks before to 1 week after last spring frost", or with a
 * range end on the frost date itself, "from 4 weeks before last spring frost to the frost
 * date".
 */
export function careWeeksText(task: Pick<CareTask, 'relativeTo' | 'weeks'>): string {
  const frost = FROST_NAMES[task.relativeTo]
  const { from, to } = task.weeks
  if (from === to) return from === 0 ? `on the ${frost}` : `${weekPoint(from)} ${frost}`
  if (to < 0) return `${-to} to ${weeks(-from)} before ${frost}`
  if (from > 0) return `${from} to ${weeks(to)} after ${frost}`
  if (to === 0) return `from ${weekPoint(from)} ${frost} to the frost date`
  if (from === 0) return `from the ${frost} to ${weekPoint(to)}`
  return `${weekPoint(from)} to ${weekPoint(to)} ${frost}`
}

/**
 * A care task's short title on the plan: just the action ("Prune"), so task rows stay
 * short; the detail goes in the task's tips (see careTaskTips). A task that isn't needed
 * every year keeps its full title ("Divide (only if crowded, every 3–5 years)"), since the
 * condition decides whether to do it at all.
 */
export function careEventTitle(task: CareTask): string {
  return task.everyYears === undefined ? CARE_ACTION_LABELS[task.action] : careTaskTitle(task)
}

/**
 * The detail a short title leaves out, as a sentence ("Right after flowering."), or
 * undefined when the title already has it or there is none.
 */
export function careTitleDetail(task: CareTask): string | undefined {
  const detail = task.detail?.trim()
  if (task.everyYears !== undefined || !detail) return undefined
  return `${detail[0].toUpperCase()}${detail.slice(1)}.`
}

/** One line for the Care list on Setup: "Cut back (old stems): 1 to 4 weeks before last spring frost". */
export function careTaskText(task: CareTask): string {
  return `${careTaskTitle(task)}: ${careWeeksText(task)}`
}

/** Adds or removes a perennial from the garden, without duplicates; never mutates `state`. */
export function setPerennialChosen<T extends { perennialIds: readonly string[] }>(
  state: T,
  perennialId: string,
  chosen: boolean,
): T {
  const others = state.perennialIds.filter((id) => id !== perennialId)
  return { ...state, perennialIds: chosen ? [...others, perennialId] : others }
}
