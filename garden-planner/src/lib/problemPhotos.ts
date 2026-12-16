/**
 * Photos for the Problems page, bundled by Vite from src/assets/problems/<problem-id>.jpg
 * (sources and licenses in src/assets/problems/CREDITS.md).
 * Nothing is fetched from another site.
 */
const PHOTO_URLS: Record<string, string> = import.meta.glob<string>('../assets/problems/*.jpg', {
  eager: true,
  query: '?url',
  import: 'default',
})

/** Problem id ("tomato-hornworm") from a glob key ("../assets/problems/tomato-hornworm.jpg"). */
function idFromPath(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1).replace(/\.jpg$/, '')
}

const PHOTOS_BY_ID: ReadonlyMap<string, string> = new Map(
  Object.entries(PHOTO_URLS).map(([path, url]) => [idFromPath(path), url]),
)

/** The bundled photo URL for a problem id, or undefined if there is no photo for it. */
export function problemPhotoUrl(problemId: string): string | undefined {
  return PHOTOS_BY_ID.get(problemId)
}
