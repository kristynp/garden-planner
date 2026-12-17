// Common hydroponic problems for the Hydroponics page, with their signs and what to do.
// General guidance written for this app, not copied from any one source.

import type { ProblemInfo } from './problems'

// Each problem's photo, if any, is src/assets/hydro-problems/<id>.jpg.
// Keep entries in alphabetical order by name (a test checks this).
export const HYDRO_PROBLEMS: readonly ProblemInfo[] = [
  {
    id: 'algae',
    name: 'Algae',
    signs: [
      'Green or brown slime on the reservoir, lids, tubing or grow media.',
      'Green-tinted water.',
    ],
    whatToDo: [
      'Block light from the water: cover the reservoir, use opaque lids, and cover unused plant holes.',
      'Clean off the algae, and change the solution.',
      'Algae competes with plants for nutrients and oxygen, so don’t ignore it.',
    ],
    lookAlikes: [
      {
        id: 'salt-buildup',
        how: 'White and crusty, not green or slimy.',
      },
    ],
  },
  {
    id: 'aphids',
    name: 'Aphids',
    signs: [
      'Clusters of tiny soft-bodied insects on new growth and under leaves.',
      'On brassicas, gray, waxy clusters that can look like mildew until you see them move.',
      'Curled or puckered leaves, and sticky residue.',
    ],
    whatToDo: [
      'Rinse them off at the sink or with a spray bottle, and repeat every few days.',
      'Pinch off leaves that are heavily covered.',
      'Spray insecticidal soap labeled for edible plants, covering the undersides of leaves, and keep it out of the reservoir.',
      'Check new plants before adding them to a unit.',
    ],
    photoAlt: 'Clusters of black aphids on broad bean flowers and stems.',
    lookAlikes: [
      {
        id: 'powdery-mildew',
        how: 'White powder that wipes off and doesn’t move.',
      },
      {
        id: 'whiteflies',
        how: 'Tiny white insects that fly up when the plant is brushed.',
      },
    ],
  },
  {
    id: 'damping-off',
    name: 'Damping off',
    signs: [
      'Seedlings collapse where the stem meets the plug or rockwool.',
      'Stems are pinched, thin and dark at the base.',
    ],
    whatToDo: [
      'Remove affected seedlings and their plugs.',
      'Let plugs dry slightly between waterings, and don’t keep them sitting in water.',
      'Keep air moving with a small fan.',
      'Use fresh plugs, and clean trays between batches.',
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
        id: 'root-rot',
        how: 'Older plants with brown, slimy roots.',
      },
    ],
  },
  {
    id: 'downy-mildew',
    name: 'Downy mildew',
    signs: [
      'Yellow patches on top of leaves, often angular and bounded by veins.',
      'Gray or purple fuzz under the same patches.',
      'Common on basil and lettuce in cool, humid conditions.',
    ],
    whatToDo: [
      'Remove infected leaves, or whole plants if it has spread, and bag them.',
      'Lower the humidity and add a fan.',
      'Avoid wetting the leaves.',
      'Next time, choose resistant varieties, especially for basil.',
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
        id: 'pale-leaves',
        how: 'Even paling of the leaves, with no patches or fuzz; check EC and pH.',
      },
    ],
  },
  {
    id: 'fungus-gnats',
    name: 'Fungus gnats',
    signs: [
      'Tiny black flies around the plants and grow media.',
      'Small white larvae in wet media.',
    ],
    whatToDo: [
      'Hang yellow sticky traps near the plants.',
      'Keep the surface of the grow media as dry as possible, or cover it.',
      'For larvae, use a product with BTI (Bacillus thuringiensis israelensis), following the label.',
    ],
  },
  {
    id: 'gray-mold',
    name: 'Gray mold',
    signs: [
      'Soft, brown rot on leaves, stems or fruit.',
      'Fuzzy gray growth in humid conditions.',
      'Worst where leaves are crowded and air doesn’t move.',
    ],
    whatToDo: [
      'Remove affected parts right away, and bag them.',
      'Thin crowded plants, and add a fan.',
      'Keep humidity moderate.',
      'Clean up fallen leaves from trays and lids.',
    ],
    lookAlikes: [
      {
        id: 'powdery-mildew',
        how: 'Dry white powder on top of the leaves, not soft rot.',
      },
    ],
  },
  {
    id: 'light-burn',
    name: 'Light burn',
    signs: [
      'Top leaves closest to the light turn pale, yellow or bleached.',
      'Lower leaves look healthy.',
    ],
    whatToDo: [
      'Raise the light or lower the plants.',
      'Shorten the hours the light is on if plants are close to it.',
      'Trim badly bleached leaves; new growth will come in normally.',
    ],
    lookAlikes: [
      {
        id: 'nutrient-burn',
        how: 'Brown, crisp tips throughout the plant, with EC above range.',
      },
    ],
  },
  {
    id: 'nutrient-burn',
    name: 'Nutrient burn',
    signs: [
      'Leaf tips and edges turn brown and crisp.',
      'Leaves look unusually dark green.',
      'EC reads above the plant’s range.',
    ],
    whatToDo: [
      'Check the EC.',
      'Top off with plain water to dilute the solution.',
      'If it’s well above the range, replace the solution with a fresh, weaker mix.',
      'Remember that EC rises as water evaporates, so top off with plain water between changes.',
    ],
    lookAlikes: [
      {
        id: 'tip-burn',
        how: 'Browning only on the young inner leaves of lettuce and greens, even with EC in range.',
      },
      {
        id: 'light-burn',
        how: 'Bleaching only on the top leaves closest to the light.',
      },
    ],
  },
  {
    id: 'pale-leaves',
    name: 'Pale or yellow leaves',
    signs: [
      'New or old leaves turn pale green or yellow.',
      'Slow growth.',
      'EC reads below the plant’s range, or pH is out of range.',
    ],
    whatToDo: [
      'Check pH first: if it’s out of range, plants can’t take up nutrients even when they’re there.',
      'Bring pH back into range, then check EC.',
      'If EC is low, raise it gradually with more nutrients.',
    ],
    lookAlikes: [
      {
        id: 'stretching',
        how: 'Pale new growth on long, thin stems; more light is the fix.',
      },
      {
        id: 'light-burn',
        how: 'Paleness only at the top, closest to the light.',
      },
    ],
  },
  {
    id: 'ph-drift',
    name: 'pH drifting',
    signs: [
      'pH reads different each time you check it.',
      'Deficiency signs even though the nutrient level is right.',
    ],
    whatToDo: [
      'Check pH every few days, and adjust in small steps with pH up or pH down.',
      'Mix well, wait a few minutes, and check again before adding more.',
      'Some rise in pH is normal as plants feed; changing the solution every 2 to 3 weeks resets it.',
      'Calibrate your pH meter regularly.',
    ],
  },
  {
    id: 'powdery-mildew',
    name: 'Powdery mildew',
    signs: [
      'White, powdery spots on leaves that spread until leaves look dusted with flour.',
      'The spots wipe off easily.',
      'Leaves yellow, then brown and dry.',
      'Common indoors with still air and high humidity.',
    ],
    whatToDo: [
      'Remove the worst leaves.',
      'Add a fan to move air, and space plants so leaves don’t touch.',
      'Keep humidity moderate, and avoid wetting the leaves.',
      'Spray a fungicide labeled for powdery mildew that’s safe for edible plants, such as potassium bicarbonate, and keep it out of the reservoir.',
      'On brassicas, check for gray, waxy cabbage aphids, which look similar but move.',
    ],
    photoAlt: 'Pumpkin leaves dusted with white powdery patches.',
    lookAlikes: [
      {
        id: 'downy-mildew',
        how: 'Yellow patches on top of the leaf with gray or purple fuzz underneath.',
      },
      {
        id: 'aphids',
        how: 'Gray, waxy clusters on brassicas that move when you look closely.',
      },
      {
        id: 'salt-buildup',
        how: 'Crusty white spots where solution splashed, which don’t spread.',
      },
    ],
  },
  {
    id: 'root-rot',
    name: 'Root rot',
    signs: [
      'Brown, slimy roots that may smell bad (healthy roots are white or cream).',
      'Plants wilt even though their roots are in water.',
      'Stunted growth.',
    ],
    whatToDo: [
      'Trim off rotten roots with clean scissors.',
      'Empty, clean and sanitize the reservoir, then refill with fresh solution.',
      'Keep the water between 65 and 70°F (18 to 21°C); warm water holds less oxygen.',
      'Add or check aeration, such as an air stone.',
      'Keep light out of the reservoir.',
    ],
    lookAlikes: [
      {
        id: 'wilting',
        how: 'Sudden wilting with healthy white roots; check the pump, water level and temperature.',
      },
    ],
  },
  {
    id: 'root-overgrowth',
    name: 'Roots filling the reservoir',
    signs: [
      'A thick mat of roots fills the reservoir.',
      'The pump is blocked, or water flow slows.',
    ],
    whatToDo: [
      'Trim roots back by up to a third.',
      'Clean the pump intake.',
      'Harvest or replace plants that have outgrown the unit.',
    ],
  },
  {
    id: 'spider-mites',
    name: 'Spider mites',
    signs: [
      'Fine pale speckles on leaves.',
      'Leaves turn bronze or yellow and dry out.',
      'Fine webbing under leaves and at shoot tips in bad cases.',
      'Worst in warm, dry rooms.',
    ],
    whatToDo: [
      'Rinse the undersides of leaves regularly.',
      'Spray insecticidal soap or horticultural oil labeled for edible plants on the undersides, and repeat weekly.',
      'Raise the humidity a little if the room is very dry.',
    ],
    photoAlt: 'A spider mite on a leaf, seen up close.',
    lookAlikes: [
      {
        id: 'thrips',
        how: 'Silvery streaks with tiny black specks.',
      },
    ],
  },
  {
    id: 'stretching',
    name: 'Stretched plants',
    signs: [
      'Long, thin stems with leaves spaced far apart.',
      'Plants leaning toward the light, or pale new growth.',
    ],
    whatToDo: [
      'Lower the light closer to the plants, or raise the plants.',
      'Run the light longer each day, within what the plant likes.',
      'Check that the light isn’t old or dimmed.',
    ],
    lookAlikes: [
      {
        id: 'pale-leaves',
        how: 'Pale leaves on normal-length stems; check EC and pH.',
      },
    ],
  },
  {
    id: 'wilting',
    name: 'Sudden wilting',
    signs: ['Whole plants wilt suddenly.'],
    whatToDo: [
      'Check that the pump or air stone is running.',
      'Check that the water level reaches the roots.',
      'Check the water temperature; warm water holds less oxygen.',
      'Keep a spare air pump on hand.',
    ],
    lookAlikes: [
      {
        id: 'root-rot',
        how: 'Brown, slimy roots that may smell.',
      },
    ],
  },
  {
    id: 'thrips',
    name: 'Thrips',
    signs: [
      'Silvery or bronze streaks and tiny black specks on leaves.',
      'Tiny, slender insects that move quickly when disturbed.',
    ],
    whatToDo: [
      'Hang blue or yellow sticky traps near the plants.',
      'Rinse leaves, and remove badly damaged ones.',
      'Spray insecticidal soap labeled for edible plants, and repeat weekly.',
    ],
    lookAlikes: [
      {
        id: 'spider-mites',
        how: 'Fine pale speckles with webbing, without silvery streaks or black specks.',
      },
    ],
  },
  {
    id: 'tip-burn',
    name: 'Tip burn on lettuce and greens',
    signs: [
      'Brown edges on the young inner leaves of lettuce and other leafy greens.',
      'Common in warm, humid conditions with fast growth.',
    ],
    whatToDo: [
      'Add a fan to move air over the plants.',
      'Keep the room cooler.',
      'Keep EC within range; too high makes it worse.',
      'Harvest a little earlier.',
    ],
    lookAlikes: [
      {
        id: 'nutrient-burn',
        how: 'Brown tips and edges on older leaves too, with EC above range.',
      },
    ],
  },
  {
    id: 'salt-buildup',
    name: 'White crust',
    signs: ['A white, crusty buildup on grow media, lids or pods.'],
    whatToDo: [
      'Wipe it off.',
      'Flush the grow media with plain, pH-adjusted water.',
      'Keep EC within range so it doesn’t keep building up.',
    ],
    lookAlikes: [
      {
        id: 'algae',
        how: 'Green or brown and slimy.',
      },
      {
        id: 'powdery-mildew',
        how: 'Powder on leaves that spreads and wipes off soft.',
      },
    ],
  },
  {
    id: 'whiteflies',
    name: 'Whiteflies',
    signs: [
      'Tiny white insects that fly up when the plant is brushed.',
      'Sticky leaves, and yellowing.',
    ],
    whatToDo: [
      'Hang yellow sticky traps near the plants.',
      'Vacuum adults gently with a handheld vacuum in the morning.',
      'Spray insecticidal soap labeled for edible plants under the leaves, and repeat weekly.',
    ],
    lookAlikes: [
      {
        id: 'aphids',
        how: 'Clusters that stay put on stems and leaves rather than flying.',
      },
    ],
  },
]
