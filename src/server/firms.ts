/**
 * NASA FIRMS active-fire hotspots (VIIRS S-NPP near-real-time) for the
 * Ulaanbaatar region. The MAP_KEY stays on the server (env FIRMS_MAP_KEY);
 * the browser only ever talks to /api/firms.
 *
 * Docs: https://firms.modaps.eosdis.nasa.gov/api/area/
 */
export interface FirmsHotspot {
  lat: number;
  lng: number;
  acqDate: string;
  acqTime: string;
  confidence: string;
  frp: number;
  satellite: string;
  daynight: string;
}

/** lon_min, lat_min, lon_max, lat_max — capital region incl. satellite districts. */
export const FIRMS_BBOX = '105.6,47.0,109.2,48.6';
export const FIRMS_SOURCE = 'VIIRS_SNPP_NRT';
const CACHE_MS = 30 * 60 * 1000;

let cache: { at: number; hotspots: FirmsHotspot[] } | null = null;

/** Parses the FIRMS CSV (header row + data rows). Malformed rows are skipped, never guessed. */
export function parseFirmsCsv(csv: string): FirmsHotspot[] {
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const head = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const idx = (name: string) => head.indexOf(name);
  const iLat = idx('latitude');
  const iLng = idx('longitude');
  if (iLat < 0 || iLng < 0) return [];
  const out: FirmsHotspot[] = [];
  for (const line of lines.slice(1)) {
    const c = line.split(',');
    const lat = Number(c[iLat]);
    const lng = Number(c[iLng]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    out.push({
      lat,
      lng,
      acqDate: c[idx('acq_date')] ?? '',
      acqTime: c[idx('acq_time')] ?? '',
      confidence: c[idx('confidence')] ?? '',
      frp: Number(c[idx('frp')] ?? 0) || 0,
      satellite: c[idx('satellite')] ?? '',
      daynight: c[idx('daynight')] ?? '',
    });
  }
  return out;
}

export async function fetchFirmsHotspots(
  key: string | undefined,
  fetchImpl: typeof fetch = fetch
): Promise<{ configured: boolean; hotspots: FirmsHotspot[]; fetchedAtMs: number | null; error?: string }> {
  if (!key) return { configured: false, hotspots: [], fetchedAtMs: null };
  if (cache && Date.now() - cache.at < CACHE_MS) return { configured: true, hotspots: cache.hotspots, fetchedAtMs: cache.at };
  try {
    const url = `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${encodeURIComponent(key)}/${FIRMS_SOURCE}/${FIRMS_BBOX}/2`;
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`FIRMS HTTP ${res.status}`);
    const hotspots = parseFirmsCsv(await res.text());
    cache = { at: Date.now(), hotspots };
    return { configured: true, hotspots, fetchedAtMs: cache.at };
  } catch (err) {
    return {
      configured: true,
      hotspots: cache?.hotspots ?? [],
      fetchedAtMs: cache?.at ?? null,
      error: err instanceof Error ? err.message : 'FIRMS unavailable',
    };
  }
}
