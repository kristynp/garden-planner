import type { ViewMode } from '../lib/storage'

type Props = {
  view: ViewMode
  onChange: (view: ViewMode) => void
}

const OPTIONS: { value: ViewMode; label: string }[] = [
  { value: 'list', label: 'List' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
]

/** Toggle buttons (aria-pressed), not the tabs pattern: each just picks a view. */
export function ViewSwitch({ view, onChange }: Props) {
  return (
    <div role="group" aria-label="Schedule view" className="button-row view-switch">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={view === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
