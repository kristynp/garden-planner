import { useState } from 'react'
import { hydroProblemPhotoUrl } from '../lib/hydroProblemPhotos'
import { HYDRO_PROBLEMS } from '../lib/hydroProblems'
import { lookAlikeItems } from '../lib/lookAlikes'
import {
  PLANT_HEALTH_VIEW_NAMES,
  PLANT_HEALTH_VIEWS,
  type PlantHealthView,
} from '../lib/pages'
import { problemPhotoUrl } from '../lib/problemPhotos'
import {
  affectsText,
  groupProblemsByKind,
  PROBLEM_KIND_NAMES,
  problemCountText,
  PROBLEMS,
  problemsForPlants,
} from '../lib/problems'
import { usePlantCatalog } from './plantCatalogContext'
import { ProblemRow } from './ProblemRow'
import { ToggleSwitch } from './ToggleSwitch'

const EXTENSION_URL = 'https://extension.org/find-cooperative-extension-in-your-state/'

type Props = {
  /** Plants in the garden, chosen for spring, fall or both (see gardenPlantIds). */
  gardenPlantIds: readonly string[]
  /** Which problems to show; it comes from the URL hash (see plantHealthViewFromHash). */
  view: PlantHealthView
  onViewChange: (view: PlantHealthView) => void
}

/** Every hydroponic problem is always shown, so every look-alike can be opened. */
const HYDRO_IDS: ReadonlySet<string> = new Set(HYDRO_PROBLEMS.map((p) => p.id))

const VIEW_OPTIONS = PLANT_HEALTH_VIEWS.map((value) => ({
  value,
  label: PLANT_HEALTH_VIEW_NAMES[value],
}))

/** "For anything serious, … ask your local extension office." Shared by both views. */
function ExtensionAdvice() {
  return (
    <>
      For anything serious, or anything you can’t identify, ask your{' '}
      <a href={EXTENSION_URL}>local extension office</a>.
    </>
  )
}

/**
 * The Plant health page, with two views picked by a switch at the top: Garden and
 * Hydroponics. Each view has its own URL hash, so the switch, links, bookmarks and
 * back/forward all agree.
 *
 * Garden: common garden problems, in three sections (pests, diseases, growing problems).
 * Each is a collapsed disclosure row; opening it shows the signs and what to do. When the
 * garden has plants, a checkbox (on by default, not saved) limits the list to problems
 * affecting them. Hydroponics: common problems in hydroponic units, as the same rows.
 */
export function ProblemsPage({ gardenPlantIds, view, onViewChange }: Props) {
  const catalog = usePlantCatalog()
  const hasGarden = gardenPlantIds.length > 0
  const [onlyMine, setOnlyMine] = useState(hasGarden)
  // Empty until the user changes the filter, so nothing is announced when the page opens.
  const [announcement, setAnnouncement] = useState('')
  // Clear the announcement when the view changes (by the switch, a link or Back), so the
  // Garden view's status region doesn't come back holding an old count and read it again.
  const [announcedView, setAnnouncedView] = useState(view)
  if (view !== announcedView) {
    setAnnouncedView(view)
    setAnnouncement('')
  }

  const filtering = hasGarden && onlyMine
  const shown = filtering ? problemsForPlants(PROBLEMS, gardenPlantIds, catalog) : PROBLEMS
  const groups = groupProblemsByKind(shown)
  // A look-alike filtered out of the list is named without a link (see lookAlikeItems).
  const shownIds = new Set(shown.map((p) => p.id))

  function handleFilterChange(checked: boolean) {
    setOnlyMine(checked)
    const count = checked
      ? problemsForPlants(PROBLEMS, gardenPlantIds, catalog).length
      : PROBLEMS.length
    setAnnouncement(problemCountText(count))
  }

  const viewSwitch = (
    <ToggleSwitch
      label="Plant health view"
      options={VIEW_OPTIONS}
      value={view}
      onChange={onViewChange}
    />
  )

  if (view === 'hydroponics') {
    return (
      <>
        {viewSwitch}
        <section className="card" aria-labelledby="problems-hydroponic-heading">
          <h3 id="problems-hydroponic-heading">Hydroponic problems</h3>
          <p>
            Common problems in hydroponic units, how to spot them and what to do.{' '}
            <ExtensionAdvice />
          </p>
          <ul className="problem-list">
            {HYDRO_PROBLEMS.map((problem) => (
              <ProblemRow
                key={problem.id}
                problem={problem}
                photoUrl={hydroProblemPhotoUrl(problem.id)}
                lookAlikes={lookAlikeItems(problem, HYDRO_PROBLEMS, HYDRO_IDS)}
              />
            ))}
          </ul>
        </section>
      </>
    )
  }

  return (
    <>
      {viewSwitch}
      <div className="card problems-top">
        <p>
          Common garden problems, how to spot them and what to do. <ExtensionAdvice />
        </p>
        {hasGarden && (
          <div className="check-field">
            <input
              type="checkbox"
              id="problems-only-mine"
              checked={onlyMine}
              onChange={(e) => handleFilterChange(e.target.checked)}
            />
            <label htmlFor="problems-only-mine">Only show plants in my garden</label>
          </div>
        )}
        <div role="status" className="visually-hidden">
          {announcement}
        </div>
      </div>

      {groups.map((group) => {
        const headingId = `problems-${group.kind}-heading`
        return (
          <section key={group.kind} className="card" aria-labelledby={headingId}>
            <h3 id={headingId}>{PROBLEM_KIND_NAMES[group.kind]}</h3>
            <ul className="problem-list">
              {group.problems.map((problem) => (
                <ProblemRow
                  key={problem.id}
                  problem={problem}
                  photoUrl={problemPhotoUrl(problem.id)}
                  detail={`Affects: ${affectsText(problem)}`}
                  lookAlikes={lookAlikeItems(problem, PROBLEMS, shownIds)}
                />
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}
