// Every page and view, at 320, 640 (1280 at 200% zoom) and 1280 px wide, with saved data
// and in a fresh browser: no sideways scrolling, no words split mid-word, targets at least
// 24 × 24 px (or spaced per WCAG 2.5.8), and no axe violations (color contrast included,
// which jsdom can't check). Console and page errors fail every test (see support/test.ts).
// Each test also saves a full-page screenshot (SCREENSHOT_DIR), for looking at the pages
// without running the app.

import AxeBuilder from '@axe-core/playwright'
import { openApp } from './support/app'
import {
  glyphContrastProblems,
  horizontalOverflow,
  midWordBreaks,
  smallTargets,
} from './support/layoutChecks'
import { SCREENSHOT_DIR } from './support/paths'
import { SEEDED_STATE } from './support/seed'
import { expect, test } from './support/test'
import { stateForView, VIEWS, WIDTHS } from './support/views'

const STATES = [
  { name: 'seeded', state: SEEDED_STATE },
  { name: 'empty', state: undefined },
] as const

/** WCAG 2.2 AA, plus axe's best practices (e.g. one main landmark, headings in order). */
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']

for (const { name: stateName, state } of STATES) {
  for (const view of VIEWS) {
    if (view.seededOnly && state === undefined) continue
    for (const width of view.widths ?? WIDTHS) {
      test(`${stateName} ${view.name} at ${width}px`, async ({ page }) => {
        await openApp(page, { state: stateForView(state, view), hash: view.hash, width })
        await view.prepare?.(page)

        await page.screenshot({
          path: `${SCREENSHOT_DIR}/${stateName}-${view.name}-${width}.png`,
          fullPage: true,
        })

        const { scrollWidth, clientWidth } = await horizontalOverflow(page)
        expect.soft(scrollWidth, 'no horizontal scroll').toBeLessThanOrEqual(clientWidth)

        expect.soft(await midWordBreaks(page), 'no words split mid-word').toEqual([])

        expect.soft(await smallTargets(page), 'targets at least 24×24 or spaced').toEqual([])

        const axe = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        const violations = axe.violations.map(
          (v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`,
        )
        expect.soft(violations, 'no axe violations').toEqual([])
        // Text axe couldn't judge the contrast of (e.g. over an image or a gradient) fails
        // too, so contrast is never skipped silently. The one exception is axe's "only
        // non-text characters" (the ▸/▾ disclosure glyphs): axe won't judge a lone symbol,
        // so glyphContrastProblems measures each one itself (and fails any that isn't
        // aria-hidden decoration).
        const contrastNodes = axe.incomplete
          .filter((r) => r.id === 'color-contrast')
          .flatMap((r) => r.nodes)
        const isSymbolOnly = (n: (typeof contrastNodes)[number]) =>
          n.any.some((check) => (check.data as { messageKey?: string } | null)?.messageKey === 'nonBmp')
        const unsureContrast = contrastNodes
          .filter((n) => !isSymbolOnly(n))
          .map((n) => `${n.target.join(' ')}: ${n.failureSummary ?? ''}`)
        expect.soft(unsureContrast, 'no text with unknown contrast').toEqual([])
        const glyphs = contrastNodes.filter(isSymbolOnly).map((n) => n.target.join(' '))
        expect
          .soft(await glyphContrastProblems(page, glyphs), 'decorative glyphs at 3:1 or more')
          .toEqual([])
      })
    }
  }
}
