import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FireStation } from '../../../types';
import type { LngLat } from '../../../utils/geo';
import { estimateResponse, optionFor, type ResponseEstimate, type ResponseOption } from '../../../utils/response';
import { UB_FIRE_STATIONS } from '../../../data/ubGeoData';
import { OSM_HOSPITALS } from '../../../data/geo';
import { routeFromStation } from '../tactical/routing';
import type { ResponseRouteView } from '../layers/responseRoute';

export type ResponsePointKind = 'gps' | 'click' | 'khoroo' | 'district';

export interface ResponsePoint {
  p: LngLat;
  kind: ResponsePointKind;
}

export interface ResponsePlan {
  point: ResponsePoint;
  estimate: ResponseEstimate<FireStation>;
  options: ResponseOption<FireStation>[];
  selected: number;
  select: (i: number) => void;
  /** Ask OSRM for the real road distance of option i (user action only; cached). */
  requestRoad: (i: number) => void;
  roadBusy: boolean;
  roadFailed: boolean;
  route: ResponseRouteView | null;
  stationPt: LngLat | null;
  access: string | null;
}

interface RoadHit {
  km: number;
  line: LngLat[];
}

/**
 * Response distances for the selected point. Straight-line and estimated road
 * figures are computed locally (no network). OSRM is called only when the user
 * taps "measure by road", one request at a time, and the result is cached for the
 * session (routing.ts also caches per station+point).
 */
export function useResponsePlan(point: ResponsePoint | null, access: string | null, isMn: boolean): ResponsePlan | null {
  const [selected, setSelected] = useState(0);
  const [roads, setRoads] = useState<Record<string, RoadHit>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60000));
  const inflight = useRef<AbortController | null>(null);

  // Re-evaluate rush-hour/winter conditions as the clock moves (cheap, local).
  useEffect(() => {
    const id = window.setInterval(() => setMinute(Math.floor(Date.now() / 60000)), 60000);
    return () => window.clearInterval(id);
  }, []);

  const pKey = point ? `${point.p[0].toFixed(4)},${point.p[1].toFixed(4)}` : '';
  useEffect(() => {
    setSelected(0);
    setFailed(false);
    inflight.current?.abort();
    setBusy(false);
  }, [pKey]);

  const estimate = useMemo(
    () => (point ? estimateResponse(point.p, UB_FIRE_STATIONS, OSM_HOSPITALS, { access, date: new Date(minute * 60000) }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pKey, access, minute]
  );

  const options = useMemo(() => {
    if (!estimate || !point) return [];
    return estimate.options.map((o) => {
      const hit = roads[`${o.station.id}|${pKey}`];
      return hit ? optionFor(o.station, point.p, estimate.conditions, estimate.accessPenaltyMin, hit.km) : o;
    });
  }, [estimate, roads, pKey, point]);

  const requestRoad = useCallback(
    (i: number) => {
      const o = options[i];
      if (!o || !point || busy) return;
      const key = `${o.station.id}|${pKey}`;
      setSelected(i);
      if (roads[key]) return;
      const ctrl = new AbortController();
      inflight.current = ctrl;
      setBusy(true);
      setFailed(false);
      void routeFromStation(o.station, point.p, ctrl.signal).then((r) => {
        if (ctrl.signal.aborted) return;
        setBusy(false);
        if (r.method === 'osrm') setRoads((m) => ({ ...m, [key]: { km: r.distanceKm, line: r.line } }));
        else setFailed(true);
      });
    },
    [options, point, busy, pKey, roads]
  );

  const sel = options[selected] ?? options[0];
  const stationPt = useMemo<LngLat | null>(
    () => (sel ? [sel.station.coordinates[1], sel.station.coordinates[0]] : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sel?.station.id]
  );
  const route = useMemo<ResponseRouteView | null>(() => {
    if (!sel || !point || !stationPt) return null;
    const hit = roads[`${sel.station.id}|${pKey}`];
    if (hit)
      return {
        line: hit.line,
        method: 'osrm',
        label: `${hit.km.toFixed(1)} ${isMn ? 'км (зам)' : 'km (road)'}`,
        key: `${sel.station.id}|${pKey}|osrm`,
      };
    return {
      line: [stationPt, point.p],
      method: 'estimated',
      label: `${sel.straightKm} ${isMn ? 'км (шулуун)' : 'km (straight)'}`,
      key: `${sel.station.id}|${pKey}|straight`,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel?.station.id, pKey, roads, isMn]);

  if (!point || !estimate) return null;
  return {
    point,
    estimate,
    options,
    selected,
    select: setSelected,
    requestRoad,
    roadBusy: busy,
    roadFailed: failed,
    route,
    stationPt,
    access,
  };
}
