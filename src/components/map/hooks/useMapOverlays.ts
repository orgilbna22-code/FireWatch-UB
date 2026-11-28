import { useEffect, useMemo, useRef, useState } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import type { DistrictData, DistrictWeatherSnapshot, KhorooData } from '../../../types';
import { DEMO_HISTORICAL_INCIDENTS, UB_FIRE_STATIONS, UB_KHOROOS } from '../../../data/ubGeoData';
import {
  assignCellsToKhoroos,
  buildCoverageFC,
  buildDistrictLabelsFC,
  buildDistrictsFC,
  buildGerGridFC,
  buildHospitalsFC,
  buildIncidentsFC,
  buildKhorooCellsFC,
  buildKhorooPointsFC,
  buildRiskHeatFC,
  buildSettlementFC,
  buildStationsFC,
  buildWindFC,
  computeKhorooCells,
  type GerGridData,
} from '../core/mapData';
import { ensureOverlays, setGroupVisible, setSourceData, SETTLE_OPACITY, SRC, type LayerGroup } from '../layers/overlays';
import { WindParticles } from '../layers/WindParticles';
import { UB_DISTRICT_SEEDS } from '../../../data/districtCenters';
import type { CatalogId } from '../layers/catalog';
import type { HourlyWeatherPoint } from '../../../utils/hourlyForecast';
import { buildApiUrl } from '../../../utils/apiClient';

interface Args {
  map: MLMap | null;
  styleRevision: number;
  dark: boolean;
  isMn: boolean;
  districts: DistrictData[];
  khoroos: KhorooData[];
  scoreOverride?: Map<string, number>;
  weatherByDistrict: Record<string, DistrictWeatherSnapshot>;
  hourAt?: Record<string, HourlyWeatherPoint | undefined>;
  visible: Partial<Record<CatalogId, boolean>>;
  is3D: boolean;
  reducedMotion: boolean;
  selectedKhorooId: string | null;
  /** Tactical 3D mode: hide area colouring so the simulated buildings read clearly. */
  tactical?: boolean;
}

/** Geometry that never changes during a session (computed once). */
let CELLS_CACHE: ReturnType<typeof computeKhorooCells> | null = null;
export const getKhorooCells = () => (CELLS_CACHE ??= computeKhorooCells(UB_KHOROOS));

/**
 * Keeps all FIREWATCH sources in sync with React state and re-attaches them
 * after every basemap switch. Data updates go through `setData` (cheap,
 * worker-side) — the layers themselves are never rebuilt.
 */
export function useMapOverlays(a: Args) {
  const { map, styleRevision, dark, isMn } = a;
  const [grid, setGrid] = useState<GerGridData | null>(null);
  const [gridError, setGridError] = useState(false);
  const [firms, setFirms] = useState<{ configured: boolean | null; fc: GeoJSON.FeatureCollection | null }>({ configured: null, fc: null });

  // NASA FIRMS via our server (key never in the client). null = unknown / server offline.
  useEffect(() => {
    let alive = true;
    fetch(buildApiUrl('/api/firms'), { headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { configured?: boolean; hotspots?: Array<{ lat: number; lng: number; acqDate: string; acqTime: string; frp: number }> } | null) => {
        if (!alive || !j) return;
        setFirms({
          configured: Boolean(j.configured),
          fc: {
            type: 'FeatureCollection',
            features: (j.hotspots ?? []).map((h) => ({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [h.lng, h.lat] },
              properties: { date: h.acqDate, time: h.acqTime, frp: h.frp },
            })),
          },
        });
      })
      .catch(() => alive && setFirms({ configured: false, fc: null }));
    return () => {
      alive = false;
    };
  }, []);
  const windRef = useRef<WindParticles | null>(null);
  const prevSelected = useRef<string | null>(null);

  // Lazy-load the (large) REAL ger grid only when the map mounts.
  useEffect(() => {
    let alive = true;
    import('../../../data/geo/ubGerGrid.json')
      .then((m) => {
        if (alive) setGrid((m.default ?? m) as unknown as GerGridData);
      })
      .catch(() => alive && setGridError(true));
    return () => {
      alive = false;
    };
  }, []);

  const cells = useMemo(getKhorooCells, []);
  const owners = useMemo(() => (grid && grid.cells?.length ? assignCellsToKhoroos(grid, UB_KHOROOS) : null), [grid]);

  // (Re)attach layers after each style load.
  useEffect(() => {
    if (!map || styleRevision === 0) return;
    ensureOverlays(map, dark);
    prevSelected.current = null;
  }, [map, styleRevision, dark]);

  // Static-ish sources
  useEffect(() => {
    if (!map || styleRevision === 0) return;
    setSourceData(map, SRC.stations, buildStationsFC(UB_FIRE_STATIONS, isMn));
    setSourceData(map, SRC.coverage, buildCoverageFC(UB_FIRE_STATIONS));
    setSourceData(map, SRC.hospitals, buildHospitalsFC());
    setSourceData(map, SRC.incidents, buildIncidentsFC(DEMO_HISTORICAL_INCIDENTS, isMn));
  }, [map, styleRevision, isMn]);

  useEffect(() => {
    if (!map || styleRevision === 0 || !grid?.cells?.length) return;
    setSourceData(map, SRC.ger, buildGerGridFC(grid));
  }, [map, styleRevision, grid]);

  useEffect(() => {
    if (!map || styleRevision === 0 || !firms.fc) return;
    setSourceData(map, SRC.firms, firms.fc);
  }, [map, styleRevision, firms.fc]);

  // Dynamic risk sources
  useEffect(() => {
    if (!map || styleRevision === 0) return;
    setSourceData(map, SRC.districts, buildDistrictsFC(a.districts, isMn));
    setSourceData(map, SRC.districtPts, buildDistrictLabelsFC(a.districts, isMn));
  }, [map, styleRevision, a.districts, isMn]);

  useEffect(() => {
    if (!map || styleRevision === 0) return;
    setSourceData(map, SRC.khorooCells, buildKhorooCellsFC(cells, a.khoroos, a.scoreOverride));
    setSourceData(map, SRC.khorooPts, buildKhorooPointsFC(a.khoroos, a.scoreOverride));
  }, [map, styleRevision, cells, a.khoroos, a.scoreOverride]);

  useEffect(() => {
    if (!map || styleRevision === 0) return;
    setSourceData(map, SRC.settle, buildSettlementFC(grid, UB_KHOROOS, owners, a.scoreOverride ?? scoresFrom(a.khoroos)));
    if (grid && map.getLayer('fw-settle-fill')) map.setPaintProperty('fw-settle-fill', 'circle-opacity', SETTLE_OPACITY);
  }, [map, styleRevision, grid, owners, a.khoroos, a.scoreOverride]);

  useEffect(() => {
    if (!map || styleRevision === 0 || !a.visible.heat) return;
    setSourceData(map, SRC.heat, buildRiskHeatFC(grid, UB_KHOROOS, owners, a.scoreOverride ?? scoresFrom(a.khoroos)));
  }, [map, styleRevision, grid, owners, a.khoroos, a.scoreOverride, a.visible.heat]);

  const windOverride = useMemo(() => {
    if (!a.hourAt) return undefined;
    const o: Record<string, { windKmh: number; windDirDeg: number } | undefined> = {};
    for (const [k, v] of Object.entries(a.hourAt)) o[k] = v ? { windKmh: v.windKmh, windDirDeg: v.windDirDeg } : undefined;
    return o;
  }, [a.hourAt]);

  useEffect(() => {
    if (!map || styleRevision === 0) return;
    setSourceData(map, SRC.wind, buildWindFC(a.weatherByDistrict, windOverride));
  }, [map, styleRevision, a.weatherByDistrict, windOverride]);

  // Visibility
  useEffect(() => {
    if (!map || styleRevision === 0) return;
    const v = a.visible;
    const groups: Array<[LayerGroup, boolean]> = [
      ['khoroo', Boolean(v.khoroo) && !a.tactical],
      ['district', Boolean(v.district)],
      ['heat', Boolean(v.heat) && !a.tactical],
      ['ger', Boolean(v.ger) && !a.tactical],
      ['unpaved', Boolean(v.unpaved)],
      ['stations', Boolean(v.stations)],
      ['coverage', Boolean(v.coverage)],
      ['hospitals', Boolean(v.hospitals)],
      ['incidents', Boolean(v.incidents)],
      ['wind', Boolean(v.wind)],
      // Tactical scene draws its own extruded buildings around the incident; extruding the
      // whole city as well doubled the GPU work and z-fought with the simulated buildings.
      ['buildings3d', a.is3D && !a.tactical && v.buildings3d !== false],
      ['hillshade', Boolean(v.hillshade) && !a.tactical],
      ['firms', Boolean(v.firms) && firms.configured === true],
    ];
    for (const [g, on] of groups) setGroupVisible(map, g, on);
    // District fill only when khoroo cells are hidden (avoid double colouring).
    if (map.getLayer('fw-district-fill')) {
      map.setLayoutProperty('fw-district-fill', 'visibility', v.district && !v.khoroo ? 'visible' : 'none');
    }
  }, [map, styleRevision, a.visible, a.is3D, a.tactical, firms.configured]);

  // Selected khoroo highlight via feature-state (no data rebuild).
  useEffect(() => {
    if (!map || styleRevision === 0 || !map.getSource(SRC.khorooCells)) return;
    if (prevSelected.current) map.setFeatureState({ source: SRC.khorooCells, id: prevSelected.current }, { selected: false });
    if (a.selectedKhorooId) map.setFeatureState({ source: SRC.khorooCells, id: a.selectedKhorooId }, { selected: true });
    prevSelected.current = a.selectedKhorooId;
  }, [map, styleRevision, a.selectedKhorooId, a.khoroos]);

  // Animated wind particles (REAL Open-Meteo vectors), skipped under reduced motion.
  useEffect(() => {
    if (!map || !a.visible.wind || a.reducedMotion) {
      windRef.current?.destroy();
      windRef.current = null;
      return;
    }
    if (!windRef.current) windRef.current = new WindParticles(map);
    const samples = UB_DISTRICT_SEEDS.flatMap((s) => {
      const h = windOverride?.[s.id];
      const w = a.weatherByDistrict[s.id];
      if (!h && !w) return [];
      return [{ lng: s.lng, lat: s.lat, speed: h ? h.windKmh : w.windSpeedKmh, fromDeg: h ? h.windDirDeg : w.windDirectionDeg }];
    });
    windRef.current.setSamples(samples);
    windRef.current.start();
  }, [map, a.visible.wind, a.reducedMotion, a.weatherByDistrict, windOverride]);

  useEffect(
    () => () => {
      windRef.current?.destroy();
      windRef.current = null;
    },
    []
  );

  return { cells, grid, gridError, owners, firmsConfigured: firms.configured };
}

function scoresFrom(khoroos: KhorooData[]): Map<string, number> {
  return new Map(khoroos.map((k) => [k.id, k.riskScore]));
}
