// Verified geographic centroids ([latitude, longitude] for Leaflet) and default zoom levels
// strictly used to plot real country/city records returned by the backend database.
// Never used to fabricate or randomize user coordinates.

export interface GeoCenter {
  lat: number;
  lng: number;
  zoom: number;
}

export const WORLD_DEFAULT_CENTER: GeoCenter = {
  lat: 12,
  lng: 20,
  zoom: 2,
};

// Camera quick-focus points (move viewport only — never create fake markers)
export const QUICK_FOCUS_LOCATIONS = [
  { id: 'world', label: 'World', lat: 12, lng: 20, zoom: 2 },
  { id: 'tz', label: 'Tanzania', lat: -6.369, lng: 34.8888, zoom: 6 },
  { id: 'dar', label: 'Dar es Salaam', lat: -6.7924, lng: 39.2083, zoom: 11 },
  { id: 'africa', label: 'East Africa', lat: -1.5, lng: 36.5, zoom: 5 },
] as const;

export const COUNTRY_CENTROIDS: Record<string, GeoCenter> = {
  // Africa
  TZ: { lat: -6.369, lng: 34.8888, zoom: 6 },
  KE: { lat: -0.0236, lng: 37.9062, zoom: 6 },
  UG: { lat: 1.3733, lng: 32.2903, zoom: 7 },
  RW: { lat: -1.9403, lng: 29.8739, zoom: 8 },
  BI: { lat: -3.3731, lng: 29.9189, zoom: 8 },
  ET: { lat: 9.145, lng: 40.4897, zoom: 6 },
  SO: { lat: 5.1521, lng: 46.1996, zoom: 6 },
  SS: { lat: 6.877, lng: 31.307, zoom: 6 },
  SD: { lat: 12.8628, lng: 30.2176, zoom: 5 },
  CD: { lat: -4.0383, lng: 21.7587, zoom: 5 },
  CG: { lat: -0.228, lng: 15.8277, zoom: 6 },
  MW: { lat: -13.2543, lng: 34.3015, zoom: 6 },
  ZM: { lat: -13.1339, lng: 27.8493, zoom: 6 },
  ZW: { lat: -19.0154, lng: 29.1549, zoom: 6 },
  MZ: { lat: -18.6657, lng: 35.5296, zoom: 5 },
  AO: { lat: -11.2027, lng: 17.8739, zoom: 5 },
  BW: { lat: -22.3285, lng: 24.6849, zoom: 6 },
  NA: { lat: -22.9576, lng: 18.4904, zoom: 5 },
  ZA: { lat: -30.5595, lng: 22.9375, zoom: 5 },
  MG: { lat: -18.7669, lng: 46.8691, zoom: 6 },
  MU: { lat: -20.3484, lng: 57.5522, zoom: 9 },
  NG: { lat: 9.082, lng: 8.6753, zoom: 6 },
  GH: { lat: 7.9465, lng: -1.0232, zoom: 6 },
  CI: { lat: 7.54, lng: -5.5471, zoom: 6 },
  SN: { lat: 14.4974, lng: -14.4524, zoom: 6 },
  CM: { lat: 7.3697, lng: 12.3547, zoom: 6 },
  EG: { lat: 26.8206, lng: 30.8025, zoom: 6 },
  MA: { lat: 31.7917, lng: -7.0926, zoom: 6 },
  DZ: { lat: 28.0339, lng: 1.6596, zoom: 5 },
  TN: { lat: 33.8869, lng: 9.5375, zoom: 6 },
  LY: { lat: 26.3351, lng: 17.2283, zoom: 5 },

  // Europe
  GB: { lat: 55.3781, lng: -3.436, zoom: 5 },
  IE: { lat: 53.1424, lng: -7.6921, zoom: 6 },
  FR: { lat: 46.2276, lng: 2.2137, zoom: 5 },
  DE: { lat: 51.1657, lng: 10.4515, zoom: 5 },
  NL: { lat: 52.1326, lng: 5.2913, zoom: 7 },
  BE: { lat: 50.5039, lng: 4.4699, zoom: 7 },
  CH: { lat: 46.8182, lng: 8.2275, zoom: 7 },
  ES: { lat: 40.4637, lng: -3.7492, zoom: 5 },
  PT: { lat: 39.3999, lng: -8.2245, zoom: 6 },
  IT: { lat: 41.8719, lng: 12.5674, zoom: 5 },
  AT: { lat: 47.5162, lng: 14.5501, zoom: 6 },
  PL: { lat: 51.9194, lng: 19.1451, zoom: 6 },
  SE: { lat: 60.1282, lng: 18.6435, zoom: 5 },
  NO: { lat: 60.472, lng: 8.4689, zoom: 5 },
  DK: { lat: 56.2639, lng: 9.5018, zoom: 6 },
  FI: { lat: 61.9241, lng: 25.7482, zoom: 5 },
  GR: { lat: 39.0742, lng: 21.8243, zoom: 6 },
  TR: { lat: 38.9637, lng: 35.2433, zoom: 5 },
  UA: { lat: 48.3794, lng: 31.1656, zoom: 5 },
  RO: { lat: 45.9432, lng: 24.9668, zoom: 6 },
  CZ: { lat: 49.8175, lng: 15.473, zoom: 6 },
  RU: { lat: 61.524, lng: 105.3188, zoom: 3 },

  // Americas
  US: { lat: 37.0902, lng: -95.7129, zoom: 4 },
  CA: { lat: 56.1304, lng: -106.3468, zoom: 4 },
  MX: { lat: 23.6345, lng: -102.5528, zoom: 5 },
  BR: { lat: -14.235, lng: -51.9253, zoom: 4 },
  AR: { lat: -38.4161, lng: -63.6167, zoom: 4 },
  CL: { lat: -35.6751, lng: -71.543, zoom: 4 },
  CO: { lat: 4.5709, lng: -74.2973, zoom: 5 },
  PE: { lat: -9.19, lng: -75.0152, zoom: 5 },
  VE: { lat: 6.4238, lng: -66.5897, zoom: 5 },
  EC: { lat: -1.8312, lng: -78.1834, zoom: 6 },

  // Middle East & Asia
  AE: { lat: 23.4241, lng: 53.8478, zoom: 6 },
  SA: { lat: 23.8859, lng: 45.0792, zoom: 5 },
  QA: { lat: 25.3548, lng: 51.1839, zoom: 8 },
  OM: { lat: 21.4735, lng: 55.9754, zoom: 6 },
  IL: { lat: 31.0461, lng: 34.8516, zoom: 7 },
  JO: { lat: 30.5852, lng: 36.2384, zoom: 7 },
  IN: { lat: 20.5937, lng: 78.9629, zoom: 5 },
  PK: { lat: 30.3753, lng: 69.3451, zoom: 5 },
  BD: { lat: 23.685, lng: 90.3563, zoom: 6 },
  LK: { lat: 7.8731, lng: 80.7718, zoom: 7 },
  CN: { lat: 35.8617, lng: 104.1954, zoom: 4 },
  JP: { lat: 36.2048, lng: 138.2529, zoom: 5 },
  KR: { lat: 35.9078, lng: 127.7669, zoom: 6 },
  SG: { lat: 1.3521, lng: 103.8198, zoom: 10 },
  MY: { lat: 4.2105, lng: 101.9758, zoom: 6 },
  ID: { lat: -0.7893, lng: 113.9213, zoom: 5 },
  PH: { lat: 12.8797, lng: 121.774, zoom: 6 },
  TH: { lat: 15.87, lng: 100.9925, zoom: 6 },
  VN: { lat: 14.0583, lng: 108.2772, zoom: 6 },
  HK: { lat: 22.3193, lng: 114.1694, zoom: 10 },
  TW: { lat: 23.6978, lng: 120.9605, zoom: 7 },

  // Oceania
  AU: { lat: -25.2744, lng: 133.7751, zoom: 4 },
  NZ: { lat: -40.9006, lng: 174.886, zoom: 5 },
};

// Known city centers matched STRICTLY against real recorded `security_events.city` values
const CITY_COORDS: Record<string, [number, number]> = {
  // Tanzania
  'TZ:dar es salaam': [-6.7924, 39.2083],
  'TZ:dodoma': [-6.163, 35.7516],
  'TZ:arusha': [-3.3869, 36.683],
  'TZ:mwanza': [-2.5164, 32.9175],
  'TZ:mbeya': [-8.9094, 33.4608],
  'TZ:zanzibar': [-6.1659, 39.2026],
  'TZ:zanzibar city': [-6.1659, 39.2026],
  'TZ:morogoro': [-6.8278, 37.6591],
  'TZ:tanga': [-5.0689, 39.0988],
  'TZ:moshi': [-3.35, 37.3333],
  'TZ:iringa': [-7.77, 35.69],
  'TZ:kigoma': [-4.8769, 29.6267],
  'TZ:tabora': [-5.0162, 32.8266],
  // East & Southern Africa
  'KE:nairobi': [-1.2921, 36.8219],
  'KE:mombasa': [-4.0435, 39.6682],
  'KE:kisumu': [-0.0917, 34.768],
  'UG:kampala': [0.3476, 32.5825],
  'UG:entebbe': [0.0512, 32.4637],
  'RW:kigali': [-1.9441, 30.0619],
  'ET:addis ababa': [9.03, 38.74],
  'ZA:johannesburg': [-26.2041, 28.0473],
  'ZA:cape town': [-33.9249, 18.4241],
  'ZA:durban': [-29.8587, 31.0218],
  'ZA:pretoria': [-25.7479, 28.2293],
  'ZM:lusaka': [-15.3875, 28.3228],
  'ZW:harare': [-17.8252, 31.0335],
  'MW:lilongwe': [-13.9626, 33.7741],
  'MW:blantyre': [-15.7861, 35.0058],
  'MZ:maputo': [-25.9692, 32.5732],
  // West & North Africa
  'NG:lagos': [6.5244, 3.3792],
  'NG:abuja': [9.0765, 7.3986],
  'GH:accra': [5.6037, -0.187],
  'EG:cairo': [30.0444, 31.2357],
  'MA:casablanca': [33.5731, -7.5898],
  'CD:kinshasa': [-4.4419, 15.2663],
  // Global hubs
  'GB:london': [51.5072, -0.1276],
  'FR:paris': [48.8566, 2.3522],
  'DE:berlin': [52.52, 13.405],
  'DE:frankfurt': [50.1109, 8.6821],
  'NL:amsterdam': [52.3676, 4.9041],
  'US:new york': [40.7128, -74.006],
  'US:san francisco': [37.7749, -122.4194],
  'US:los angeles': [34.0522, -118.2437],
  'US:chicago': [41.8781, -87.6298],
  'US:ashburn': [39.0438, -77.4875],
  'US:seattle': [47.6062, -122.3321],
  'CA:toronto': [43.6532, -79.3832],
  'AE:dubai': [25.2048, 55.2708],
  'AE:abu dhabi': [24.4539, 54.3773],
  'IN:mumbai': [19.076, 72.8777],
  'IN:delhi': [28.7041, 77.1025],
  'IN:new delhi': [28.6139, 77.209],
  'IN:bengaluru': [12.9716, 77.5946],
  'IN:bangalore': [12.9716, 77.5946],
  'CN:beijing': [39.9042, 116.4074],
  'CN:shanghai': [31.2304, 121.4737],
  'JP:tokyo': [35.6762, 139.6503],
  'SG:singapore': [1.3521, 103.8198],
  'AU:sydney': [-33.8688, 151.2093],
  'BR:sao paulo': [-23.5505, -46.6333],
  'BR:são paulo': [-23.5505, -46.6333],
};

export function resolveCountryCenter(code: string): GeoCenter | null {
  return COUNTRY_CENTROIDS[code.trim().toUpperCase()] ?? null;
}

export function resolveRecordedCityCoords(countryCode: string, city: string): [number, number] | null {
  const normalizedCity = city.trim().toLowerCase();
  if (!normalizedCity) return null;
  const key = `${countryCode.trim().toUpperCase()}:${normalizedCity}`;
  return CITY_COORDS[key] ?? null;
}
