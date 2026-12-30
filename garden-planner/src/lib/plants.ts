/** Weeks relative to a frost date. Negative = before, positive = after. `from <= to`. */
export type WeekRange = { from: number; to: number }

/**
 * A second, fall crop of a spring plant, counted back from the first fall frost
 * (negative = before). Seeds started indoors need a transplant range too.
 */
export type FallCrop = {
  startIndoors?: WeekRange
  transplant?: WeekRange
  directSow?: WeekRange
}

/**
 * How much liquid feed a plant wants over the season: heavy feeders get the most, light
 * feeders little or none (too much nitrogen gives beans and peas leaves instead of pods).
 * Only used for the garden-wide fertilizing tips; see lib/fertilize.
 */
export type FeedingLevel = 'heavy' | 'moderate' | 'light'

export type Plant = {
  id: string
  name: string
  /** Required, so every new plant has to choose one. */
  feeding: FeedingLevel
  /** Relative to the last spring frost. */
  startIndoors?: WeekRange
  /** Relative to the last spring frost. */
  transplant?: WeekRange
  /** Relative to the last spring frost. */
  directSow?: WeekRange
  /** Relative to the first fall frost. For fall-planted crops such as garlic and bulbs. */
  fallPlant?: WeekRange
  /** An optional second crop the user can opt into, relative to the first fall frost. */
  fallCrop?: FallCrop
  /** Days of hardening off before transplant. Defaults to DEFAULT_HARDEN_OFF_DAYS. */
  hardenOffDays?: number
  notes?: string
}

export const DEFAULT_HARDEN_OFF_DAYS = 10

/**
 * Days of hardening off before a fall-crop transplant. Shorter than in spring: late-summer
 * nights are warm, so seedlings mostly need to get used to full sun and wind.
 */
export const FALL_HARDEN_OFF_DAYS = 7

/** Whether a plant can grow a fall crop the user can opt into. */
export function hasFallCrop(plant: Plant): boolean {
  const crop = plant.fallCrop
  return Boolean(crop && (crop.startIndoors || crop.transplant || crop.directSow))
}

// General gardening guidelines; adjust for local conditions.
// Keep entries in alphabetical order by name (a test checks this).
export const PLANTS: readonly Plant[] = [
  {
    id: 'basil',
    name: 'Basil',
    feeding: 'moderate',
    startIndoors: { from: -8, to: -6 },
    transplant: { from: 1, to: 2 },
    notes: 'Very frost-tender.',
  },
  {
    id: 'bok-choy',
    name: 'Bok choy',
    feeding: 'moderate',
    startIndoors: { from: -6, to: -4 },
    transplant: { from: -2, to: 0 },
    directSow: { from: -4, to: -2 },
    fallCrop: { directSow: { from: -8, to: -6 } },
    notes: 'Bolts in heat and long days; sow again in late summer for a fall crop.',
  },
  {
    id: 'bottle-gourd',
    name: 'Bottle gourd (birdhouse/hard-shell)',
    feeding: 'heavy',
    startIndoors: { from: -6, to: -4 },
    transplant: { from: 2, to: 3 },
    notes: 'Long season.',
  },
  {
    id: 'broad-bean',
    name: 'Broad bean (fava)',
    feeding: 'light',
    directSow: { from: -6, to: -4 },
    notes: 'Cold-hardy; sow as soon as the soil can be worked. Struggles in summer heat.',
  },
  {
    id: 'broccoli',
    name: 'Broccoli',
    feeding: 'heavy',
    startIndoors: { from: -8, to: -6 },
    transplant: { from: -2, to: 0 },
    fallCrop: { startIndoors: { from: -16, to: -14 }, transplant: { from: -12, to: -10 } },
  },
  {
    id: 'bush-bean',
    name: 'Bush bean',
    feeding: 'light',
    directSow: { from: 1, to: 3 },
    // Frost-tender, so the fall crop is sown early enough to mature before the first frost.
    fallCrop: { directSow: { from: -12, to: -10 } },
  },
  {
    id: 'cantaloupe',
    name: 'Cantaloupe',
    feeding: 'heavy',
    startIndoors: { from: -4, to: -2 },
    transplant: { from: 2, to: 3 },
    directSow: { from: 2, to: 3 },
    notes:
      'Needs warm soil and a long, hot season (about 80 to 90 days); starting indoors helps in short-season areas. Dislikes root disturbance; use pots you can plant whole.',
  },
  {
    id: 'carrot',
    name: 'Carrot',
    feeding: 'light',
    directSow: { from: -3, to: -1 },
    fallCrop: { directSow: { from: -12, to: -10 } },
  },
  {
    id: 'cucumber',
    name: 'Cucumber',
    feeding: 'heavy',
    startIndoors: { from: -4, to: -3 },
    transplant: { from: 1, to: 2 },
    directSow: { from: 1, to: 2 },
    notes: 'Dislikes root disturbance; use pots you can plant whole.',
  },
  {
    id: 'eggplant',
    name: 'Eggplant',
    feeding: 'heavy',
    startIndoors: { from: -10, to: -8 },
    transplant: { from: 2, to: 3 },
  },
  {
    id: 'foxtail-lily',
    name: 'Foxtail lily (Eremurus)',
    feeding: 'light',
    fallPlant: { from: -3, to: 1 },
    notes:
      'Plant the starfish-shaped crowns in early fall while the soil is still warm, about 6 inches deep in very well-drained soil; handle the brittle roots gently. Flowers in early summer.',
  },
  {
    id: 'garlic',
    name: 'Garlic',
    feeding: 'heavy',
    fallPlant: { from: 0, to: 3 },
    notes:
      'Plant cloves in fall around the first frost, before the ground freezes; harvest next summer.',
  },
  {
    id: 'hyacinth',
    name: 'Hyacinth',
    feeding: 'light',
    fallPlant: { from: -2, to: 2 },
    notes:
      'Plant bulbs pointy end up, about 6 inches deep, once the soil has cooled in fall, so roots can grow before the ground freezes. Flowers in early spring. Wear gloves: the bulbs can irritate skin.',
  },
  {
    id: 'jerusalem-artichoke',
    name: 'Jerusalem artichoke (sunchoke)',
    feeding: 'light',
    directSow: { from: -4, to: -1 },
    notes:
      'Plant tubers on the direct sow dates, 4 to 6 inches deep and 12 to 18 inches apart. Grows 6 to 10 feet tall, so plant on the north side where it won’t shade other crops. Dig tubers after the first fall frosts, which sweeten them, and on through winter. Spreads hard: any tuber left in the ground comes back, so give it a bed of its own.',
  },
  {
    id: 'kohlrabi',
    name: 'Kohlrabi',
    feeding: 'moderate',
    startIndoors: { from: -6, to: -4 },
    transplant: { from: -3, to: -1 },
    directSow: { from: -4, to: -2 },
    fallCrop: { directSow: { from: -10, to: -8 } },
    notes: 'Harvest when the bulb is 2 to 3 inches across; larger ones turn woody.',
  },
  {
    id: 'lettuce',
    name: 'Lettuce',
    feeding: 'moderate',
    startIndoors: { from: -6, to: -4 },
    transplant: { from: -3, to: -1 },
    directSow: { from: -4, to: -2 },
    fallCrop: { directSow: { from: -8, to: -6 } },
  },
  {
    id: 'luffa-gourd',
    name: 'Luffa gourd',
    feeding: 'heavy',
    startIndoors: { from: -6, to: -4 },
    transplant: { from: 2, to: 3 },
    notes:
      'Needs a long warm season, about 150 days; starting indoors is strongly recommended in short-season areas.',
  },
  {
    id: 'onion',
    name: 'Onion',
    feeding: 'heavy',
    startIndoors: { from: -12, to: -10 },
    transplant: { from: -4, to: -2 },
    notes:
      'Cold-hardy. In northern areas, grow long-day or intermediate-day varieties. Sets or purchased transplants go out on the transplant dates.',
  },
  {
    id: 'ornamental-gourd',
    name: 'Ornamental gourd',
    feeding: 'heavy',
    startIndoors: { from: -4, to: -3 },
    transplant: { from: 1, to: 2 },
    directSow: { from: 1, to: 2 },
  },
  {
    id: 'pea',
    name: 'Pea',
    feeding: 'light',
    directSow: { from: -6, to: -4 },
    fallCrop: { directSow: { from: -12, to: -10 } },
  },
  {
    id: 'pepper',
    name: 'Pepper',
    feeding: 'heavy',
    startIndoors: { from: -10, to: -8 },
    transplant: { from: 2, to: 3 },
  },
  {
    id: 'pumpkin',
    name: 'Pumpkin',
    feeding: 'heavy',
    startIndoors: { from: -4, to: -3 },
    transplant: { from: 1, to: 2 },
    directSow: { from: 1, to: 2 },
  },
  {
    id: 'shasta-daisy',
    name: 'Shasta daisy',
    feeding: 'light',
    startIndoors: { from: -10, to: -8 },
    transplant: { from: 0, to: 2 },
    directSow: { from: 0, to: 2 },
    notes:
      'Perennial. Seeds need light to germinate: press them onto the soil surface without covering. Plants grown from seed often flower in their second year.',
  },
  {
    id: 'spinach',
    name: 'Spinach',
    feeding: 'moderate',
    directSow: { from: -6, to: -4 },
    fallCrop: { directSow: { from: -6, to: -4 } },
  },
  {
    id: 'tomato',
    name: 'Tomato',
    feeding: 'heavy',
    startIndoors: { from: -8, to: -6 },
    transplant: { from: 1, to: 2 },
  },
  {
    id: 'tulip',
    name: 'Tulip',
    feeding: 'light',
    fallPlant: { from: 0, to: 4 },
    notes:
      'Plant bulbs pointy end up, about 6 to 8 inches deep, once the soil has cooled in fall and before the ground freezes. Flowers in spring.',
  },
  {
    id: 'winter-savory',
    name: 'Winter savory',
    feeding: 'light',
    startIndoors: { from: -10, to: -6 },
    transplant: { from: 1, to: 2 },
    notes:
      'Perennial; comes back each year. Seeds need light to sprout, so press them onto the soil surface.',
  },
  {
    id: 'zucchini',
    name: 'Zucchini',
    feeding: 'heavy',
    startIndoors: { from: -4, to: -3 },
    transplant: { from: 1, to: 2 },
    directSow: { from: 1, to: 2 },
  },
]
