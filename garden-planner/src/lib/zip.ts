// ZIP codes and their locations. The ZIP -> location list (src/data/zcta-centroids.txt,
// built by scripts/build-zcta.mjs from Census data) is bundled and loaded lazily, so a ZIP
// code is only ever looked up in the browser and never sent anywhere.

/** A latitude and longitude in decimal degrees. */
export type LatLon = { lat: number; lon: number }

/** ZIP code -> location (a ZCTA's internal point). */
export type ZipCentroids = ReadonlyMap<string, LatLon>

const ZIP_PATTERN = /^\d{5}$/

/** The 5-digit ZIP code in `input` (surrounding spaces ignored), or undefined if it isn't one. */
export function normalizeZip(input: string): string | undefined {
  const zip = input.trim()
  return ZIP_PATTERN.test(zip) ? zip : undefined
}

function isLatLon(lat: number, lon: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
}

/**
 * Parses the bundled list: "#" comment lines, then one "ZIP,lat,lon" per line. Lines that
 * don't parse are skipped.
 */
export function parseZipCentroids(text: string): ZipCentroids {
  const centroids = new Map<string, LatLon>()
  for (const line of text.split('\n')) {
    if (line === '' || line.startsWith('#')) continue
    const [zip, latText, lonText] = line.split(',')
    const lat = Number(latText)
    const lon = Number(lonText)
    // Number('') is 0, so empty cells are checked separately.
    if (!ZIP_PATTERN.test(zip) || !latText || !lonText || !isLatLon(lat, lon)) continue
    centroids.set(zip, { lat, lon })
  }
  return centroids
}

/** The location of a ZIP code, or undefined if the list doesn't have it. */
export function findCentroid(centroids: ZipCentroids, zip: string): LatLon | undefined {
  return centroids.get(zip)
}

let loading: Promise<ZipCentroids> | undefined

/**
 * Loads the bundled ZIP list once, as a separate chunk so it doesn't slow the first page
 * load. A failed load (for example, offline) is retried on the next call.
 */
export function loadZipCentroids(): Promise<ZipCentroids> {
  loading ??= import('../data/zcta-centroids.txt?raw').then(
    (module) => parseZipCentroids(module.default),
    (error: unknown) => {
      loading = undefined
      throw error
    },
  )
  return loading
}
