/**
 * Small plant photos for the Setup page's plant table and the My plan list view, bundled by
 * Vite from src/assets/plants/<plant-id>.jpg (sources and licenses in
 * src/assets/plants/CREDITS.md).
 * Perennials (see lib/perennials) use the same folder and lookup: their ids start with
 * "perennial-", so a photo for Lilac is src/assets/plants/perennial-lilac.jpg plus its
 * CREDITS.md row. Every built-in perennial has one; user-added perennials have no file, so
 * the Setup table and the plan show the placeholder for them.
 * Nothing is fetched from another site.
 */
const PHOTO_URLS: Record<string, string> = import.meta.glob<string>('../assets/plants/*.jpg', {
  eager: true,
  query: '?url',
  import: 'default',
})

/** Plant id ("bok-choy") from a glob key ("../assets/plants/bok-choy.jpg"). */
function idFromPath(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1).replace(/\.jpg$/, '')
}

const PHOTOS_BY_ID: ReadonlyMap<string, string> = new Map(
  Object.entries(PHOTO_URLS).map(([path, url]) => [idFromPath(path), url]),
)

/** The bundled photo URL for a plant id, or undefined if there is no photo for it. */
export function plantPhotoUrl(plantId: string): string | undefined {
  return PHOTOS_BY_ID.get(plantId)
}
