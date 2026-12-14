// @vitest-environment jsdom
// Small decorative pictures in the My plan list view: each plant task shows its plant's
// photo and each "Fertilize garden" task a watering can. The week and month views have none.
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import wateringCanUrl from './assets/watering-can.svg'
import { defaultState, saveState, type AppState, type ViewMode } from './lib/storage'
import { axeViolations, copyIndexHtmlLangAndTitle, MemoryStorage, resetHash } from './test-utils'

const LAST_FROST = '2027-05-19'
// The day before the first fertilize reminder, so the week view opens on it.
const TODAY = '2027-05-18'

afterEach(() => {
  cleanup()
  resetHash()
})

beforeEach(() => {
  resetHash()
  copyIndexHtmlLangAndTitle()
})

/** Tomato and winter savory, fertilizing reminders on (the default). */
function planStorage(view: ViewMode = 'list', extra: Partial<AppState> = {}): MemoryStorage {
  const storage = new MemoryStorage()
  saveState(
    {
      ...defaultState(),
      settings: { lastFrost: LAST_FROST },
      selectedPlantIds: ['tomato', 'winter-savory'],
      view,
      ...extra,
    },
    storage,
  )
  return storage
}

function renderPlan(storage = planStorage()) {
  const user = userEvent.setup()
  render(<App storage={storage} today={TODAY} />)
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('My plan')
  return user
}

function schedule(): HTMLElement {
  return screen.getByRole('region', { name: 'Plant schedule' })
}

function rowHeader(name: string): HTMLElement {
  return within(schedule()).getAllByRole('rowheader', { name })[0] as HTMLElement
}

function onlyImg(header: HTMLElement): HTMLImageElement {
  const imgs = header.querySelectorAll('img')
  expect(imgs).toHaveLength(1)
  return imgs[0] as HTMLImageElement
}

function expectDecorative(img: HTMLImageElement) {
  expect(img).toHaveAttribute('alt', '')
  expect(img).toHaveAttribute('width', '56')
  expect(img).toHaveAttribute('height', '56')
  expect(img).toHaveAttribute('loading', 'lazy')
  expect(img).toHaveAttribute('decoding', 'async')
  expect(img).not.toHaveAttribute('src', expect.stringMatching(/^https?:/))
}

describe('list view photos', () => {
  it("shows each plant task's photo beside its name, with the Tips toggle under the name", () => {
    renderPlan()
    const header = rowHeader('Winter savory: Start seeds indoors')
    const img = onlyImg(header)
    expectDecorative(img)
    expect(img).toHaveClass('plant-photo')
    expect(img).toHaveAttribute('src', expect.stringMatching(/winter-savory\.jpg/))
    // The name and the Tips toggle share a column beside the photo.
    const text = header.querySelector('.task-text')
    expect(text).not.toBeNull()
    expect(text?.querySelector('.task-name')).not.toBeNull()
    expect(within(text as HTMLElement).getByRole('button', { name: /^Tips\b/ })).toBeInTheDocument()
    expect(img.nextElementSibling).toBe(text)

    expect(onlyImg(rowHeader('Tomato: Start seeds indoors'))).toHaveAttribute(
      'src',
      expect.stringMatching(/tomato\.jpg/),
    )
  })

  it('shows a watering can, not a plant photo, for Fertilize garden', () => {
    renderPlan()
    const img = onlyImg(rowHeader('Fertilize garden'))
    expectDecorative(img)
    // Vite may inline the small SVG as a data URL; either way it is bundled, not fetched.
    expect(img).toHaveAttribute('src', wateringCanUrl)
    expect(img).not.toHaveAttribute('src', expect.stringMatching(/\.jpg/))
    expect(img).toHaveClass('plant-photo', 'task-photo-icon')
  })

  it('keeps the photo on completed tasks', async () => {
    const storage = planStorage('list', {
      done: ['tomato-startIndoors-2027'],
      showCompleted: true,
    })
    renderPlan(storage)
    const completed = within(schedule()).getByRole('table', { name: 'Completed' })
    const header = within(completed).getByRole('rowheader', { name: 'Tomato: Start seeds indoors' })
    expect(onlyImg(header)).toHaveAttribute('src', expect.stringMatching(/tomato\.jpg/))
  })

  it('leaves the row, checkbox and Tips names unchanged and exposes no images', () => {
    renderPlan()
    expect(rowHeader('Tomato: Start seeds indoors')).toHaveAccessibleName(
      'Tomato: Start seeds indoors',
    )
    expect(
      within(schedule()).getAllByRole('checkbox', { name: 'Done Tomato: Start seeds indoors' }),
    ).toHaveLength(1)
    expect(
      within(schedule()).getAllByRole('checkbox', { name: 'Done Fertilize garden' }).length,
    ).toBeGreaterThan(0)
    expect(
      within(rowHeader('Winter savory: Start seeds indoors')).getByRole('button', {
        name: 'Tips for Winter savory',
      }),
    ).toBeInTheDocument()
    expect(
      within(rowHeader('Fertilize garden')).getByRole('button', { name: 'Tips for fertilizing' }),
    ).toBeInTheDocument()
    expect(within(schedule()).queryAllByRole('img')).toHaveLength(0)
  })

  it('lists winter savory under "Go light or skip" in the fertilize tips', async () => {
    const user = renderPlan()
    const toggle = within(rowHeader('Fertilize garden')).getByRole('button', { name: /^Tips\b/ })
    await user.click(toggle)
    const panel = document.getElementById(toggle.getAttribute('aria-controls') ?? '')
    expect(panel).toHaveTextContent('Go light or skip: Winter savory.')
  })

  it('has no axe violations, with Tips open', async () => {
    const user = renderPlan()
    await user.click(
      within(rowHeader('Fertilize garden')).getByRole('button', { name: /^Tips\b/ }),
    )
    expect(await axeViolations()).toEqual([])
  })
})

describe('calendar views', () => {
  it('show no photos in the week view', () => {
    renderPlan(planStorage('week'))
    expect(within(schedule()).getAllByRole('rowheader').length).toBeGreaterThan(0)
    expect(schedule().querySelectorAll('img, .plant-photo')).toHaveLength(0)
  })

  it('show no photos in the month view or its day details', async () => {
    const user = renderPlan(planStorage('month'))
    const day = schedule().querySelector<HTMLElement>('[data-date="2027-05-19"]')
    if (!day) throw new Error('no May 19 day button')
    await user.click(day)
    const details = within(schedule()).getByRole('table', { name: /^Tasks for/ })
    expect(within(details).getAllByRole('rowheader').length).toBeGreaterThan(0)
    expect(schedule().querySelectorAll('img, .plant-photo')).toHaveLength(0)
  })
})
