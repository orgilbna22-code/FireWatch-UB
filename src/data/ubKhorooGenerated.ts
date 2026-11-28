import type { DistrictData, KhorooData } from '../types';
import {
  clamp,
  clampPointInsidePolygon,
  computeSynthesizedKhorooScore,
  riskLevelFromScore,
} from '../utils/riskEngine';
import { haversineKm } from '../utils/geo.ts';
import { UB_MEDIA } from './ubMediaAssets';
import { OSM_FIRE_STATIONS } from './geo/index.ts';
import anchorsJson from './geo/ubKhorooAnchors.json';

interface AnchorRow {
  districtId: string;
  khorooNumber: number;
  lng: number;
  lat: number;
  osmBuildings: number;
  osmGers: number;
  fixed: boolean;
}

const ANCHORS = new Map<string, AnchorRow>(
  ((anchorsJson as { anchors?: AnchorRow[] }).anchors ?? []).map((a) => [`${a.districtId}-${a.khorooNumber}`, a])
);

/** OSM building-weighted khoroo centre (see khorooPlacement.ts), if the anchors file was built. */
export function getKhorooAnchor(districtId: string, khorooNumber: number): AnchorRow | undefined {
  return ANCHORS.get(`${districtId}-${khorooNumber}`);
}

export const HAS_OSM_ANCHORS = ANCHORS.size > 0;

/** Straight-line km from a [lat, lng] point to the nearest OSM-mapped fire station. */
export function nearestOsmStationKm(center: [number, number]): number {
  let best = Infinity;
  for (const s of OSM_FIRE_STATIONS) {
    const d = haversineKm([s.lng, s.lat], [center[1], center[0]]);
    if (d < best) best = d;
  }
  return Number.isFinite(best) ? Math.round(best * 10) / 10 : 8;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const ROAD_LEVELS: KhorooData['roadAccessibility'][] = ['Сайн', 'Дунд', 'Муу', 'Маш муу'];

const PREFIX_SHORT: Record<string, string> = {
  bayanzurkh: 'bzd',
  songinokhairkhan: 'shd',
  chingeltei: 'chd',
  sukhbaatar: 'sbd',
  'khan-uul': 'hud',
  bayangol: 'bgd',
  nalaikh: 'nlh',
  baganuur: 'bgn',
  bagakhangai: 'bkh',
};

const roadFromGer = (ger: number): KhorooData['roadAccessibility'] =>
  ger >= 78 ? 'Маш муу' : ger >= 55 ? 'Муу' : ger >= 30 ? 'Дунд' : 'Сайн';

/**
 * Modelled response time (min): 1.5 min turnout + road distance (straight line × 1.35)
 * at 28 km/h urban average + access penalty. Labelled MODELLED in the UI.
 */
export const modelResponseMinutes = (stationKm: number, roadTier: number): number =>
  Math.round(clamp(1.5 + ((stationKm * 1.35) / 28) * 60 + roadTier * 1.5, 4, 35));

/**
 * Generates the khoroos that have no curated record.
 *
 * With OSM anchors (default): centre = building-weighted k-means centre;
 * ger share = district reference ± the khoroo's deviation from the district's
 * OSM ger-building share; population = district remainder split by OSM
 * building count; response time from the real nearest OSM fire station.
 * No random numbers are used on this path.
 *
 * Without anchors (fallback, e.g. before `npm run geodata`): the legacy seeded
 * random placement is used and flagged `placement: 'random_fallback'`.
 */
export function synthesizeKhoroos(districts: DistrictData[], curatedKhoroos: KhorooData[]): KhorooData[] {
  const existingKeys = new Set(curatedKhoroos.map((k) => `${k.districtId}-${k.khorooNumber}`));
  const generated: KhorooData[] = [];

  for (const dist of districts) {
    const prefix = PREFIX_SHORT[dist.id] ?? dist.id.slice(0, 3);
    const rng = mulberry32(hashSeed(`firewatch-${dist.id}`));

    // District-level OSM statistics (for relative ger share + population split).
    let distBuildings = 0;
    let distGers = 0;
    let freeBuildings = 0;
    for (let n = 1; n <= dist.khoroosCount; n++) {
      const a = getKhorooAnchor(dist.id, n);
      if (!a) continue;
      distBuildings += a.osmBuildings;
      distGers += a.osmGers;
      if (!existingKeys.has(`${dist.id}-${n}`)) freeBuildings += a.osmBuildings;
    }
    const distOsmShare = distBuildings > 0 ? distGers / distBuildings : 0;
    const curatedPop = curatedKhoroos
      .filter((k) => k.districtId === dist.id)
      .reduce((s, k) => s + k.population, 0);
    const freeCount = dist.khoroosCount - curatedKhoroos.filter((k) => k.districtId === dist.id).length;
    const popPool = Math.max(freeCount * 1500, dist.population - curatedPop);
    const avgPopPerKhoroo = Math.max(2200, Math.round(dist.population / Math.max(1, dist.khoroosCount)));

    let minLat = Math.min(...dist.polygon.map((p) => p[0]));
    let maxLat = Math.max(...dist.polygon.map((p) => p[0]));
    let minLng = Math.min(...dist.polygon.map((p) => p[1]));
    let maxLng = Math.max(...dist.polygon.map((p) => p[1]));
    if (!Number.isFinite(minLat)) {
      minLat = dist.center[0] - 0.025;
      maxLat = dist.center[0] + 0.025;
      minLng = dist.center[1] - 0.035;
      maxLng = dist.center[1] + 0.035;
    }
    const latSpan = (maxLat - minLat) * 0.72;
    const lngSpan = (maxLng - minLng) * 0.72;

    for (let num = 1; num <= dist.khoroosCount; num++) {
      const key = `${dist.id}-${num}`;
      if (existingKeys.has(key)) continue;
      const anchor = getKhorooAnchor(dist.id, num);

      let center: [number, number];
      let gerHouseholdPercent: number;
      let population: number;
      let roadAccessibility: KhorooData['roadAccessibility'];
      let placement: KhorooData['placement'];

      if (anchor) {
        placement = 'osm_weighted';
        center = [anchor.lat, anchor.lng];
        const share = anchor.osmBuildings >= 25 ? anchor.osmGers / anchor.osmBuildings : distOsmShare;
        gerHouseholdPercent = Math.round(clamp(dist.gerHouseholdPercent + (share - distOsmShare) * 100, 4, 96));
        population = Math.round(
          clamp(freeBuildings > 0 ? (popPool * anchor.osmBuildings) / freeBuildings : avgPopPerKhoroo, 800, 40000)
        );
        roadAccessibility = roadFromGer(gerHouseholdPercent);
      } else {
        placement = 'random_fallback';
        const angle = (num / Math.max(1, dist.khoroosCount)) * Math.PI * 2 + rng() * 0.55;
        const radial = 0.22 + rng() * 0.72;
        const rawLat = dist.center[0] + Math.sin(angle) * latSpan * 0.5 * radial;
        const rawLng = dist.center[1] + Math.cos(angle) * lngSpan * 0.5 * radial;
        center = clampPointInsidePolygon(rawLat, rawLng, dist.polygon, dist.center);
        gerHouseholdPercent = Math.round(clamp(dist.gerHouseholdPercent + (rng() - 0.5) * 38, 4, 96));
        population = Math.round(clamp(avgPopPerKhoroo * (0.65 + rng() * 0.7), 1800, 26000));
        roadAccessibility = roadFromGer(gerHouseholdPercent);
      }

      const apartmentHouseholdPercent = 100 - gerHouseholdPercent;
      const households = Math.max(300, Math.round(population / 3.7));
      const roadTier = ROAD_LEVELS.indexOf(roadAccessibility);
      // DEMO: there is no open hydrant dataset for UB (OSM has 0 hydrants) — deterministic placeholder.
      const fireHydrantCount = Math.max(1, Math.round(clamp(12 - gerHouseholdPercent / 10 - roadTier * 1.4, 1, 16)));
      const stationKm = nearestOsmStationKm(center);
      const avgResponseTimeMin = modelResponseMinutes(stationKm, roadTier);

      const rawSynth = computeSynthesizedKhorooScore({
        gerHouseholdPercent,
        roadAccessibility,
        fireHydrantCount,
        avgResponseTimeMin,
        population,
      });
      // Anchor lightly toward the parent district heuristic baseline while preserving variance.
      const riskScore = Math.round(clamp(rawSynth * 0.65 + dist.riskScore * 0.35, 14, 95));

      const historicalIncidents2024_2026 = Math.max(
        2,
        Math.round((dist.historicalIncidentsCount / Math.max(1, dist.khoroosCount)) * (0.45 + (riskScore / 100) * 1.1))
      );

      const photoUrl =
        gerHouseholdPercent >= 65 ? UB_MEDIA.ger : gerHouseholdPercent >= 30 ? UB_MEDIA.mixed : UB_MEDIA.apartment;

      generated.push({
        id: `${prefix}-${num}`,
        districtId: dist.id,
        khorooNumber: num,
        nameMn: `${num}-р хороо`,
        nameEn: `Khoroo ${num}`,
        center,
        population,
        households,
        gerHouseholdPercent,
        apartmentHouseholdPercent,
        riskScore,
        riskLevel: riskLevelFromScore(riskScore),
        primaryRiskFactorMn:
          gerHouseholdPercent >= 65
            ? 'Зуух, хатуу түлш ба хашааны нягтрал (загварчилсан)'
            : gerHouseholdPercent >= 30
            ? 'Холимог суурьшил ба өвлийн цахилгаан ачаалал (загварчилсан)'
            : 'Орон сууцны цахилгаан ба орцны хүртээмж (загварчилсан)',
        primaryRiskFactorEn:
          gerHouseholdPercent >= 65
            ? 'Solid-fuel stoves & dense yard plots (modelled estimate)'
            : gerHouseholdPercent >= 30
            ? 'Mixed housing & peak winter electrical load (modelled estimate)'
            : 'Apartment wiring load & courtyard access (modelled estimate)',
        fireHydrantCount,
        roadAccessibility,
        avgResponseTimeMin,
        historicalIncidents2024_2026,
        photoUrl,
        landmarksMn: [`${dist.nameMn} дүүргийн ${num}-р хороо`],
        landmarksEn: [`${dist.nameEn} District Khoroo ${num}`],
        isModelled: true,
        osmBuildingCount: anchor?.osmBuildings,
        osmGerCount: anchor?.osmGers,
        placement,
        nearestStationKm: stationKm,
      });
    }
  }

  return generated;
}
