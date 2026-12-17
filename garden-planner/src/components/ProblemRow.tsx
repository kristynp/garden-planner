import { problemRowId, type LookAlikeItem } from '../lib/lookAlikes'
import type { PhotoCredit, ProblemInfo } from '../lib/problems'
import { SmallPhoto } from './PlantPhoto'

/** The open row's photo is shown at 160px (the files are 320px, for sharp 2x screens). */
const LARGE_PHOTO_SIZE = 160

type Props = {
  problem: ProblemInfo
  /** The problem's bundled photo, or undefined for a plain placeholder. */
  photoUrl: string | undefined
  /** An optional line under the name in the summary, e.g. "Affects: Tomato". */
  detail?: string
  /** "Could also be" look-alikes (see lookAlikeItems), shown after What to do. */
  lookAlikes?: readonly LookAlikeItem[]
}

/**
 * One problem as a native disclosure, used by the Plant health and Hydroponics pages: the
 * summary row shows a small decorative photo, the name and an optional detail line; the body
 * shows a larger photo (when there is one), the signs, what to do and any look-alikes.
 */
export function ProblemRow({ problem, photoUrl, detail, lookAlikes = [] }: Props) {
  return (
    <li>
      <details className="problem" id={problemRowId(problem.id)}>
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
            {lookAlikes.length > 0 && (
              <>
                <h4>Could also be</h4>
                <ul className="problem-lookalikes">
                  {lookAlikes.map((item) => (
                    <li key={item.id}>
                      {item.shown ? (
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => openProblemRow(item.id)}
                        >
                          {item.name}
                        </button>
                      ) : (
                        // Its row isn't on the page (filtered out), so there's nothing to open.
                        <span className="problem-lookalike-name">
                          {item.name}
                          <span className="visually-hidden"> (not listed: filtered to your garden)</span>
                        </span>
                      )}
                      : {item.how}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      </details>
    </li>
  )
}

/**
 * The open row's photo. A CC BY photo (one with a photoCredit) gets a small caption under
 * it crediting the author (linked to the file's Commons page) and the license (linked to
 * its deed). Public-domain and CC0 photos need no credit, so they get no caption.
 */
function LargePhoto({ problem, url }: { problem: ProblemInfo; url: string }) {
  const img = (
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
  if (problem.photoCredit === undefined) return img
  return (
    <figure className="problem-figure">
      {img}
      <figcaption className="photo-credit">
        <PhotoCreditText credit={problem.photoCredit} />
      </figcaption>
    </figure>
  )
}

/** "Photo: <author>, <license>, cropped" (every credited photo was cropped to a square). */
function PhotoCreditText({ credit }: { credit: PhotoCredit }) {
  return (
    <>
      Photo: <a href={credit.sourceUrl}>{credit.author}</a>,{' '}
      <a href={credit.licenseUrl}>{credit.license}</a>, cropped
    </>
  )
}

/**
 * Opens another problem's row, scrolls it into view (instantly under reduced motion) and
 * moves focus to its summary, so keyboard and screen reader users land on it. It doesn't
 * touch the URL hash, which picks the page and view, so the page stays as it is and Back
 * still leaves the page as usual.
 */
function openProblemRow(problemId: string) {
  const details = document.getElementById(problemRowId(problemId))
  if (!(details instanceof HTMLDetailsElement)) return
  details.open = true
  const summary = details.querySelector('summary')
  if (summary === null) return
  const reduceMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  summary.focus({ preventScroll: true })
  // Not implemented in every environment (e.g. jsdom in tests).
  if (typeof summary.scrollIntoView === 'function') {
    summary.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  }
}
