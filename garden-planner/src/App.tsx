import { useEffect, useRef, useState } from 'react'
import { Agenda } from './components/Agenda'
import { PlantPicker } from './components/PlantPicker'
import { SettingsForm } from './components/SettingsForm'
import { buildAgenda, parseBufferDays } from './lib/agenda'
import { localIsoDate } from './lib/calendar'
import { isValidIsoDate, type IsoDate } from './lib/dates'
import { hasPlanInputs, PAGE_NAMES, pageFromHash, pageHash, PAGES, pageTitle, type Page } from './lib/pages'
import { PLANTS } from './lib/plants'
import { loadState, saveState, type AppState, type StorageLike } from './lib/storage'
import { setDone } from './lib/tasks'

type Props = {
  /** Injected in tests; defaults to the browser's localStorage. */
  storage?: StorageLike
  /** Injected in tests; defaults to the user's local calendar date. */
  today?: IsoDate
}

/** A date input's value, or undefined while it is empty or incomplete. */
function dateOrUndefined(value: string): string | undefined {
  return isValidIsoDate(value) ? value : undefined
}

function App({ storage, today: injectedToday }: Props) {
  // Read the clock once per mount, not on every render.
  const [localToday] = useState(() => localIsoDate(new Date()))
  const today = injectedToday ?? localToday
  const [state, setState] = useState<AppState>(() => loadState(storage))
  // The buffer field keeps its raw text so invalid input can be shown and corrected;
  // only valid values reach `state` (and storage).
  const [bufferText, setBufferText] = useState(() => String(state.settings.safetyBufferDays))

  useEffect(() => {
    saveState(state, storage)
  }, [state, storage])

  // The page comes from the URL hash. Only "#setup" or "#plan" pins it; any other hash gets
  // the default chosen at load, so finishing setup doesn't jump the user away mid-task, and
  // Back to the hash-less entry returns to the page it showed.
  const [readyAtLoad] = useState(() => hasPlanInputs(state.settings, state.selectedPlantIds))
  const [page, setPage] = useState<Page>(() => pageFromHash(window.location.hash, readyAtLoad))
  const pageHeadingRef = useRef<HTMLHeadingElement>(null)
  // Set only when the user switches pages, so focus stays put on the first load.
  const focusPageHeading = useRef(false)

  // The page shown (or about to be), read by the hashchange listener so it's registered once.
  const shownPage = useRef(page)

  useEffect(() => {
    function handleHashChange() {
      const next = pageFromHash(window.location.hash, readyAtLoad)
      if (next === shownPage.current) return
      // Updated here too, so two quick hash changes before a re-render compare correctly.
      shownPage.current = next
      focusPageHeading.current = true
      setPage(next)
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [readyAtLoad]) // readyAtLoad never changes, so this runs once per mount.

  useEffect(() => {
    shownPage.current = page
    document.title = pageTitle(page)
    if (focusPageHeading.current) {
      focusPageHeading.current = false
      pageHeadingRef.current?.focus()
    }
  }, [page])

  const bufferParse = parseBufferDays(bufferText)
  const bufferError = bufferParse.ok ? undefined : bufferParse.error
  const agenda = buildAgenda(state.settings, state.selectedPlantIds, bufferParse.ok)

  function updateSettings(patch: Partial<AppState['settings']>) {
    setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }))
  }

  function handleBufferTextChange(text: string) {
    setBufferText(text)
    const parsed = parseBufferDays(text)
    if (parsed.ok) updateSettings({ safetyBufferDays: parsed.value })
  }

  function handleToggle(id: string, checked: boolean) {
    setState((s) => {
      const others = s.selectedPlantIds.filter((p) => p !== id)
      return { ...s, selectedPlantIds: checked ? [...others, id] : others }
    })
  }

  return (
    <>
      <header className="site-header">
        <h1>
          <span aria-hidden="true">🌱</span>Garden planner
        </h1>
        <p>When to start seeds, harden off and plant out, from your frost dates.</p>
        <nav aria-label="Pages" className="page-nav">
          <ul>
            {PAGES.map((p) => (
              <li key={p}>
                <a href={pageHash(p)} aria-current={p === page ? 'page' : undefined}>
                  {PAGE_NAMES[p]}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main className="layout">
        {/* tabIndex -1: focusable by script when the page changes, not in the tab order. */}
        <h2 ref={pageHeadingRef} tabIndex={-1} className="page-heading">
          {PAGE_NAMES[page]}
        </h2>
        {page === 'setup' ? (
          <>
            <SettingsForm
              settings={state.settings}
              bufferText={bufferText}
              bufferError={bufferError}
              onLastFrostChange={(v) => updateSettings({ lastFrost: dateOrUndefined(v) })}
              onFirstFrostChange={(v) => updateSettings({ firstFrost: dateOrUndefined(v) })}
              onBufferTextChange={handleBufferTextChange}
            />
            <PlantPicker
              selectedPlantIds={state.selectedPlantIds}
              onToggle={handleToggle}
              onSelectAll={() =>
                setState((s) => ({ ...s, selectedPlantIds: PLANTS.map((p) => p.id) }))
              }
              onClear={() => setState((s) => ({ ...s, selectedPlantIds: [] }))}
            />
            <p className="page-link">
              <a href={pageHash('plan')}>See my plan</a>
            </p>
          </>
        ) : (
          <Agenda
            agenda={agenda}
            view={state.view}
            onViewChange={(view) => setState((s) => ({ ...s, view }))}
            today={today}
            done={state.done}
            onDoneChange={(key, done) => setState((s) => ({ ...s, done: setDone(s.done, key, done) }))}
            showCompleted={state.showCompleted}
            onShowCompletedChange={(showCompleted) => setState((s) => ({ ...s, showCompleted }))}
          />
        )}
      </main>
    </>
  )
}

export default App
