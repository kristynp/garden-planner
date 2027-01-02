// Common garden problems for the Problems page: pests, diseases and growing problems, with
// their signs, what to do, and the catalog plants each one affects. General gardening
// guidance written for this app, not copied from any one source.

import { BUILT_IN_CATALOG, type PlantCatalog } from './catalog'
import { PLANTS } from './plants'

export type ProblemKind = 'pest' | 'disease' | 'growing'

/**
 * The plants a problem affects: catalog plant ids, every plant that can be started indoors
 * ('started-indoors', i.e. each plant with a `startIndoors` range), or every plant ('all').
 */
export type ProblemPlants = readonly string[] | 'started-indoors' | 'all'

/**
 * What every problem has, garden or hydroponic: a name, its signs and what to do. Shown as a
 * row on the Plant health and Hydroponics pages (see ProblemRow).
 */
export type ProblemInfo = {
  id: string
  name: string
  signs: readonly string[]
  whatToDo: readonly string[]
  /** Describes the problem's photo (in src/assets/), when there is one. */
  photoAlt?: string
  /**
   * Credit for a CC BY photo, shown under the photo. Public-domain and CC0 photos have none.
   * Recorded in the photo folder's CREDITS.md too.
   */
  photoCredit?: PhotoCredit
  /**
   * Other problems in the same catalog that are easy to mistake for this one, each with one
   * sentence on how to tell it apart. Shown as "Could also be" in the open row.
   */
  lookAlikes?: readonly LookAlike[]
}

/** A problem that looks similar: its id in the same catalog, and how to tell it apart. */
export type LookAlike = { id: string; how: string }

/** Who made a CC BY photo, under which license, and its Wikimedia Commons page. */
export type PhotoCredit = {
  /** As the source credits them. */
  author: string
  /** Short license name, e.g. "CC BY 3.0 US". */
  license: string
  licenseUrl: string
  /** The file's Wikimedia Commons page. */
  sourceUrl: string
}

/** A garden problem; its photo, if any, is src/assets/problems/<id>.jpg. */
export type Problem = ProblemInfo & {
  kind: ProblemKind
  plants: ProblemPlants
}

/** Section order on the Problems page. */
export const PROBLEM_KINDS: readonly ProblemKind[] = ['pest', 'disease', 'growing']

/** Section heading for each kind. */
export const PROBLEM_KIND_NAMES: Record<ProblemKind, string> = {
  pest: 'Pests',
  disease: 'Diseases',
  growing: 'Growing problems',
}

// Keep entries grouped by kind (pests, diseases, growing problems) and in alphabetical order
// by name within each group (a test checks this).
export const PROBLEMS: readonly Problem[] = [
  // Pests
  {
    id: 'aphids',
    name: 'Aphids',
    kind: 'pest',
    plants: [
      'basil',
      'bok-choy',
      'broad-bean',
      'broccoli',
      'bush-bean',
      'cantaloupe',
      'cucumber',
      'eggplant',
      'kohlrabi',
      'lettuce',
      'pea',
      'pepper',
      'pumpkin',
      'shasta-daisy',
      'tomato',
      'tulip',
      'zucchini',
    ],
    signs: [
      'Clusters of tiny soft-bodied insects (green, black or gray) on new growth and under leaves.',
      'Curled or puckered leaves.',
      'Sticky leaves, sometimes with black sooty mold, and ants climbing the plant.',
    ],
    whatToDo: [
      'Knock them off with a strong spray of water, and repeat every few days.',
      'Pinch off tips that are heavily covered.',
      'If they keep coming back, spray insecticidal soap, covering the undersides of leaves.',
      'Avoid broad-spectrum insecticides, so ladybugs, lacewings and hoverflies can do the work.',
      'Go easy on nitrogen: soft new growth attracts aphids.',
    ],
    photoAlt: 'Clusters of black aphids on broad bean flowers and stems.',
  },
  {
    id: 'cabbage-worm',
    name: 'Cabbage worms',
    kind: 'pest',
    plants: ['bok-choy', 'broccoli', 'kohlrabi'],
    signs: [
      'Velvety green caterpillars the same color as the leaves.',
      'Ragged holes in leaves, and dark green droppings at the base of leaves and in heads.',
      'Small white butterflies fluttering around the plants.',
    ],
    whatToDo: [
      'Pick off caterpillars, and rub off the tiny yellow eggs under leaves.',
      'Cover plants with lightweight row cover right after planting, with the edges held down.',
      'For heavy infestations, spray Bt (Bacillus thuringiensis), which affects only caterpillars.',
      'Soak harvested broccoli in salt water for a few minutes to bring out hidden caterpillars.',
    ],
    photoAlt: 'A velvety green caterpillar lying along a leaf vein.',
    lookAlikes: [
      {
        id: 'slugs',
        how: 'Ragged holes with slime trails, made overnight.',
      },
      {
        id: 'flea-beetle',
        how: 'Many tiny round holes rather than large ragged ones.',
      },
    ],
  },
  {
    id: 'cucumber-beetle',
    name: 'Cucumber beetles',
    kind: 'pest',
    plants: [
      'bottle-gourd',
      'cantaloupe',
      'cucumber',
      'luffa-gourd',
      'ornamental-gourd',
      'pumpkin',
      'zucchini',
    ],
    signs: [
      'Yellow beetles with black stripes or black spots.',
      'Chewed leaves, flowers and young stems; seedlings can be killed outright.',
      'Vines that wilt and don’t recover, from a bacterial disease the beetles spread.',
    ],
    whatToDo: [
      'Cover young plants with row cover until they flower, then uncover them for pollinators.',
      'Pick or shake beetles into soapy water in the cool early morning, when they’re slow.',
      'Yellow sticky traps near the plants catch many adults.',
      'Pull out and throw away vines that wilt and don’t recover.',
      'Clear away plant debris in fall, where adults spend the winter.',
    ],
    photoAlt: 'A yellow cucumber beetle with black stripes on a leaf.',
    lookAlikes: [
      {
        id: 'squash-vine-borer',
        how: 'A sudden wilt with a hole and sawdust-like droppings near the base of the stem.',
      },
    ],
  },
  {
    id: 'flea-beetle',
    name: 'Flea beetles',
    kind: 'pest',
    plants: ['bok-choy', 'broccoli', 'eggplant', 'kohlrabi'],
    signs: [
      'Many tiny round holes in leaves, as if hit with buckshot.',
      'Tiny dark beetles that jump when disturbed.',
      'Worst on young transplants in spring.',
    ],
    whatToDo: [
      'Cover plants with row cover at planting (uncover eggplant when it flowers).',
      'Established, well-watered plants usually outgrow the damage.',
      'Yellow sticky traps catch many adults.',
    ],
    photoAlt: 'A tiny shiny black flea beetle on a leaf.',
    lookAlikes: [
      {
        id: 'slugs',
        how: 'Larger, ragged holes with smooth edges and slime trails, made overnight.',
      },
      {
        id: 'cabbage-worm',
        how: 'Larger, irregular holes, green caterpillars and dark droppings.',
      },
    ],
  },
  {
    id: 'slugs',
    name: 'Slugs and snails',
    kind: 'pest',
    plants: ['basil', 'bok-choy', 'broccoli', 'kohlrabi', 'lettuce', 'spinach'],
    signs: [
      'Ragged holes with smooth edges, usually made overnight.',
      'Shiny slime trails on leaves and soil.',
      'Seedlings that disappear overnight.',
    ],
    whatToDo: [
      'Pick them off at dusk or after rain, with a flashlight.',
      'Lay boards or shallow beer traps near plants, and empty them each morning.',
      'Use iron phosphate bait, which is safer for pets and wildlife than older slug baits.',
      'Water in the morning rather than the evening.',
      'Clear hiding places such as weeds and debris near beds.',
    ],
    photoAlt: 'Several slugs, collected from one head of garden lettuce.',
    lookAlikes: [
      {
        id: 'flea-beetle',
        how: 'Many tiny round holes and tiny beetles that jump.',
      },
      {
        id: 'cabbage-worm',
        how: 'Green caterpillars and dark droppings, with damage during the day too.',
      },
    ],
  },
  {
    id: 'spider-mites',
    name: 'Spider mites',
    kind: 'pest',
    plants: ['bush-bean', 'cantaloupe', 'cucumber', 'eggplant', 'tomato', 'zucchini'],
    signs: [
      'Fine pale speckles on leaves.',
      'Leaves turn bronze or yellow and dry out.',
      'Fine webbing under leaves and at shoot tips in bad cases.',
      'Worst in hot, dry weather.',
    ],
    whatToDo: [
      'Spray the undersides of leaves with water regularly.',
      'Spray insecticidal soap or horticultural oil on the undersides, and repeat weekly.',
      'Keep plants well watered; drought-stressed plants suffer most.',
      'Avoid broad-spectrum insecticides, which kill the predators that eat mites.',
    ],
    photoAlt: 'A spider mite on a leaf, seen up close.',
    lookAlikes: [
      {
        id: 'yellow-leaves',
        how: 'Even yellowing of the older leaves, without speckles or webbing.',
      },
    ],
  },
  {
    id: 'squash-bug',
    name: 'Squash bugs',
    kind: 'pest',
    plants: ['bottle-gourd', 'luffa-gourd', 'ornamental-gourd', 'pumpkin', 'zucchini'],
    signs: [
      'Flat, gray-brown bugs and clusters of small gray nymphs.',
      'Clusters of shiny bronze eggs under leaves, often in the angle between veins.',
      'Leaves with yellow specks that wilt, then turn brown and crisp.',
    ],
    whatToDo: [
      'Check under leaves every few days, and scrape egg clusters into soapy water.',
      'Lay a board under the plants overnight, and collect the bugs under it in the morning.',
      'Cover plants with row cover until they flower.',
      'Clear away plant debris after harvest.',
    ],
    photoAlt: 'An adult squash bug, flat and gray-brown.',
  },
  {
    id: 'squash-vine-borer',
    name: 'Squash vine borers',
    kind: 'pest',
    plants: ['pumpkin', 'zucchini'],
    signs: [
      'A whole vine suddenly wilts in the heat of the day, even when the soil is moist.',
      'Small holes near the base of the stem, with sawdust-like orange or green droppings.',
      'A day-flying orange-and-black moth around the plants in early summer.',
    ],
    whatToDo: [
      'Slit the stem lengthwise near the hole, remove the grub, then bury that part of the stem in moist soil so it roots again.',
      'Cover plants with row cover until they flower.',
      'Wrap the base of each stem in foil or a strip of row cover.',
      'Sow a second planting in early summer, after the moths are done laying eggs.',
    ],
    photoAlt: 'A white grub inside a squash stem that has been cut open.',
    lookAlikes: [
      {
        id: 'cucumber-beetle',
        how: 'Wilting vines with striped or spotted beetles feeding, but no hole or sawdust at the base of the stem.',
      },
    ],
  },
  {
    id: 'tomato-hornworm',
    name: 'Tomato hornworms',
    kind: 'pest',
    plants: ['eggplant', 'pepper', 'tomato'],
    signs: [
      'Large green caterpillars, up to 4 inches long, with white stripes and a horn at the rear.',
      'Leaves and stems stripped, often from the top of the plant down.',
      'Dark droppings on the leaves below.',
    ],
    whatToDo: [
      'Pick them off; they blend in well, so look for droppings and bare stems.',
      'Leave any covered in small white cocoons: parasitic wasps are already dealing with them.',
      'For many young caterpillars, spray Bt (Bacillus thuringiensis).',
    ],
    photoAlt: 'A green hornworm on a stem, its back covered in small white wasp cocoons.',
  },

  // Diseases
  {
    id: 'damping-off',
    name: 'Damping off',
    kind: 'disease',
    plants: 'started-indoors',
    signs: [
      'Seedlings that looked healthy collapse at the soil line.',
      'Stems are pinched, thin and dark where they meet the soil.',
      'Sometimes fuzzy mold on the soil surface.',
    ],
    whatToDo: [
      'Remove affected seedlings and the mix around them.',
      'Let the surface dry between waterings, and water from below.',
      'Keep air moving with a small fan.',
      'Use fresh seed-starting mix and clean containers.',
      'Don’t sow too thickly.',
    ],
    photoAlt: 'Seedling stems that are thin, pinched and discolored near the base.',
    photoCredit: {
      author: 'Howard F. Schwartz, Colorado State University, Bugwood.org',
      license: 'CC BY 3.0 US',
      licenseUrl: 'https://creativecommons.org/licenses/by/3.0/us/',
      sourceUrl:
        'https://commons.wikimedia.org/wiki/File:Pythium_5361373.png',
    },
    lookAlikes: [
      {
        id: 'leggy-seedlings',
        how: 'Seedlings flop because their stems are long and thin, but stay green and firm at the base.',
      },
    ],
  },
  {
    id: 'downy-mildew',
    name: 'Downy mildew',
    kind: 'disease',
    plants: ['basil', 'cantaloupe', 'cucumber', 'lettuce', 'pumpkin', 'spinach', 'zucchini'],
    signs: [
      'Yellow patches on top of leaves, often angular and bounded by veins.',
      'Gray or purple fuzz under the same patches.',
      'Spreads fast in cool, humid weather.',
    ],
    whatToDo: [
      'Remove infected leaves, or whole plants if it has spread, and bag them; don’t compost them.',
      'Water at the base of plants in the morning, so leaves dry quickly.',
      'Space plants so air can move between them.',
      'Next year, choose resistant varieties, especially for basil and cucumber.',
    ],
    photoAlt: 'A cucumber leaf with angular yellow patches between the veins.',
    photoCredit: {
      author: 'Wanpen Srichart, Department of Agriculture, Thailand (PaDIL)',
      license: 'CC BY 3.0 AU',
      licenseUrl: 'https://creativecommons.org/licenses/by/3.0/au/',
      sourceUrl:
        'https://commons.wikimedia.org/wiki/File:Pseudoperonospora_cubensis_host_symptones.jpg',
    },
    lookAlikes: [
      {
        id: 'powdery-mildew',
        how: 'White powder on top of the leaf that wipes off, without yellow angular patches.',
      },
      {
        id: 'yellow-leaves',
        how: 'Even yellowing of the older leaves, with no fuzz underneath.',
      },
    ],
  },
  {
    id: 'early-blight',
    name: 'Early blight',
    kind: 'disease',
    plants: ['eggplant', 'tomato'],
    signs: [
      'Brown spots with rings like a target, on the oldest, lowest leaves first.',
      'Leaves yellow and drop from the bottom of the plant up.',
      'Dark, sunken spots on stems or near the stem end of fruit.',
    ],
    whatToDo: [
      'Remove spotted lower leaves, and any that touch the soil.',
      'Mulch, so soil doesn’t splash onto leaves.',
      'Water at the base of plants, in the morning.',
      'Stake or cage plants so air can move through them.',
      'Don’t plant tomatoes, peppers or eggplant in the same spot more than once every 3 years.',
      'A fungicide labeled for early blight can slow it; follow the label.',
    ],
    photoAlt: 'A tomato leaf with brown, ring-patterned spots.',
    photoCredit: {
      author: 'Clemson University – USDA Cooperative Extension Slide Series, Bugwood.org',
      license: 'CC BY 3.0 US',
      licenseUrl: 'https://creativecommons.org/licenses/by/3.0/us/',
      sourceUrl:
        'https://commons.wikimedia.org/wiki/File:Alternaria_solani_-_leaf_lesions.jpg',
    },
    lookAlikes: [
      {
        id: 'late-blight',
        how: 'Large, greasy-looking patches that spread within days, often with white fuzz underneath.',
      },
    ],
  },
  {
    id: 'late-blight',
    name: 'Late blight',
    kind: 'disease',
    plants: ['tomato'],
    signs: [
      'Large, greasy-looking gray-green to brown patches on leaves that spread fast.',
      'White fuzz under leaves in humid weather.',
      'Dark streaks on stems, and firm brown blotches on fruit.',
      'Can kill plants within days.',
    ],
    whatToDo: [
      'Pull out and bag infected plants right away; don’t compost them.',
      'It spreads on the wind, so let gardening neighbors know.',
      'Next year, choose resistant varieties.',
    ],
    photoAlt: 'Tomato fruits with brown, rotting blotches on a blighted plant.',
    lookAlikes: [
      {
        id: 'early-blight',
        how: 'Smaller brown spots with rings like a target, starting on the lowest leaves and spreading slowly.',
      },
    ],
  },
  {
    id: 'powdery-mildew',
    name: 'Powdery mildew',
    kind: 'disease',
    plants: [
      'bottle-gourd',
      'cantaloupe',
      'cucumber',
      'luffa-gourd',
      'ornamental-gourd',
      'pumpkin',
      'zucchini',
      'pea',
      'shasta-daisy',
    ],
    signs: [
      'White, powdery spots on leaves that spread until leaves look dusted with flour.',
      'Leaves yellow, then brown and dry.',
      'Most common from midsummer on.',
    ],
    whatToDo: [
      'Remove the worst leaves.',
      'Spray a fungicide labeled for powdery mildew, such as potassium bicarbonate, covering both sides of leaves.',
      'Space plants so air can move between them.',
      'Choose resistant varieties.',
      'Late in the season it often isn’t worth treating; plants keep producing.',
    ],
    photoAlt: 'Pumpkin leaves dusted with white powdery patches.',
    lookAlikes: [
      {
        id: 'downy-mildew',
        how: 'Yellow patches on top of the leaf with gray or purple fuzz underneath; powdery mildew sits on top and wipes off.',
      },
      {
        id: 'aphids',
        how: 'Gray, waxy clusters on brassicas that move when you look closely.',
      },
    ],
  },
  {
    id: 'tulip-fire',
    name: 'Tulip fire',
    kind: 'disease',
    plants: ['tulip'],
    signs: [
      'Small tan or water-soaked spots on leaves and flowers.',
      'Twisted, stunted shoots that look scorched.',
      'Gray, fuzzy mold in damp weather.',
    ],
    whatToDo: [
      'Dig out and bag infected plants and their bulbs; don’t compost them.',
      'Don’t plant tulips in the same spot for at least 3 years.',
      'Plant only firm, healthy bulbs, and discard any with dark spots.',
      'Remove spent flowers.',
    ],
  },

  // Growing problems
  {
    id: 'transplant-shock',
    name: 'Bleached or wilted transplants',
    kind: 'growing',
    plants: 'started-indoors',
    signs: [
      'Leaves turn white or papery soon after planting out.',
      'Plants wilt or stop growing for a week or more.',
    ],
    whatToDo: [
      'Harden off gradually, following the dates in My plan.',
      'Plant out on a cloudy day or in the evening, and water well.',
      'Give temporary shade for the first few days.',
      'New leaves usually come in healthy; the damaged ones can be removed.',
    ],
  },
  {
    id: 'blossom-end-rot',
    name: 'Blossom end rot',
    kind: 'growing',
    plants: ['eggplant', 'pepper', 'tomato', 'zucchini'],
    signs: [
      'A sunken, leathery tan to black patch on the bottom of the fruit.',
      'Often on the first fruits of the season.',
    ],
    whatToDo: [
      'Pick and discard affected fruit.',
      'Water deeply and evenly, and mulch to keep the soil moist. The cause is usually uneven watering, not a lack of calcium in the soil.',
      'Go easy on nitrogen.',
      'Later fruit usually comes in fine once watering is steady.',
    ],
    photoAlt: 'A red tomato with a dark, sunken patch at its bottom.',
    lookAlikes: [
      {
        id: 'sunscald',
        how: 'Pale, papery patches on the side facing the sun, not the bottom.',
      },
    ],
  },
  {
    id: 'bolting',
    name: 'Bolting',
    kind: 'growing',
    plants: ['basil', 'bok-choy', 'broccoli', 'lettuce', 'onion', 'spinach'],
    signs: [
      'A tall flower stalk shoots up from the center of the plant.',
      'Leaves get smaller and bitter.',
      'Broccoli heads loosen and open into yellow flowers.',
    ],
    whatToDo: [
      'Harvest right away; the leaves are often still good to eat.',
      'Pinch off basil flower buds as soon as they appear.',
      'Use bolted onions first; they don’t store well.',
      'Next time, sow cool-season crops early so they mature before hot, long days, or sow again in late summer for fall.',
      'Choose bolt-resistant varieties, and give afternoon shade.',
    ],
    photoAlt: 'A lettuce plant sending up a tall flower stalk.',
    photoCredit: {
      author: 'Forest and Kim Starr',
      license: 'CC BY 3.0 US',
      licenseUrl: 'https://creativecommons.org/licenses/by/3.0/us/',
      sourceUrl:
        'https://commons.wikimedia.org/wiki/File:Starr-081031-0394-Lactuca_sativa-lettuce_bolting-Makawao-Maui_(24559048979).jpg',
    },
  },
  {
    id: 'fruit-cracking',
    name: 'Cracked fruit',
    kind: 'growing',
    plants: ['tomato'],
    signs: [
      'Cracks circling or running out from the stem end of the fruit.',
      'Often after heavy rain or watering following a dry spell.',
    ],
    whatToDo: [
      'Pick cracked fruit and use it soon.',
      'Water evenly, and mulch to keep the soil moist.',
      'Pick fruit as it starts to color if heavy rain is coming; it ripens fine indoors.',
      'Choose crack-resistant varieties.',
    ],
    photoAlt: 'Two red tomatoes with cracks running out from the stem.',
  },
  {
    id: 'no-fruit',
    name: 'Flowers but no fruit',
    kind: 'growing',
    plants: [
      'cantaloupe',
      'cucumber',
      'eggplant',
      'pepper',
      'pumpkin',
      'tomato',
      'zucchini',
      'bottle-gourd',
      'luffa-gourd',
      'ornamental-gourd',
    ],
    signs: [
      'Squash-family flowers fall off without making fruit.',
      'Tiny fruits turn yellow and shrivel.',
      'Tomato and pepper flowers drop in hot weather.',
    ],
    whatToDo: [
      'Be patient early in the season: squash-family plants make only male flowers at first.',
      'Hand-pollinate by brushing pollen from a male flower onto a female flower (the one with a tiny fruit behind it).',
      'Grow flowers nearby to bring in pollinators.',
      'Tomatoes and peppers drop flowers in very hot weather, and set fruit again when it cools.',
    ],
    photoAlt: 'A female zucchini flower with a tiny zucchini behind it.',
  },
  {
    id: 'forked-carrots',
    name: 'Forked or twisted carrots',
    kind: 'growing',
    plants: ['carrot'],
    signs: [
      'Roots split into two or more legs, or twisted around each other.',
      'Roots that are stunted or covered in fine hairy roots.',
    ],
    whatToDo: [
      'Loosen the soil about a foot deep and remove stones, or grow in a raised bed.',
      'Don’t add fresh manure or much nitrogen before sowing.',
      'Thin seedlings early, so roots don’t crowd.',
      'Water evenly. Forked carrots are fine to eat.',
    ],
    photoAlt: 'Carrots with roots split into two legs.',
  },
  {
    id: 'leggy-seedlings',
    name: 'Leggy seedlings',
    kind: 'growing',
    plants: 'started-indoors',
    signs: [
      'Long, thin, pale stems that flop over.',
      'Leaves spaced far apart, and seedlings leaning toward the window.',
    ],
    whatToDo: [
      'Give more light: keep grow lights 2 to 4 inches above the seedlings, raise them as plants grow, and run them 14 to 16 hours a day.',
      'Keep the room a little cooler.',
      'Brush a hand across the tops daily, or run a small fan, to thicken stems.',
      'Tomatoes can be repotted deeper, burying part of the stem.',
      'Next time, don’t start seeds earlier than the dates in My plan.',
    ],
    lookAlikes: [
      {
        id: 'damping-off',
        how: 'Stems pinched and dark at the soil line, and seedlings collapse.',
      },
    ],
  },
  {
    id: 'sunscald',
    name: 'Sunscald',
    kind: 'growing',
    plants: ['pepper', 'tomato'],
    signs: [
      'Pale, white or papery patches on the side of fruit facing the sun.',
      'Often after heavy pruning, or after a disease has thinned the leaves.',
    ],
    whatToDo: [
      'Keep leaves over the fruit; don’t over-prune.',
      'Use shade cloth during heat waves.',
      'The fruit is fine to eat once the damaged part is cut away.',
    ],
    photoAlt: 'A red bell pepper with a pale, papery, sunken patch on its sunny side.',
    photoCredit: {
      author: 'Don Ferrin, Louisiana State University Agricultural Center, Bugwood.org',
      license: 'CC BY 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
      sourceUrl:
        'https://commons.wikimedia.org/wiki/File:5411486-PPT-Suncald_on_exposed_bell_pepper_fruit.jpg',
    },
    lookAlikes: [
      {
        id: 'blossom-end-rot',
        how: 'A sunken, leathery dark patch on the bottom of the fruit, not the sunny side.',
      },
    ],
  },
  {
    id: 'yellow-leaves',
    name: 'Yellowing lower leaves',
    kind: 'growing',
    plants: 'all',
    signs: [
      'Older, lower leaves turn evenly pale yellow first, while new growth stays green.',
      'Slow growth and small leaves.',
    ],
    whatToDo: [
      'Feed with a balanced or nitrogen-rich fertilizer, such as fish emulsion (see the fertilizing reminders in My plan).',
      'Work compost into beds each year.',
      'Check that the soil isn’t staying soggy; overwatering also yellows leaves.',
      'Beans and peas rarely need extra nitrogen.',
    ],
    lookAlikes: [
      {
        id: 'spider-mites',
        how: 'Fine pale speckles on leaves, and webbing underneath.',
      },
      {
        id: 'downy-mildew',
        how: 'Angular yellow patches bounded by veins, with fuzz underneath.',
      },
    ],
  },
]

/**
 * The catalog plant ids a problem affects, in catalog order (alphabetical by plant name).
 * 'started-indoors' is every plant with a `startIndoors` range; 'all' is every plant. Both
 * include the user's own plants when `catalog` has them (see lib/catalog). Ids that aren't
 * in the catalog are left out.
 */
export function problemPlantIds(
  problem: Pick<Problem, 'plants'>,
  catalog: PlantCatalog = BUILT_IN_CATALOG,
): string[] {
  const { plants } = problem
  if (plants === 'all') return catalog.plants.map((p) => p.id)
  if (plants === 'started-indoors') {
    return catalog.plants.filter((p) => p.startIndoors !== undefined).map((p) => p.id)
  }
  const ids = new Set(plants)
  return catalog.plants.filter((p) => ids.has(p.id)).map((p) => p.id)
}

/** The problems that affect at least one of `plantIds`, in the order given. */
export function problemsForPlants(
  problems: readonly Problem[],
  plantIds: readonly string[],
  catalog: PlantCatalog = BUILT_IN_CATALOG,
): Problem[] {
  const wanted = new Set(plantIds)
  return problems.filter((problem) =>
    problemPlantIds(problem, catalog).some((id) => wanted.has(id)),
  )
}

export type ProblemGroup = { kind: ProblemKind; problems: Problem[] }

/**
 * Problems grouped by kind, in PROBLEM_KINDS order (pests, diseases, growing problems), each
 * group sorted by name. Kinds with no problems are left out.
 */
export function groupProblemsByKind(problems: readonly Problem[]): ProblemGroup[] {
  return PROBLEM_KINDS.map((kind) => ({
    kind,
    problems: problems
      .filter((p) => p.kind === kind)
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })),
  })).filter((group) => group.problems.length > 0)
}

/**
 * What a problem affects, in words: "Any plant", "Seedlings started indoors", or the
 * affected plants' names, comma separated, in catalog order.
 */
export function affectsText(problem: Pick<Problem, 'plants'>): string {
  if (problem.plants === 'all') return 'Any plant'
  if (problem.plants === 'started-indoors') return 'Seedlings started indoors'
  const ids = new Set(problemPlantIds(problem))
  return PLANTS.filter((p) => ids.has(p.id))
    .map((p) => p.name)
    .join(', ')
}

/** The status message for how many problems are shown, e.g. "Showing 14 problems". */
export function problemCountText(count: number): string {
  return `Showing ${count} ${count === 1 ? 'problem' : 'problems'}`
}
