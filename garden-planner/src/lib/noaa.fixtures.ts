// Trimmed copies of real NCEI responses (fetched 2026-12-07) for a ±0.5° box around Denver
// ZIP 80202, for tests. The real search response has 23 stations, each with ~500 data types;
// only five stations and one data type are kept here, with the fields in their real shape.

function searchResult(id: string, name: string, lon: number, lat: number) {
  return {
    id: `us-climate-normals_1991-2020_v1.0.1_annualseasonal_multivariate_by-station_c20230404.tar.gz:${id}.csv`,
    name: `${id}.csv`,
    location: { coordinates: [lon, lat], type: 'point' },
    centroid: [lon, lat],
    stations: [
      { name, id, dataTypes: [{ id: 'ANN-TMIN-PRBLST-T32FP30', coverage: 100.0 }] },
    ],
  }
}

export const DENVER_SEARCH_RESPONSE = {
  count: 5,
  totalCount: 15616,
  bounds: { bottomRight: null, topLeft: null },
  results: [
    searchResult('USC00050454', 'BAILEY, CO US', -105.4764, 39.4053),
    searchResult('USC00052223', 'DENVER WATER DEPT, CO US', -105.0083, 39.7294),
    searchResult('USC00054762', 'LAKEWOOD, CO US', -105.1206, 39.7489),
    searchResult('USW00023062', 'DENVER-STAPLETON, CO US', -104.8694, 39.7633),
    searchResult('USW00003017', 'DENVER INTL AP, CO US', -104.6575, 39.8328),
  ],
}

export const DENVER_NORMALS_RESPONSE = [
  { STATION: 'USC00052223', 'ANN-TMIN-PRBLST-T32FP30': '   05/04', 'ANN-TMIN-PRBFST-T32FP30': '   10/06' },
  { STATION: 'USW00023062', 'ANN-TMIN-PRBLST-T32FP30': '   05/08', 'ANN-TMIN-PRBFST-T32FP30': '   10/03' },
  { STATION: 'USC00054762', 'ANN-TMIN-PRBLST-T32FP30': '   05/08', 'ANN-TMIN-PRBFST-T32FP30': '   10/02' },
  { STATION: 'USC00050454', 'ANN-TMIN-PRBLST-T32FP30': '   06/22', 'ANN-TMIN-PRBFST-T32FP30': '   09/03' },
  { STATION: 'USW00003017', 'ANN-TMIN-PRBLST-T32FP30': '   05/11', 'ANN-TMIN-PRBFST-T32FP30': '   10/04' },
]

/** Key West International Airport: frost is too rare there for NOAA to give a date. */
export const KEY_WEST_NORMALS_RESPONSE = [
  { STATION: 'USW00012836', 'ANN-TMIN-PRBLST-T32FP30': ' -9999.0', 'ANN-TMIN-PRBFST-T32FP30': ' -9999.0' },
]

/** The location of Denver ZIP 80202 in the bundled list. */
export const DENVER_80202 = { lat: 39.752, lon: -104.998 }
