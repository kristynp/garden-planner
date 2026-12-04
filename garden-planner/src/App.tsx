import { useEffect, useState } from 'react'
import { Agenda } from './components/Agenda'
import { PlantPicker } from './components/PlantPicker'
import { SettingsForm } from './components/SettingsForm'
import { buildAgenda, parseBufferDays } from './lib/agenda'
import { isValidIsoDate } from './lib/dates'
import { PLANTS } from './lib/plants'
import { loadState, saveState, type AppState, type StorageLike } from './lib/storage'

type Props = {
  /** Injected in tests; defaults to the browser's localStorage. */
  storage?: StorageLike
}

/** A date input's value, or undefined while it is empty or incomplete. */
function dateOrUndefined(value: string): string | undefined {
  return isValidIsoDate(value) ? value : undefined
}

function App({ storage }: Props) {
  const [state, setState] = useState<AppState>(() => loadState(storage))
  // The buffer field keeps its raw text so invalid input can be shown and corrected;
  // only valid values reach `state` (and storage).
  const [bufferText, setBufferText] = useState(() => String(state.settings.safetyBufferDays))

  useEffect(() => {
    saveState(state, storage)
  }, [state, storage])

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
        <h1>Garden planner</h1>
        <p>When to start seeds, harden off and plant out, from your frost dates.</p>
      </header>
      <main className="layout">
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
          onSelectAll={() => setState((s) => ({ ...s, selectedPlantIds: PLANTS.map((p) => p.id) }))}
          onClear={() => setState((s) => ({ ...s, selectedPlantIds: [] }))}
        />
        <Agenda agenda={agenda} />
      </main>
    </>
  )
}

export default App
