// @vitest-environment jsdom
// jsdom has no layout, so "opening Tips doesn't move the columns or the Done checkbox"
// (table-layout: fixed, top-aligned cells in index.css) is checked by hand in a browser.
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { defaultState, saveState, type AppState, type ViewMode } from './lib/storage'
import {
  axeViolations,
  copyIndexHtmlLangAndTitle,
  FERTILIZE_OFF,
  goToPage,
  MemoryStorage,
  resetHash,
  storageWithoutFertilizing,
} from './test-utils'

// Before the schedule, so the week view opens on the week of the earliest to-do start.
const TODAY = '2026-12-04'

// From a 2027-05-19 last frost, basil and tomato both start indoors Mar 24 – Apr 7 (the
// week view opens on that week). Basil has tips; tomato has none.
const BASIL_TIPS = 'Very frost-tender.'
const BASIL_START = 'basil-startIndoors-2027'

afterEach(() => {
  cleanup()
  resetHash()
})

beforeEach(() => {
  resetHash()
  copyIndexHtmlLangAndTitle()
})

function planStorage(view: ViewMode, extra: Partial<AppState> = {}): MemoryStorage {
  const storage = storageWithoutFertilizing()
  const state = { ...defaultState(), fertilize: FERTILIZE_OFF }
  saveState(
    {
      ...state,
      settings: { ...state.settings, lastFrost: '2027-05-19' },
      selectedPlantIds: ['basil', 'tomato'],
      view,
      ...extra,
    },
    storage,
  )
  return storage
}

function renderPlan(storage: MemoryStorage) {
  const user = userEvent.setup()
  render(<App storage={storage} today={TODAY} />)
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('My plan')
  return user
}

function tipsToggles(container: HTMLElement = document.body): HTMLElement[] {
  return within(container).queryAllByRole('button', { name: /^Tips\b/ })
}

function tableNamed(name: string): HTMLElement {
  return screen.getByRole('table', { name })
}

/** The tips panel a toggle controls. */
function panelOf(toggle: HTMLElement): HTMLElement {
  const id = toggle.getAttribute('aria-controls')
  const panel = id ? document.getElementById(id) : null
  if (!panel) throw new Error('no tips panel')
  return panel
}

function rowHeaderOf(toggle: HTMLElement): HTMLElement {
  const header = toggle.closest('th')
  if (!header) throw new Error('toggle is not in a row header')
  return header
}

describe('Setup plant picker', () => {
  it('shows plain labelled checkboxes without the tips', () => {
    render(<App storage={storageWithoutFertilizing()} />)
    const basil = screen.getByRole('checkbox', { name: 'Spring Basil' })
    expect(basil).not.toHaveAttribute('aria-describedby')
    expect(basil).toHaveAccessibleDescription('')
    const picker = screen.getByRole('table', { name: 'Plants' })
    expect(within(picker).queryByText(BASIL_TIPS)).not.toBeInTheDocument()
    expect(within(picker).queryAllByRole('button')).toHaveLength(0)
    expect(picker.querySelector('.plant-notes')).toBeNull()
  })
})

describe('tips in the list view', () => {
  it('adds a Tips toggle, named for the plant, only to tasks whose plant has tips', () => {
    renderPlan(planStorage('list'))
    const march = tableNamed('March 2027')
    const toggles = tipsToggles(march)
    expect(toggles).toHaveLength(1)
    // Label in name: the visible "Tips" comes first.
    expect(toggles[0]).toHaveAccessibleName('Tips for Basil')
    expect(rowHeaderOf(toggles[0])).toHaveAccessibleName('Basil: Start seeds indoors')

    const tomatoHeader = within(march).getByRole('rowheader', {
      name: 'Tomato: Start seeds indoors',
    })
    expect(tipsToggles(tomatoHeader)).toHaveLength(0)
    // Basil also hardens off and transplants later, and each task shows the same tips.
    expect(tipsToggles()).toHaveLength(3)
    for (const toggle of tipsToggles()) expect(panelOf(toggle)).toHaveTextContent(BASIL_TIPS)
  })

  it('starts collapsed and shows and hides the tips on click, keeping focus on the toggle', async () => {
    const user = renderPlan(planStorage('list'))
    const [toggle] = tipsToggles(tableNamed('March 2027'))
    const panel = panelOf(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(panel).not.toBeVisible()
    expect(toggle).toHaveTextContent('▸')

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(panel).toBeVisible()
    expect(panel).toHaveTextContent(BASIL_TIPS)
    expect(toggle).toHaveTextContent('▾')
    expect(toggle).toHaveFocus()
    // In the task cell, right under the task.
    expect(rowHeaderOf(toggle)).toContainElement(panel)

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(panel).not.toBeVisible()
    expect(toggle).toHaveFocus()
  })

  it('works by keyboard with Enter and Space', async () => {
    const user = renderPlan(planStorage('list'))
    const [toggle] = tipsToggles(tableNamed('March 2027'))
    toggle.focus()
    await user.keyboard('{Enter}')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(panelOf(toggle)).toBeVisible()
    await user.keyboard(' ')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(panelOf(toggle)).not.toBeVisible()
    expect(toggle).toHaveFocus()
  })

  it('opens each task’s tips separately', async () => {
    const user = renderPlan(planStorage('list'))
    const [march, later] = tipsToggles()
    await user.click(march)
    expect(panelOf(march)).toBeVisible()
    expect(later).toHaveAttribute('aria-expanded', 'false')
    expect(panelOf(later)).not.toBeVisible()
    expect(panelOf(march).id).not.toBe(panelOf(later).id)
  })

  it('reaches the toggle by Tab between the task and its Done checkbox', async () => {
    const user = renderPlan(planStorage('list'))
    const [toggle] = tipsToggles(tableNamed('March 2027'))
    toggle.focus()
    await user.tab()
    expect(screen.getByRole('checkbox', { name: 'Done Basil: Start seeds indoors' })).toHaveFocus()
  })

  it('drops the toggle when a task moves to Completed, and brings it back on undo', async () => {
    const user = renderPlan(planStorage('list', { showCompleted: true }))
    const [toggle] = tipsToggles(tableNamed('March 2027'))
    await user.click(toggle)
    await user.click(screen.getByRole('checkbox', { name: 'Done Basil: Start seeds indoors' }))

    const completed = tableNamed('Completed')
    const header = within(completed).getByRole('rowheader', {
      name: 'Basil: Start seeds indoors',
    })
    expect(tipsToggles(completed)).toHaveLength(0)
    expect(within(header).queryByText(BASIL_TIPS)).not.toBeInTheDocument()

    await user.click(
      within(completed).getByRole('checkbox', { name: 'Done Basil: Start seeds indoors' }),
    )
    const [back] = tipsToggles(tableNamed('March 2027'))
    expect(back).toHaveAccessibleName('Tips for Basil')
    expect(back).toHaveAttribute('aria-expanded', 'false')
  })

  it('has no axe violations with the tips collapsed and expanded', async () => {
    const user = renderPlan(planStorage('list', { done: [BASIL_START], showCompleted: true }))
    expect(await axeViolations()).toEqual([])
    for (const toggle of tipsToggles()) await user.click(toggle)
    for (const toggle of tipsToggles()) expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(await axeViolations()).toEqual([])
  })
})

describe('tips in the week view', () => {
  it('adds a Tips toggle only to tasks whose plant has tips, and toggles it', async () => {
    const user = renderPlan(planStorage('week'))
    const table = tableNamed('Starting this week')
    const toggles = tipsToggles(table)
    expect(toggles).toHaveLength(1)
    expect(toggles[0]).toHaveAccessibleName('Tips for Basil')
    expect(
      tipsToggles(within(table).getByRole('rowheader', { name: 'Tomato: Start seeds indoors' })),
    ).toHaveLength(0)

    const [toggle] = toggles
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(panelOf(toggle)).not.toBeVisible()
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(panelOf(toggle)).toHaveTextContent(BASIL_TIPS)
    expect(panelOf(toggle)).toBeVisible()
    expect(toggle).toHaveFocus()

    await user.keyboard('{Enter}')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(panelOf(toggle)).not.toBeVisible()
  })

  it('shows no toggle in the week’s Completed section', () => {
    renderPlan(planStorage('week', { done: [BASIL_START], showCompleted: true }))
    const completed = tableNamed('Completed')
    expect(
      within(completed).getByRole('rowheader', { name: 'Basil: Start seeds indoors' }),
    ).toBeInTheDocument()
    expect(tipsToggles(completed)).toHaveLength(0)
    expect(screen.queryByText(BASIL_TIPS)).not.toBeInTheDocument()
  })

  it('has no axe violations with the tips collapsed and expanded', async () => {
    // Tomato (no tips) is done, so Basil's toggle is in this week's to-do list.
    const user = renderPlan(
      planStorage('week', { done: ['tomato-startIndoors-2027'], showCompleted: true }),
    )
    expect(tableNamed('Completed')).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
    for (const toggle of tipsToggles()) await user.click(toggle)
    expect(tipsToggles().length).toBeGreaterThan(0)
    expect(await axeViolations()).toEqual([])
  })
})

describe('tips in the month view', () => {
  it('leaves the calendar chips alone and shows the toggle in the day details', async () => {
    const user = renderPlan(planStorage('month'))
    const grid = document.querySelector<HTMLElement>('table.month-grid')
    if (!grid) throw new Error('no month grid')
    expect(tipsToggles(grid)).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: (n) => n.startsWith('Wed, Mar 24, 2027') }))
    const details = tableNamed('Tasks for Wed, Mar 24, 2027')
    const [toggle] = tipsToggles(details)
    expect(toggle).toHaveAccessibleName('Tips for Basil')
    await user.click(toggle)
    expect(panelOf(toggle)).toBeVisible()
    expect(await axeViolations()).toEqual([])
  })
})

describe('tips on done tasks in the month view', () => {
  it('shows no toggle in the day’s Completed list, and brings it back when undone', async () => {
    const user = renderPlan(planStorage('month', { done: [BASIL_START], showCompleted: true }))
    await user.click(screen.getByRole('button', { name: (n) => n.startsWith('Wed, Mar 24, 2027') }))

    const completed = tableNamed('Completed')
    expect(
      within(completed).getByRole('rowheader', { name: 'Basil: Start seeds indoors' }),
    ).toBeInTheDocument()
    expect(tipsToggles()).toHaveLength(0)
    expect(screen.queryByText(BASIL_TIPS)).not.toBeInTheDocument()
    expect(await axeViolations()).toEqual([])

    await user.click(
      within(completed).getByRole('checkbox', { name: 'Done Basil: Start seeds indoors' }),
    )
    const [toggle] = tipsToggles(tableNamed('Tasks for Wed, Mar 24, 2027'))
    expect(toggle).toHaveAccessibleName('Tips for Basil')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })
})

describe('tips leave the Setup page', () => {
  it('does not show the tips anywhere on Setup', async () => {
    const user = renderPlan(planStorage('list'))
    await goToPage(user, 'Setup')
    expect(screen.queryByText(BASIL_TIPS)).not.toBeInTheDocument()
    expect(tipsToggles()).toHaveLength(0)
  })
})
