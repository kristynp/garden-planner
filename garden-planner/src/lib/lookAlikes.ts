// "Could also be" look-alikes for a problem row: names, how to tell them apart, and whether
// the look-alike's row is on the page to jump to. Pure functions; ProblemRow renders them.

import type { ProblemInfo } from './problems'

export type LookAlikeItem = {
  id: string
  /** The look-alike problem's name, from the catalog. */
  name: string
  how: string
  /** Whether the look-alike's row is shown now, so it can be opened and focused. */
  shown: boolean
}

/**
 * A problem's look-alikes, in the order listed, with their names from `catalog`. Ids that
 * aren't in the catalog are left out. `shown` is false for a look-alike whose row isn't on
 * the page now (e.g. hidden by Plant health's "Only show plants in my garden" filter).
 */
export function lookAlikeItems(
  problem: Pick<ProblemInfo, 'lookAlikes'>,
  catalog: readonly ProblemInfo[],
  shownIds: ReadonlySet<string>,
): LookAlikeItem[] {
  const items: LookAlikeItem[] = []
  for (const { id, how } of problem.lookAlikes ?? []) {
    const other = catalog.find((p) => p.id === id)
    if (other === undefined) continue
    items.push({ id, name: other.name, how, shown: shownIds.has(id) })
  }
  return items
}

/** The DOM id of a problem's row (its <details>), e.g. "problem-late-blight". */
export function problemRowId(problemId: string): string {
  return `problem-${problemId}`
}
