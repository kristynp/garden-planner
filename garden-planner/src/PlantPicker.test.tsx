// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { PlantPhoto } from './components/PlantPhoto'
import { PLANTS } from './lib/plants'
import { defaultState, saveState, STORAGE_KEY, type AppState } from './lib/storage'
import {
  axeViolations,
  copyIndexHtmlLangAndTitle,
  FERTILIZE_OFF,
  goToPage,
  MemoryStorage,
  resetHash,
  setDate,
  storageWithoutFertilizing,
} from './test-utils'

const LAST_FROST = '2027-05-05'
const FIRST_FROST = '2027-10-07'

afterEach(() => {
  cleanup()
  resetHash()
})

beforeEach(() => {
  resetHash()
  copyIndexHtmlLangAndTitle()
})

function stored(storage: MemoryStorage): AppState {
  return JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}') as AppState
}

function pickerTable(): HTMLElement {
  return screen.getByRole('table', { name: 'Plants' })
}

function plantRow(name: string): HTMLElement {
  const header = within(pickerTable()).getByRole('rowheader', { name })
  const row = header.closest('tr')
  if (!row) throw new Error(`no row for ${name}`)
  return row
}

function box(name: string): HTMLInputElement {
  return screen.getByRole('checkbox', { name }) as HTMLInputElement
}

function schedule(): HTMLElement {
  return screen.getByRole('region', { name: 'Plant schedule' })
}

function hasTask(name: string): boolean {
  return within(schedule())
    .queryAllByRole('row')
    .some((tr) => tr.textContent?.includes(name))
}

function renderWithFrosts(extra: Partial<AppState> = {}) {
  const storage = storageWithoutFertilizing()
  saveState(
    {
      ...defaultState(),
      fertilize: FERTILIZE_OFF,
      settings: { lastFrost: LAST_FROST, firstFrost: FIRST_FROST },
      ...extra,
    },
    storage,
  )
  window.history.replaceState(null, '', '#setup')
  render(<App storage={storage} />)
  return storage
}

describe('plant picker table', () => {
  it('is a table named by the Plants heading, with Plant, Spring and Fall columns', () => {
    render(<App storage={storageWithoutFertilizing()} />)
    const table = pickerTable()
    expect(table).toHaveAttribute('aria-labelledby', 'plants-heading')
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Plant',
      'Spring',
      'Fall',
    ])
    // One row per plant, in catalog (alphabetical) order, named by a row header.
    const rowHeaders = within(table).getAllByRole('rowheader')
    expect(rowHeaders.map((h) => h.textContent)).toEqual(PLANTS.map((p) => p.name))
    for (const header of rowHeaders) expect(header).toHaveAttribute('scope', 'row')
    for (const header of within(table).getAllByRole('columnheader')) {
      expect(header).toHaveAttribute('scope', 'col')
    }
  })

  it('names each checkbox by its column and plant', () => {
    render(<App storage={storageWithoutFertilizing()} />)
    const lettuce = plantRow('Lettuce')
    const [spring, fall] = within(lettuce).getAllByRole('checkbox')
    expect(spring).toHaveAccessibleName('Spring Lettuce')
    expect(fall).toHaveAccessibleName('Fall Lettuce')
    // Every name is unique.
    const names = screen.getAllByRole('checkbox').map((b) => b.getAttribute('aria-labelledby'))
    expect(new Set(names).size).toBe(names.length)
  })

  it('gives a one-option plant a single box, and says so for the empty season', () => {
    render(<App storage={storageWithoutFertilizing()} />)
    const tomato = plantRow('Tomato')
    expect(within(tomato).getAllByRole('checkbox')).toHaveLength(1)
    expect(box('Spring Tomato')).toBeInTheDocument()
    const [, springCell, fallCell] = tomato.children
    expect(within(springCell as HTMLElement).getByRole('checkbox')).toBe(box('Spring Tomato'))
    expect(fallCell).toHaveTextContent('No fall planting')
    expect(within(fallCell as HTMLElement).getByText('No fall planting')).toHaveClass(
      'visually-hidden',
    )
    // No visible dash or disabled box.
    expect(fallCell.textContent).toBe('No fall planting')

    const garlic = plantRow('Garlic')
    expect(within(garlic).getAllByRole('checkbox')).toHaveLength(1)
    expect(box('Fall Garlic')).toBeInTheDocument()
    expect(garlic.children[1]).toHaveTextContent('No spring planting')
    expect(garlic.children[2]).toContainElement(box('Fall Garlic'))
    for (const b of screen.getAllByRole('checkbox')) expect(b).toBeEnabled()
  })

  it('has every checkbox in the tab order, row by row', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} />)
    await user.click(box('Fall Garlic'))
    await user.tab()
    expect(box('Fall Hyacinth')).toHaveFocus()
  })

  it('is not a second "Plants" landmark: only the table is named', () => {
    render(<App storage={storageWithoutFertilizing()} />)
    expect(screen.queryByRole('region', { name: 'Plants' })).not.toBeInTheDocument()
    expect(pickerTable().closest('section')).not.toHaveAttribute('aria-labelledby')
  })

  it('has no axe violations', async () => {
    render(<App storage={storageWithoutFertilizing()} />)
    expect(await axeViolations()).toEqual([])
  })
})

describe('long plant names', () => {
  it('may wrap after a slash, without changing the name or the checkbox names', () => {
    render(<App storage={storageWithoutFertilizing()} />)
    const name = document.getElementById('plant-name-bottle-gourd')
    if (!name) throw new Error('no bottle gourd name')
    expect(name).toHaveTextContent('Bottle gourd (birdhouse/hard-shell)')
    expect(name.innerHTML).toBe('Bottle gourd (birdhouse/<wbr>hard-shell)')
    expect(
      screen.getByRole('checkbox', { name: 'Spring Bottle gourd (birdhouse/hard-shell)' }),
    ).toBeInTheDocument()
  })

  it('leaves names without a slash as they are', () => {
    render(<App storage={storageWithoutFertilizing()} />)
    expect(document.getElementById('plant-name-tomato')?.innerHTML).toBe('Tomato')
  })
})

describe('plant photos', () => {
  it('shows a decorative bundled photo beside each plant name', () => {
    render(<App storage={storageWithoutFertilizing()} />)
    const header = within(plantRow('Tomato')).getByRole('rowheader')
    // alt="" makes the img presentational, so query it by tag.
    const img = header.querySelector('img')
    expect(img).not.toBeNull()
    expect(img).toHaveAttribute('alt', '')
    expect(img).toHaveAttribute('src', expect.stringMatching(/tomato\.jpg/))
    expect(img).not.toHaveAttribute('src', expect.stringMatching(/^https?:/))
    expect(img).toHaveAttribute('width', '56')
    expect(img).toHaveAttribute('height', '56')
    expect(img).toHaveAttribute('loading', 'lazy')
    expect(img).toHaveAttribute('decoding', 'async')
    // Every row has exactly one photo; no images are exposed to assistive tech.
    for (const rowHeader of within(pickerTable()).getAllByRole('rowheader')) {
      expect(rowHeader.querySelectorAll('img')).toHaveLength(1)
    }
    expect(within(pickerTable()).queryAllByRole('img')).toHaveLength(0)
  })

  it('leaves the checkbox names and row names as just the plant name', () => {
    render(<App storage={storageWithoutFertilizing()} />)
    expect(box('Spring Tomato')).toHaveAccessibleName('Spring Tomato')
    expect(box('Fall Lettuce')).toHaveAccessibleName('Fall Lettuce')
    const [, nameId] = (box('Spring Tomato').getAttribute('aria-labelledby') ?? '').split(' ')
    const target = document.getElementById(nameId ?? '')
    expect(target?.textContent).toBe('Tomato')
    expect(target?.querySelector('img, [aria-hidden]')).toBeNull()
    expect(within(pickerTable()).getByRole('rowheader', { name: 'Tomato' })).toBeInTheDocument()
  })

  it('shows a same-size hidden placeholder, not a broken image, for a plant with no photo', () => {
    const { container } = render(<PlantPhoto plantId="my-own-plant" />)
    expect(container.querySelector('img')).toBeNull()
    const placeholder = container.firstElementChild
    expect(placeholder).toHaveClass('plant-photo', 'plant-photo-placeholder')
    expect(placeholder).toHaveAttribute('aria-hidden', 'true')
    expect(placeholder?.textContent).toBe('')
  })
})

describe('toggling Spring and Fall', () => {
  it('adds and removes the spring and fall tasks independently', async () => {
    const user = userEvent.setup()
    const storage = renderWithFrosts()

    await user.click(box('Spring Pea'))
    expect(stored(storage)).toMatchObject({ selectedPlantIds: ['pea'], fallCropPlantIds: [] })
    await goToPage(user, 'My plan')
    expect(hasTask('Pea: Direct sow outdoors')).toBe(true)
    expect(hasTask('Pea: Sow fall crop outdoors')).toBe(false)

    await goToPage(user, 'Setup')
    await user.click(box('Fall Pea'))
    await goToPage(user, 'My plan')
    expect(hasTask('Pea: Direct sow outdoors')).toBe(true)
    expect(hasTask('Pea: Sow fall crop outdoors')).toBe(true)

    await goToPage(user, 'Setup')
    await user.click(box('Spring Pea'))
    expect(stored(storage)).toMatchObject({ selectedPlantIds: [], fallCropPlantIds: ['pea'] })
    await goToPage(user, 'My plan')
    expect(hasTask('Pea: Direct sow outdoors')).toBe(false)
    expect(hasTask('Pea: Sow fall crop outdoors')).toBe(true)

    await goToPage(user, 'Setup')
    await user.click(box('Fall Pea'))
    await goToPage(user, 'My plan')
    expect(screen.getByRole('status')).toHaveTextContent('Pick at least one plant')
  })

  it('schedules a fall-only plant from its Fall box', async () => {
    const user = userEvent.setup()
    const storage = renderWithFrosts()
    await user.click(box('Fall Tulip'))
    // Stored as the main planting, as before, so old saves keep working.
    expect(stored(storage)).toMatchObject({ selectedPlantIds: ['tulip'], fallCropPlantIds: [] })
    await goToPage(user, 'My plan')
    expect(hasTask('Tulip: Plant in fall')).toBe(true)
  })

  it('treats a fall-only crop as a plan when the app opens', () => {
    const storage = storageWithoutFertilizing()
    saveState(
      { ...defaultState(), fertilize: FERTILIZE_OFF, settings: { lastFrost: LAST_FROST }, fallCropPlantIds: ['lettuce'] },
      storage,
    )
    render(<App storage={storage} />)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('My plan')
  })
})

describe('Select all and Clear', () => {
  it('select all ticks the main plantings only; clear unticks everything', async () => {
    const user = userEvent.setup()
    renderWithFrosts({ fallCropPlantIds: ['lettuce'] })
    await user.click(screen.getByRole('button', { name: 'Select all' }))
    expect(box('Spring Tomato')).toBeChecked()
    expect(box('Spring Lettuce')).toBeChecked()
    expect(box('Fall Garlic')).toBeChecked()
    // Fall crops are left as they were.
    expect(box('Fall Lettuce')).toBeChecked()
    expect(box('Fall Pea')).not.toBeChecked()
    expect(box('Fall Broccoli')).not.toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Clear' }))
    for (const b of screen.getAllByRole('checkbox')) expect(b).not.toBeChecked()
  })
})

describe('fall-only plants elsewhere', () => {
  it('get a row on the Notes page', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} today="2026-12-07" />)
    setDate(/last spring frost/i, LAST_FROST)
    await user.click(box('Fall Lettuce'))
    await goToPage(user, 'Notes')
    const plants = screen.getByRole('region', { name: 'Plants' })
    expect(within(plants).getByRole('heading', { level: 4, name: 'Lettuce' })).toBeInTheDocument()
    expect(plants).not.toHaveTextContent('No plants chosen yet.')
  })
})
