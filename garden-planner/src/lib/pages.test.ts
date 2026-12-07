import { describe, expect, it } from 'vitest'
import { hasPlanInputs, PAGE_NAMES, pageFromHash, pageHash, PAGES, pageTitle } from './pages'

describe('pageFromHash', () => {
  it.each([
    ['#setup', false, 'setup'],
    ['#setup', true, 'setup'],
    ['#plan', false, 'plan'],
    ['#plan', true, 'plan'],
    ['#notes', false, 'notes'],
    ['#notes', true, 'notes'],
  ] as const)('%s (ready: %s) picks %s', (hash, ready, expected) => {
    expect(pageFromHash(hash, ready)).toBe(expected)
  })

  it.each(['', '#', '#unknown', '#Plan', '#plan/', 'plan', '#setup#plan', '#Notes', 'notes', '#note'])(
    'falls back to the default for %j',
    (hash) => {
      expect(pageFromHash(hash, false)).toBe('setup')
      expect(pageFromHash(hash, true)).toBe('plan')
    },
  )
})

describe('hasPlanInputs', () => {
  it('needs both a last frost date and a plant', () => {
    expect(hasPlanInputs({}, [])).toBe(false)
    expect(hasPlanInputs({ lastFrost: '2027-05-05' }, [])).toBe(false)
    expect(hasPlanInputs({}, ['tomato'])).toBe(false)
    expect(hasPlanInputs({ lastFrost: '2027-05-05' }, ['tomato'])).toBe(true)
  })

  it('ignores plant ids that are not in the catalog', () => {
    expect(hasPlanInputs({ lastFrost: '2027-05-05' }, ['not-a-plant'])).toBe(false)
    expect(hasPlanInputs({ lastFrost: '2027-05-05' }, ['not-a-plant', 'tomato'])).toBe(true)
  })
})

describe('pageHash and pageTitle', () => {
  it('round-trips through pageFromHash', () => {
    expect(pageFromHash(pageHash('setup'), true)).toBe('setup')
    expect(pageFromHash(pageHash('plan'), false)).toBe('plan')
    expect(pageFromHash(pageHash('notes'), false)).toBe('notes')
    expect(pageHash('notes')).toBe('#notes')
  })

  it('names the page first, then the app', () => {
    expect(pageTitle('setup')).toBe('Setup – Garden planner')
    expect(pageTitle('plan')).toBe('My plan – Garden planner')
    expect(pageTitle('notes')).toBe('Notes – Garden planner')
  })
})

describe('PAGES', () => {
  it('lists Notes after My plan, each with a name', () => {
    expect(PAGES).toEqual(['setup', 'plan', 'notes'])
    expect(PAGES.map((p) => PAGE_NAMES[p])).toEqual(['Setup', 'My plan', 'Notes'])
  })
})
