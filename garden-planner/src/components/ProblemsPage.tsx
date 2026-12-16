import { useState } from 'react'
import { problemPhotoUrl } from '../lib/problemPhotos'
import {
  affectsText,
  groupProblemsByKind,
  PROBLEM_KIND_NAMES,
  problemCountText,
  PROBLEMS,
  problemsForPlants,
  type Problem,
} from '../lib/problems'
import { SmallPhoto } from './PlantPhoto'

/** The open row's photo is shown at 160px (the files are 320px, for sharp 2x screens). */
const LARGE_PHOTO_SIZE = 160

const EXTENSION_URL = 'https://extension.org/find-cooperative-extension-in-your-state/'

type Props = {
  /** Plants in the garden, chosen for spring, fall or both (see gardenPlantIds). */
  gardenPlantIds: readonly string[]
}

/**
 * Common garden problems, in three sections (pests, diseases, growing problems). Each is a
 * collapsed disclosure row; opening it shows the signs and what to do. When the garden has
 * plants, a checkbox (on by default, not saved) limits the list to problems affecting them.
 */
export function ProblemsPage({ gardenPlantIds }: Props) {
  const hasGarden = gardenPlantIds.length > 0
  const [onlyMine, setOnlyMine] = useState(hasGarden)
  // Empty until the user changes the filter, so nothing is announced when the page opens.
  const [announcement, setAnnouncement] = useState('')

  const filtering = hasGarden && onlyMine
  const shown = filtering ? problemsForPlants(PROBLEMS, gardenPlantIds) : PROBLEMS
  const groups = groupProblemsByKind(shown)

  function handleFilterChange(checked: boolean) {
    setOnlyMine(checked)
    const count = checked ? problemsForPlants(PROBLEMS, gardenPlantIds).length : PROBLEMS.length
    setAnnouncement(problemCountText(count))
  }

  return (
    <>
      <div className="card problems-top">
        <p>
          Common garden problems, how to spot them and what to do. For anything serious, or
          anything you can’t identify, ask your{' '}
          <a href={EXTENSION_URL}>local extension office</a>.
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
                <ProblemRow key={problem.id} problem={problem} />
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}

/**
 * One problem as a native disclosure: the summary row shows a small decorative photo, the
 * name and what it affects; the body shows a larger photo (when there is one), the signs
 * and what to do.
 */
function ProblemRow({ problem }: { problem: Problem }) {
  const photoUrl = problemPhotoUrl(problem.id)
  return (
    <li>
      <details className="problem">
        <summary>
          <span className="problem-icon" aria-hidden="true" />
          <SmallPhoto url={photoUrl} />
          <span className="problem-summary-text">
            <span className="problem-name">{problem.name}</span>
            <span className="problem-affects">Affects: {affectsText(problem)}</span>
          </span>
        </summary>
        <div className="problem-body">
          {photoUrl !== undefined && (
            <img
              className="problem-photo-large"
              src={photoUrl}
              alt={problem.photoAlt ?? ''}
              width={LARGE_PHOTO_SIZE}
              height={LARGE_PHOTO_SIZE}
              loading="lazy"
              decoding="async"
            />
          )}
          <div className="problem-text">
            <h4>Signs</h4>
            <ul>
              {problem.signs.map((sign) => (
                <li key={sign}>{sign}</li>
              ))}
            </ul>
            <h4>What to do</h4>
            <ul>
              {problem.whatToDo.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          </div>
        </div>
      </details>
    </li>
  )
}
