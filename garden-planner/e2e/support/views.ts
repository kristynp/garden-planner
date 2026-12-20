// The views the page checks visit, and how to reach each one.

import { expect, type Locator, type Page } from '@playwright/test'
import type { AppState, ViewMode } from '../../src/lib/storage'
import { settle } from './app'

/** 320 is the narrowest phone; 640 stands in for 1280 at 200% zoom; 1280 is a laptop. */
export const WIDTHS = [320, 640, 1280] as const

export type View = {
  /** Used in test titles and screenshot file names. */
  name: string
  hash: string
  /** The My plan schedule view to save before load. */
  planView?: ViewMode
  /** Only meaningful with saved data (e.g. a day's details need tasks). */
  seededOnly?: boolean
  /** The widths to check; all of WIDTHS if not set. */
  widths?: readonly number[]
  /** Steps after load, e.g. opening a day. */
  prepare?: (page: Page) => Promise<void>
}

/** Opens a disclosure button and checks it says so. */
async function expand(toggle: Locator): Promise<void> {
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
}

/** The views whose collapsed content is opened, checked at the narrowest and widest widths. */
const EXPANDED_WIDTHS = [320, 1280] as const

export const VIEWS: readonly View[] = [
  { name: 'setup', hash: '#setup' },
  { name: 'plan-list', hash: '#plan', planView: 'list' },
  { name: 'plan-week', hash: '#plan', planView: 'week', seededOnly: true },
  { name: 'plan-month', hash: '#plan', planView: 'month', seededOnly: true },
  {
    name: 'plan-day-details',
    hash: '#plan',
    planView: 'month',
    seededOnly: true,
    prepare: async (page) => {
      // Today (the fixed date in seed.ts), which has tasks still to do as well as done ones.
      await page.locator('.month-grid button.day[aria-current="date"]').click()
      await expect(page.locator('#day-details-heading')).toBeVisible()
    },
  },
  { name: 'notes', hash: '#notes' },
  { name: 'plant-health-garden', hash: '#plant-health' },
  { name: 'plant-health-hydroponics', hash: '#plant-health/hydroponics' },
  { name: 'hydroponics', hash: '#hydroponics' },
  {
    // The custom plant and custom perennial forms, and a perennial's Care list.
    name: 'setup-expanded',
    hash: '#setup',
    seededOnly: true,
    widths: EXPANDED_WIDTHS,
    prepare: async (page) => {
      await expand(page.locator('#custom-plant-add-button'))
      await expand(page.locator('#custom-perennial-add-button'))
      await expand(page.locator('button.task-tips-toggle', { hasText: 'Care' }).first())
      await settle(page)
    },
  },
  {
    // A task's Tips.
    name: 'plan-list-expanded',
    hash: '#plan',
    planView: 'list',
    seededOnly: true,
    widths: EXPANDED_WIDTHS,
    prepare: async (page) => {
      await expand(page.locator('button.task-tips-toggle').first())
      await settle(page)
    },
  },
  {
    // A plant's notes panel (the bottle gourd, with notes from an earlier year), with its
    // earlier notes open.
    name: 'notes-expanded',
    hash: '#notes',
    seededOnly: true,
    widths: EXPANDED_WIDTHS,
    prepare: async (page) => {
      const row = page.locator('.plant-notes-list > li').first()
      await expand(row.locator('button.plant-notes-toggle'))
      await row.locator('details.earlier-notes summary').click()
      await expect(row.locator('details.earlier-notes')).toHaveAttribute('open', '')
      await settle(page)
    },
  },
]

/** `state` with the view's schedule view, or `state` as is. */
export function stateForView(state: AppState | undefined, view: View): AppState | undefined {
  if (state === undefined || view.planView === undefined) return state
  return { ...state, view: view.planView }
}
