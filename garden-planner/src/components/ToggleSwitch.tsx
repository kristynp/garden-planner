type Option<T extends string> = { value: T; label: string }

type Props<T extends string> = {
  /** The group's accessible name, e.g. "Schedule view". */
  label: string
  options: readonly Option<T>[]
  value: T
  onChange: (value: T) => void
}

/**
 * A segmented switch: toggle buttons (aria-pressed) in a labelled group, not the tabs
 * pattern, since each button just picks a view. Styled by .view-switch in index.css.
 */
export function ToggleSwitch<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <div role="group" aria-label={label} className="button-row view-switch">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
