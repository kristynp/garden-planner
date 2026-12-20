// The layout checks themselves, on tiny hand-made pages (not the app), so a change that
// made a check miss problems, or flag fine layouts, fails here.
//
// Lines are made to break at known places with a monospace font, a width in ch and
// word-break: break-all: each line then holds exactly as many characters as fit.

import type { Page } from '@playwright/test'
import { glyphContrastProblems, midWordBreaks, smallTargets } from './support/layoutChecks'
import { expect, test } from './support/test'

/** A box that breaks its text after every 3 characters, anywhere. */
const BREAK_AFTER_3 =
  'font: 16px/1.5 monospace; width: 3.5ch; word-break: break-all; margin: 0; padding: 0; ' +
  'border: 0; box-sizing: content-box;'

async function show(page: Page, body: string): Promise<void> {
  await page.setViewportSize({ width: 320, height: 600 })
  await page.setContent(`<!doctype html><html lang="en"><body style="margin: 8px">${body}</body></html>`)
}

test.describe('midWordBreaks', () => {
  for (const tag of ['a', 'legend', 'li', 'p', 'caption', 'dt', 'dd', 'td', 'h3', 'label', 'button']) {
    test(`finds a word split in ${tag}`, async ({ page }) => {
      const element =
        tag === 'li'
          ? `<ul><li style="${BREAK_AFTER_3}">abcdef</li></ul>`
          : tag === 'legend'
            ? `<fieldset><legend style="${BREAK_AFTER_3}">abcdef</legend></fieldset>`
            : tag === 'caption'
              ? `<table><caption style="${BREAK_AFTER_3}">abcdef</caption><tr><td>x</td></tr></table>`
              : tag === 'dt' || tag === 'dd'
                ? `<dl><${tag} style="${BREAK_AFTER_3}">abcdef</${tag}></dl>`
                : tag === 'td'
                  ? `<table><tr><td style="${BREAK_AFTER_3}">abcdef</td></tr></table>`
                  : tag === 'a'
                    ? `<a href="#x" style="display: block; ${BREAK_AFTER_3}">abcdef</a>`
                    : `<${tag} style="display: block; ${BREAK_AFTER_3}">abcdef</${tag}>`
      await show(page, element)
      expect(await midWordBreaks(page)).toEqual([`${tag}: "abc|def"`])
    })
  }

  test('finds a split in text whose parent is display: contents', async ({ page }) => {
    await show(page, `<p style="${BREAK_AFTER_3}"><span style="display: contents">abcdef</span></p>`)
    expect(await midWordBreaks(page)).toEqual(['p: "abc|def"'])
  })

  test('finds a split across two inline text nodes', async ({ page }) => {
    await show(page, `<p style="${BREAK_AFTER_3}">ab<span>cdef</span></p>`)
    expect(await midWordBreaks(page)).toEqual(['p: "abc|def"'])
  })

  test('counts apostrophes and curly quotes as part of a word', async ({ page }) => {
    await show(
      page,
      `<p style="${BREAK_AFTER_3}">don’t</p><p style="${BREAK_AFTER_3}">can't</p>` +
        `<p style="${BREAK_AFTER_3}">ab“cd</p>`,
    )
    // Quote marks may come from a fallback font of another width, so where each word breaks
    // varies; what matters is that each split is found and the quote is part of its word.
    const findings = await midWordBreaks(page)
    const words = new Set(findings.map((f) => f.replace('|', '')))
    expect(findings.length).toBeGreaterThanOrEqual(3)
    expect([...words].sort()).toEqual(['p: "ab“cd"', `p: "can't"`, 'p: "don’t"'].sort())
  })

  test('allows breaks at spaces, hyphens, slashes, <br> and <wbr>', async ({ page }) => {
    const narrow = 'font: 16px/1.5 monospace; width: 6.5ch; margin: 0;'
    await show(
      page,
      `<p style="${narrow}">abc def</p><p style="${narrow}">abcde-fgh</p>` +
        `<p style="${narrow}">abcde/<wbr>fgh</p><p style="${narrow}">ab<br>cd</p>`,
    )
    expect(await midWordBreaks(page)).toEqual([])
  })

  test('skips visually hidden text', async ({ page }) => {
    await show(
      page,
      '<p>Shown<span style="position: absolute; width: 1px; height: 1px; overflow: hidden; ' +
        'clip: rect(0 0 0 0); white-space: nowrap">averyveryverylonghiddenword</span></p>' +
        `<p style="position: absolute; width: 1px; height: 1px; overflow: hidden; ${BREAK_AFTER_3}">abcdef</p>`,
    )
    expect(await midWordBreaks(page)).toEqual([])
  })
})

test.describe('smallTargets', () => {
  const small = 'width: 10px; height: 10px; padding: 0; border: 0;'

  test('flags small targets whose 24px circles overlap', async ({ page }) => {
    await show(page, `<button style="${small}">x</button><button style="${small}">y</button>`)
    expect(await smallTargets(page)).toEqual(['button "x" 10×10', 'button "y" 10×10'])
  })

  test('flags a small target whose circle touches a long, thin small target', async ({ page }) => {
    // The button sits under the bar's right end: the two centres are about 135px apart, so
    // comparing centres alone would pass it, but the bar's rectangle is 6px from the
    // button's centre, inside its 24px circle. The bar's own circle (around its centre)
    // touches nothing, so only the button is flagged.
    await show(
      page,
      `<button style="display: block; width: 300px; height: 18px; padding: 0; border: 0">Thin bar</button>` +
        `<button style="display: block; margin: 1px 0 0 280px; ${small}">x</button>`,
    )
    expect(await smallTargets(page)).toEqual(['button "x" 10×10'])
  })

  test('allows a small target with room around it, and inline links in a sentence', async ({
    page,
  }) => {
    await show(
      page,
      `<button style="margin: 40px; ${small}">x</button>` +
        '<p>Read the <a href="#x" style="font-size: 10px">guide</a> first.</p>',
    )
    expect(await smallTargets(page)).toEqual([])
  })
})

test.describe('glyphContrastProblems', () => {
  const glyph = (id: string, style: string) =>
    `<span id="${id}" aria-hidden="true" style="${style}">▸</span>`

  test('passes a dark glyph on white and on an opaque parent background', async ({ page }) => {
    await show(
      page,
      glyph('a', 'color: #333') +
        `<div style="background: #1a1a1a">${glyph('b', 'color: #fff')}</div>` +
        `<div style="background: rgba(0, 0, 0, 0.5)">${glyph('c', 'color: #fff')}</div>`,
    )
    expect(await glyphContrastProblems(page, ['#a', '#b', '#c'])).toEqual([])
  })

  test('fails low contrast, a background image, opacity, and text that isn’t aria-hidden', async ({
    page,
  }) => {
    await show(
      page,
      glyph('low', 'color: #ccc') +
        `<div style="background-image: linear-gradient(#000, #fff)">${glyph('image', 'color: #000')}</div>` +
        `<div style="opacity: 0.5">${glyph('faded', 'color: #000')}</div>` +
        '<span id="shown" style="color: #000">▸</span>',
    )
    const problems = await glyphContrastProblems(page, ['#low', '#image', '#faded', '#shown'])
    expect(problems).toHaveLength(4)
    expect(problems[0]).toMatch(/^#low: contrast 1\.\d+:1, needs 3:1$/)
    expect(problems[1]).toBe('#image: background image on div')
    expect(problems[2]).toBe('#faded: opacity 0.5 on div')
    expect(problems[3]).toBe('#shown: not aria-hidden, so not decoration')
  })
})
