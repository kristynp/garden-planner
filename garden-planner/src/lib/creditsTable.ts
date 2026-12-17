// Reads a photo folder's CREDITS.md table. Used by tests that check each photo's credit
// matches its catalog entry; not part of the app bundle.

/** One row of a CREDITS.md table. `author` is "—" for public-domain and CC0 photos. */
export type CreditsRow = { license: string; author: string; source: string }

/** Plain CC BY only: not BY-SA, NC or ND (see CLAUDE.md), e.g. "CC BY 3.0 US". */
export const CC_BY_LICENSE = /^CC BY \d\.\d( [A-Z]{2})?$/

/**
 * The rows of a CREDITS.md table ("| id | `file` | license | author | [title](url) |"), by
 * id. Other lines (the title, text, header and divider rows) are skipped. `source` is the
 * link's URL, or "" if the last cell isn't a link.
 */
export function parseCreditsTable(markdown: string): Map<string, CreditsRow> {
  const rows = new Map<string, CreditsRow>()
  for (const line of markdown.split('\n')) {
    const cells = line.split('|').map((c) => c.trim())
    // Leading and trailing pipes add an empty cell at each end: 7 cells for 5 columns.
    // Ids are kebab-case words, which also skips the header and the "---" divider row.
    if (cells.length !== 7 || !/^[a-z]+(-[a-z]+)*$/.test(cells[1])) continue
    const source = /\]\((https:\/\/\S+)\)$/.exec(cells[5])?.[1] ?? ''
    rows.set(cells[1], { license: cells[3], author: cells[4], source })
  }
  return rows
}
