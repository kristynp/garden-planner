// index.css turns off every transition and animation for people who ask for reduced motion,
// with one override for all elements. These tests fail if that override goes, or if a
// motion rule could win over it. (The browser checks in e2e/motion.spec.ts measure the
// result on real pages.)
import { describe, expect, it } from 'vitest'
import css from './index.css?raw'

const source = css.replace(/\/\*[\s\S]*?\*\//g, '')

/** The body of each `@media (prefers-reduced-motion: reduce)` block. */
function reducedMotionBlocks(text: string): string[] {
  const blocks: string[] = []
  const pattern = /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)\s*\{/g
  for (let match = pattern.exec(text); match !== null; match = pattern.exec(text)) {
    let depth = 1
    let i = pattern.lastIndex
    while (depth > 0 && i < text.length) {
      if (text[i] === '{') depth++
      if (text[i] === '}') depth--
      i++
    }
    blocks.push(text.slice(pattern.lastIndex, i - 1))
  }
  return blocks
}

/** Every transition or animation declaration (including longhands), as written. */
function motionDeclarations(text: string): string[] {
  return text.match(/(?:^|[;{\s])(?:transition|animation)(?:-[a-z-]+)?\s*:[^;}]*/g) ?? []
}

describe('reduced motion in index.css', () => {
  it('has an override that turns off all transitions and animations', () => {
    const blocks = reducedMotionBlocks(source)
    const override = blocks.find((b) => /\*\s*,\s*\*::before\s*,\s*\*::after\s*\{/.test(b))
    expect(override, 'a "*, *::before, *::after" rule for reduced motion').toBeDefined()
    expect(override).toMatch(/animation:\s*none\s*!important/)
    expect(override).toMatch(/transition:\s*none\s*!important/)
  })

  it('has no motion rule that could beat the override', () => {
    // The override is !important on the universal selector, so it beats any normal
    // declaration; only another !important one could win over it.
    const outside = reducedMotionBlocks(source).reduce((text, b) => text.replace(b, ''), source)
    const important = motionDeclarations(outside).filter((d) => d.includes('!important'))
    expect(important).toEqual([])
  })

  it('finds the motion rules it guards', () => {
    // Guards the check above: index.css does have transitions, and they are found.
    expect(motionDeclarations(source).length).toBeGreaterThan(2)
  })
})
