import type { ViewMode } from '../lib/storage'
import { ToggleSwitch } from './ToggleSwitch'

type Props = {
  view: ViewMode
  onChange: (view: ViewMode) => void
}

const OPTIONS: { value: ViewMode; label: string }[] = [
  { value: 'list', label: 'List' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
]

/** The My plan schedule's List / Week / Month switch. */
export function ViewSwitch({ view, onChange }: Props) {
  return <ToggleSwitch label="Schedule view" options={OPTIONS} value={view} onChange={onChange} />
}
