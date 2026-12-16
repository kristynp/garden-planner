import type { ProblemInfo } from '../lib/problems'
import { SmallPhoto } from './PlantPhoto'

/** The open row's photo is shown at 160px (the files are 320px, for sharp 2x screens). */
const LARGE_PHOTO_SIZE = 160

type Props = {
  problem: ProblemInfo
  /** The problem's bundled photo, or undefined for a plain placeholder. */
  photoUrl: string | undefined
  /** An optional line under the name in the summary, e.g. "Affects: Tomato". */
  detail?: string
}

/**
 * One problem as a native disclosure, used by the Plant health and Hydroponics pages: the
 * summary row shows a small decorative photo, the name and an optional detail line; the body
 * shows a larger photo (when there is one), the signs and what to do.
 */
export function ProblemRow({ problem, photoUrl, detail }: Props) {
  return (
    <li>
      <details className="problem">
        <summary>
          <span className="problem-icon" aria-hidden="true" />
          <SmallPhoto url={photoUrl} />
          <span className="problem-summary-text">
            <span className="problem-name">{problem.name}</span>
            {detail !== undefined && <span className="problem-affects">{detail}</span>}
          </span>
        </summary>
        <div className="problem-body">
          {photoUrl !== undefined && <LargePhoto problem={problem} url={photoUrl} />}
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

/** The open row's photo, described by the problem's photoAlt. */
function LargePhoto({ problem, url }: { problem: ProblemInfo; url: string }) {
  return (
    <img
      className="problem-photo-large"
      src={url}
      alt={problem.photoAlt ?? ''}
      width={LARGE_PHOTO_SIZE}
      height={LARGE_PHOTO_SIZE}
      loading="lazy"
      decoding="async"
    />
  )
}
