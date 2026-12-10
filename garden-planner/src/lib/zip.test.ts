import { describe, expect, it } from 'vitest'
import { findCentroid, loadZipCentroids, normalizeZip, parseZipCentroids } from './zip'

describe('normalizeZip', () => {
  it.each(['80202', '00601', '99950'])('accepts %j', (zip) => {
    expect(normalizeZip(zip)).toBe(zip)
  })

  it('ignores surrounding spaces', () => {
    expect(normalizeZip('  80202 ')).toBe('80202')
  })

  it.each(['', '8020', '802021', '80202-1234', 'abcde', '80 202', '８０２０２', '-8020', '8020.'])(
    'rejects %j',
    (zip) => expect(normalizeZip(zip)).toBeUndefined(),
  )
})

describe('parseZipCentroids', () => {
  const text = [
    '# ZIP code (ZCTA) locations: ZIP,latitude,longitude.',
    '# Source: test',
    '00601,18.181,-66.75',
    '80202,39.752,-104.998',
    '99950,55.542,-131.432',
    '',
  ].join('\n')

  it('reads each ZIP with its latitude and longitude, skipping comments', () => {
    const centroids = parseZipCentroids(text)
    expect(centroids.size).toBe(3)
    expect(centroids.get('00601')).toEqual({ lat: 18.181, lon: -66.75 })
    expect(centroids.get('80202')).toEqual({ lat: 39.752, lon: -104.998 })
  })

  it('skips malformed lines and keeps the rest', () => {
    const centroids = parseZipCentroids(
      [
        '1234,1,1',
        '12345,,1',
        '12346,1,',
        '12347,abc,1',
        '12348,91,1',
        '12349,1,181',
        '12350',
        '12351,40.5,-100.25',
      ].join('\n'),
    )
    expect([...centroids.keys()]).toEqual(['12351'])
  })

  it('returns an empty list for empty text', () => {
    expect(parseZipCentroids('').size).toBe(0)
  })
})

describe('findCentroid', () => {
  const centroids = parseZipCentroids('80202,39.752,-104.998\n')

  it('finds a ZIP that is in the list', () => {
    expect(findCentroid(centroids, '80202')).toEqual({ lat: 39.752, lon: -104.998 })
  })

  it('is undefined for a ZIP that is not', () => {
    expect(findCentroid(centroids, '00000')).toBeUndefined()
  })
})

describe('loadZipCentroids (bundled list)', () => {
  it('has every ZCTA, including Denver, Puerto Rico and Alaska', async () => {
    const centroids = await loadZipCentroids()
    expect(centroids.size).toBe(33144)
    expect(findCentroid(centroids, '80202')).toEqual({ lat: 39.752, lon: -104.998 })
    expect(findCentroid(centroids, '00601')).toEqual({ lat: 18.181, lon: -66.75 })
    expect(findCentroid(centroids, '99501')).toBeDefined()
    expect(findCentroid(centroids, '00000')).toBeUndefined()
  })

  it('loads the list once', async () => {
    expect(await loadZipCentroids()).toBe(await loadZipCentroids())
  })
})
