import { useEffect, useRef, useState } from 'react'
import { Agenda } from './components/Agenda'
import { NotesPage } from './components/NotesPage'
import { PlantPicker } from './components/PlantPicker'
import { HydroponicsPage } from './components/HydroponicsPage'
import { ProblemsPage } from './components/ProblemsPage'
import { SettingsForm } from './components/SettingsForm'
import { buildAgenda } from './lib/agenda'
import { localIsoDate } from './lib/calendar'
import { isValidIsoDate, type IsoDate } from './lib/dates'
import type { FetchLike } from './lib/frostLookup'
import { restoreHydroNotes } from './lib/hydroponics'
import { currentSeasonYear, setGeneralNote, setPlantNote } from './lib/notes'
import { restoreYears } from './lib/notesBackup'
import { hasPlanInputs, PAGE_NAMES, pageFromHash, pageHash, PAGES, pageTitle, type Page } from './lib/pages'
import {
  clearSelection,
  gardenPlantIds,
  selectAllMain,
  setChosen,
  type SelectionList,
} from './lib/plantSelection'
import { loadState, saveState, type AppState, type StorageLike } from './lib/storage'
import { setDone } from './lib/tasks'
import type { ZipCentroids } from './lib/zip'

type Props = {
  /** Injected in tests; defaults to the browser's localStorage. */
  storage?: StorageLike
  /** Injected in tests; defaults to the user's local calendar date. */
  today?: IsoDate
  /** Injected in tests; defaults to the browser's fetch (used only by the ZIP lookup). */
  fetchFn?: FetchLike
  /** Injected in tests; defaults to loading the bundled ZIP list. */
  loadZipCentroids?: () => Promise<ZipCentroids>
}

/** A date input's value, or undefined while it is empty or incomplete. */
function dateOrUndefined(value: string): string | undefined {
  return isValidIsoDate(value) ? value : undefined
}

function App({ storage, today: injectedToday, fetchFn, loadZipCentroids }: Props) {
  // Read the clock once per mount, not on every render.
  const [localToday] = useState(() => localIsoDate(new Date()))
  const today = injectedToday ?? localToday
  const [state, setState] = useState<AppState>(() => loadState(storage))
  // Whether the last save failed; the Notes and Hydroponics pages show an error, since notes
  // are typed text.
  const [saveFailed, setSaveFailed] = useState(false)

  useEffect(() => {
    // Saving is the external system this effect syncs with; its result can only be known
    // here, after the write. The update is skipped when the result doesn't change.
    // oxlint-disable-next-line react/set-state-in-effect
    setSaveFailed(!saveState(state, storage))
  }, [state, storage])

  // The page comes from the URL hash. "#setup", "#plan", "#notes", "#plant-health" or
  // "#hydroponics" pins it; any other hash gets the default chosen at load, so finishing setup
  // doesn't jump the user away mid-task, and Back to the hash-less entry returns to the page it showed.
  const [readyAtLoad] = useState(() => hasPlanInputs(state.settings, state))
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

  const agenda = buildAgenda(
    state.settings,
    state.selectedPlantIds,
    state.fallCropPlantIds,
    state.fertilize,
  )

  function updateSettings(patch: Partial<AppState['settings']>) {
    setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }))
  }

  function handleToggle(list: SelectionList, id: string, checked: boolean) {
    setState((s) => setChosen(s, list, id, checked))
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
              onLastFrostChange={(v) => updateSettings({ lastFrost: dateOrUndefined(v) })}
              onFirstFrostChange={(v) => updateSettings({ firstFrost: dateOrUndefined(v) })}
              onLookupFill={({ lastFrost, firstFrost }) =>
                // Without a first frost from NOAA, the first frost field is left as it is.
                updateSettings(firstFrost === undefined ? { lastFrost } : { lastFrost, firstFrost })
              }
              fertilize={state.fertilize}
              onFertilizeChange={(patch) =>
                setState((s) => ({ ...s, fertilize: { ...s.fertilize, ...patch } }))
              }
              today={today}
              storage={storage}
              fetchFn={fetchFn}
              loadCentroids={loadZipCentroids}
            />
            <PlantPicker
              selectedPlantIds={state.selectedPlantIds}
              fallCropPlantIds={state.fallCropPlantIds}
              onToggle={handleToggle}
              onSelectAll={() => setState(selectAllMain)}
              onClear={() => setState(clearSelection)}
            />
            <p className="page-link">
              <a href={pageHash('plan')}>See my plan</a>
            </p>
          </>
        ) : page === 'notes' ? (
          <NotesPage
            notes={state.notes}
            gardenPlantIds={gardenPlantIds(state)}
            currentYear={currentSeasonYear(state.settings.lastFrost, today)}
            onGeneralChange={(year, text) =>
              setState((s) => ({ ...s, notes: setGeneralNote(s.notes, year, text) }))
            }
            onPlantChange={(year, plantId, field, text) =>
              setState((s) => ({ ...s, notes: setPlantNote(s.notes, year, plantId, field, text) }))
            }
            saveFailed={saveFailed}
            today={today}
            hydroponics={state.hydroponics}
            onRestore={(backup, years, withHydroponics) =>
              setState((s) => ({
                ...s,
                notes: restoreYears(s.notes, backup.notes, years),
                hydroponics:
                  withHydroponics && backup.hydroponics !== undefined
                    ? restoreHydroNotes(s.hydroponics, backup.hydroponics)
                    : s.hydroponics,
              }))
            }
          />
        ) : page === 'plant-health' ? (
          <ProblemsPage gardenPlantIds={gardenPlantIds(state)} />
        ) : page === 'hydroponics' ? (
          <HydroponicsPage
            hydroponics={state.hydroponics}
            onChange={(update) => setState((s) => ({ ...s, hydroponics: update(s.hydroponics) }))}
            saveFailed={saveFailed}
          />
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
