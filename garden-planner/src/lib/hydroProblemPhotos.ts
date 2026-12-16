/**
 * Photos for the Hydroponics page's problems, bundled by Vite from
 * src/assets/hydro-problems/<problem-id>.jpg (sources and licenses in
 * src/assets/hydro-problems/CREDITS.md). There may be none yet; a problem without a photo
 * gets a plain placeholder. Nothing is fetched from another site.
 */
const PHOTO_URLS: Record<string, string> = import.meta.glob<string>(
  '../assets/hydro-problems/*.jpg',
  {
    eager: true,
    query: '?url',
    import: 'default',
  },
)

/** Problem id ("root-rot") from a glob key ("../assets/hydro-problems/root-rot.jpg"). */
function idFromPath(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1).replace(/\.jpg$/, '')
}

const PHOTOS_BY_ID: ReadonlyMap<string, string> = new Map(
  Object.entries(PHOTO_URLS).map(([path, url]) => [idFromPath(path), url]),
)

/** The bundled photo URL for a hydroponic problem id, or undefined if there is no photo. */
export function hydroProblemPhotoUrl(problemId: string): string | undefined {
  return PHOTOS_BY_ID.get(problemId)
}
