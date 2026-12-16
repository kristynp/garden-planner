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
    id: 'wilting',
    name: 'Sudden wilting',
    signs: ['Whole plants wilt suddenly.'],
    whatToDo: [
      'Check that the pump or air stone is running.',
      'Check that the water level reaches the roots.',
      'Check the water temperature; warm water holds less oxygen.',
      'Keep a spare air pump on hand.',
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
  },
]
